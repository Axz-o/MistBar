use serde::Serialize;
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_opener::OpenerExt;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Serialize, Clone)]
pub struct CliInfo {
    kind: String,
    installed: bool,
    managed: bool,
    version: String,
}

#[derive(Serialize, Clone)]
pub struct CliAccountStatus {
    logged_in: bool,
    email: String,
}

#[derive(Serialize, Clone)]
struct CliChunk {
    run_id: String,
    text: String,
}

#[derive(Serialize, Clone)]
struct CliDone {
    run_id: String,
    error: Option<String>,
}

struct Spec {
    bin: &'static str,
    package: &'static str,
    config_env: &'static str,
}

fn spec(kind: &str) -> Result<Spec, String> {
    match kind {
        "claude" => Ok(Spec { bin: "claude", package: "@anthropic-ai/claude-code", config_env: "CLAUDE_CONFIG_DIR" }),
        "codex" => Ok(Spec { bin: "codex", package: "@openai/codex", config_env: "CODEX_HOME" }),
        _ => Err(format!("Unknown CLI: {}", kind)),
    }
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn runtime_dir(app: &AppHandle, kind: &str) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("runtimes").join(kind))
}

fn account_dir(app: &AppHandle, account_id: &str) -> Result<PathBuf, String> {
    if account_id.is_empty() || !account_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("Invalid account id".into());
    }
    let dir = data_dir(app)?.join("accounts").join(account_id);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn managed_bin(app: &AppHandle, kind: &str) -> Option<PathBuf> {
    let s = spec(kind).ok()?;
    let name = if cfg!(windows) { format!("{}.cmd", s.bin) } else { s.bin.to_string() };
    let path = runtime_dir(app, kind).ok()?.join("node_modules").join(".bin").join(name);
    path.exists().then_some(path)
}

fn command(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

fn find_in_path(name: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path).map(|dir| dir.join(name)).find(|p| p.is_file())
}

fn resolve_program(name: &str) -> String {
    if cfg!(windows) {
        for ext in ["cmd", "exe", "bat"] {
            if let Some(p) = find_in_path(&format!("{}.{}", name, ext)) {
                return p.to_string_lossy().into_owned();
            }
        }
    }
    name.to_string()
}

fn cli_command(app: &AppHandle, kind: &str, account_id: Option<&str>) -> Result<Command, String> {
    let s = spec(kind)?;
    let program = managed_bin(app, kind)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|| resolve_program(s.bin));
    let mut cmd = command(&program);
    if let Some(id) = account_id {
        cmd.env(s.config_env, account_dir(app, id)?);
    }
    Ok(cmd)
}

fn version_of(app: &AppHandle, kind: &str) -> Option<String> {
    let out = cli_command(app, kind, None).ok()?.arg("--version").stdin(Stdio::null()).output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[tauri::command]
pub async fn cli_status(app: AppHandle) -> Vec<CliInfo> {
    tauri::async_runtime::spawn_blocking(move || {
        ["claude", "codex"]
            .iter()
            .map(|kind| {
                let version = version_of(&app, kind);
                CliInfo {
                    kind: kind.to_string(),
                    installed: version.is_some(),
                    managed: managed_bin(&app, kind).is_some(),
                    version: version.unwrap_or_default(),
                }
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn cli_install(app: AppHandle, kind: String) -> Result<String, String> {
    let s = spec(&kind)?;
    let dir = runtime_dir(&app, &kind)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let package = format!("{}@latest", s.package);
    tauri::async_runtime::spawn_blocking(move || {
        let out = command(&resolve_program("npm"))
            .args(["install", "--no-fund", "--no-audit", "--prefix"])
            .arg(&dir)
            .arg(&package)
            .stdin(Stdio::null())
            .output()
            .map_err(|e| format!("npm not available: {}", e))?;
        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            return Err(err.chars().take(400).collect::<String>());
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())??;
    version_of(&app, &kind).ok_or_else(|| "Installed, but the CLI did not start".into())
}

#[tauri::command]
pub async fn cli_account_status(app: AppHandle, kind: String, account_id: String) -> Result<CliAccountStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = cli_command(&app, &kind, Some(&account_id))?;
        if kind == "claude" {
            cmd.args(["auth", "status", "--json"]);
        } else {
            cmd.args(["login", "status"]);
        }
        let out = cmd.stdin(Stdio::null()).output().map_err(|e| e.to_string())?;
        let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
        if kind == "claude" {
            let v: Value = serde_json::from_str(&String::from_utf8_lossy(&out.stdout)).unwrap_or(Value::Null);
            let email = v["email"].as_str().or(v["account"]["email"].as_str()).or(v["emailAddress"].as_str());
            return Ok(CliAccountStatus {
                logged_in: v["loggedIn"] == true,
                email: email.unwrap_or("").to_string(),
            });
        }
        Ok(CliAccountStatus {
            logged_in: out.status.success() && text.to_lowercase().contains("logged in"),
            email: String::new(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn cli_login(app: AppHandle, kind: String, account_id: String) -> Result<(), String> {
    let mut cmd = cli_command(&app, &kind, Some(&account_id))?;
    if kind == "claude" {
        cmd.args(["auth", "login"]);
    } else {
        cmd.arg("login");
    }
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start {} sign-in: {}", kind, e))?;
    let opened = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let readers: Vec<Box<dyn std::io::Read + Send>> = vec![
        Box::new(child.stdout.take().ok_or("No stdout")?),
        Box::new(child.stderr.take().ok_or("No stderr")?),
    ];
    for reader in readers {
        let app = app.clone();
        let opened = opened.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(reader).lines().map_while(Result::ok) {
                let Some(start) = line.find("https://") else { continue };
                let url: String = line[start..].split_whitespace().next().unwrap_or("").to_string();
                if !url.contains("oauth") && !url.contains("auth") {
                    continue;
                }
                if !opened.swap(true, std::sync::atomic::Ordering::SeqCst) {
                    let _ = app.opener().open_url(url.clone(), None::<&str>);
                    let _ = app.emit("mistbar://login-url", url);
                }
            }
        });
    }
    tauri::async_runtime::spawn_blocking(move || {
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(300);
        loop {
            match child.try_wait() {
                Ok(Some(status)) if status.success() => return Ok(()),
                Ok(Some(_)) => {
                    let mut err = String::new();
                    if let Some(mut e) = child.stderr.take() {
                        let _ = std::io::Read::read_to_string(&mut e, &mut err);
                    }
                    return Err(if err.trim().is_empty() { "Sign-in was not completed".into() } else { err.chars().take(400).collect() });
                }
                Ok(None) if std::time::Instant::now() > deadline => {
                    let _ = child.kill();
                    return Err("Sign-in timed out".into());
                }
                Ok(None) => std::thread::sleep(std::time::Duration::from_millis(300)),
                Err(e) => return Err(e.to_string()),
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn cli_remove_account(app: AppHandle, account_id: String) -> Result<(), String> {
    let dir = account_dir(&app, &account_id)?;
    std::fs::remove_dir_all(dir).map_err(|e| e.to_string())
}

fn extract_text(kind: &str, line: &str) -> Option<String> {
    let value: Value = serde_json::from_str(line).ok()?;
    if kind == "claude" {
        if value["type"] == "stream_event" && value["event"]["type"] == "content_block_delta" {
            return value["event"]["delta"]["text"].as_str().map(String::from);
        }
        return None;
    }
    if value["type"] == "item.completed" && value["item"]["type"] == "agent_message" {
        return value["item"]["text"].as_str().map(|t| format!("{}\n\n", t));
    }
    None
}

fn extract_error(kind: &str, line: &str) -> Option<String> {
    let value: Value = serde_json::from_str(line).ok()?;
    if kind == "claude" && value["type"] == "result" && value["is_error"] == true {
        let msg = value["result"].as_str().unwrap_or("");
        return Some(if msg.is_empty() { "Claude Code error. Is this account signed in?".into() } else { msg.to_string() });
    }
    if kind == "codex" && (value["type"] == "error" || value["type"] == "turn.failed") {
        let message = value["message"].as_str().or(value["error"]["message"].as_str());
        return Some(message.unwrap_or("Codex error").to_string());
    }
    None
}

#[tauri::command]
pub async fn cli_run(
    app: AppHandle,
    kind: String,
    account_id: String,
    prompt: String,
    model: Option<String>,
    run_id: String,
    effort: Option<String>,
    access: Option<String>,
) -> Result<(), String> {
    let full = access.as_deref() == Some("full");
    let read_files = full || access.as_deref() == Some("read");
    let effort = effort.filter(|e| ["low", "medium", "high"].contains(&e.as_str()));
    let mut cmd = cli_command(&app, &kind, Some(&account_id))?;
    if kind == "claude" {
        cmd.args([
            "-p",
            "--output-format",
            "stream-json",
            "--verbose",
            "--include-partial-messages",
            "--no-session-persistence",
            "--tools",
            if full { "default" } else if read_files { "Read,Glob,Grep" } else { "" },
        ]);
        if full {
            cmd.arg("--dangerously-skip-permissions");
        }
        if let Some(e) = &effort {
            cmd.args(["--effort", e]);
        }
    } else {
        cmd.args(["exec", "--json", "--skip-git-repo-check", "--sandbox", if full { "danger-full-access" } else { "read-only" }]);
        if let Some(e) = &effort {
            cmd.args(["-c", &format!("model_reasoning_effort={}", e)]);
        }
    }
    if let Some(model) = model.filter(|m| !m.trim().is_empty()) {
        cmd.args(["--model", model.trim()]);
    }
    if kind == "codex" {
        cmd.arg("-");
    }
    if read_files {
        if let Some(home) = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")) {
            cmd.current_dir(home);
        }
    } else {
        cmd.current_dir(std::env::temp_dir());
    }

    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start {}: {}", kind, e))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(prompt.as_bytes()).map_err(|e| e.to_string())?;
    }

    let stdout = child.stdout.take().ok_or("No stdout")?;
    let stderr = child.stderr.take().ok_or("No stderr")?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut error: Option<String> = None;
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Some(text) = extract_text(&kind, &line) {
                let _ = app.emit("mistbar://cli-chunk", CliChunk { run_id: run_id.clone(), text });
            } else if let Some(e) = extract_error(&kind, &line) {
                error = Some(e);
            }
        }
        let status = child.wait();
        if error.is_none() && !status.map(|s| s.success()).unwrap_or(false) {
            let err_text: String = BufReader::new(stderr).lines().map_while(Result::ok).collect::<Vec<_>>().join("\n");
            error = Some(if err_text.trim().is_empty() {
                format!("{} exited with an error. Is this account signed in?", kind)
            } else {
                err_text.chars().take(400).collect()
            });
        }
        let _ = app.emit("mistbar://cli-done", CliDone { run_id, error });
    });

    Ok(())
}

#[tauri::command]
pub fn open_in_editor(path: String) -> Result<bool, String> {
    let program = resolve_program("code");
    if program == "code" {
        return Ok(false);
    }
    command(&program).arg(&path).spawn().map(|_| true).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_file(app: AppHandle, path: String, reveal: bool) -> Result<(), String> {
    let p = std::path::PathBuf::from(&path);
    if !p.exists() {
        return Err(format!("File not found: {}", path));
    }
    if reveal {
        app.opener().reveal_item_in_dir(&p).map_err(|e| e.to_string())
    } else {
        app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
    }
}
