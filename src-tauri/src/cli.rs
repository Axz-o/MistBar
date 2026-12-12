use serde::Serialize;
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Serialize, Clone)]
pub struct CliInfo {
    kind: String,
    installed: bool,
    version: String,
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

fn binary(kind: &str) -> Result<&'static str, String> {
    match kind {
        "claude" => Ok("claude"),
        "codex" => Ok("codex"),
        _ => Err(format!("Unknown CLI: {}", kind)),
    }
}

fn command(bin: &str) -> Command {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("cmd");
        cmd.arg("/C").arg(bin).creation_flags(CREATE_NO_WINDOW);
        cmd
    }
    #[cfg(not(windows))]
    {
        Command::new(bin)
    }
}

#[tauri::command]
pub async fn cli_status() -> Vec<CliInfo> {
    tauri::async_runtime::spawn_blocking(|| {
        ["claude", "codex"]
            .iter()
            .map(|kind| {
                let output = command(kind).arg("--version").stdin(Stdio::null()).output();
                match output {
                    Ok(out) if out.status.success() => CliInfo {
                        kind: kind.to_string(),
                        installed: true,
                        version: String::from_utf8_lossy(&out.stdout).trim().to_string(),
                    },
                    _ => CliInfo {
                        kind: kind.to_string(),
                        installed: false,
                        version: String::new(),
                    },
                }
            })
            .collect()
    })
    .await
    .unwrap_or_default()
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
        return value["item"]["text"].as_str().map(|t| format!("{}\n", t));
    }
    None
}

fn extract_error(kind: &str, line: &str) -> Option<String> {
    let value: Value = serde_json::from_str(line).ok()?;
    if kind == "claude" && value["type"] == "result" && value["is_error"] == true {
        return Some(value["result"].as_str().unwrap_or("Claude Code error").to_string());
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
    prompt: String,
    model: Option<String>,
    run_id: String,
) -> Result<(), String> {
    let bin = binary(&kind)?;
    let mut cmd = command(bin);
    if kind == "claude" {
        cmd.args([
            "-p",
            "--output-format",
            "stream-json",
            "--verbose",
            "--include-partial-messages",
            "--no-session-persistence",
            "--tools",
            "",
        ]);
    } else {
        cmd.args(["exec", "--json", "--skip-git-repo-check", "--sandbox", "read-only"]);
    }
    if let Some(model) = model.filter(|m| !m.trim().is_empty()) {
        cmd.args(["--model", model.trim()]);
    }
    if kind == "codex" {
        cmd.arg("-");
    }
    if let Some(dir) = std::env::temp_dir().to_str() {
        cmd.current_dir(dir);
    }

    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start {}: {}", bin, e))?;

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
            let err_text: String = BufReader::new(stderr)
                .lines()
                .map_while(Result::ok)
                .collect::<Vec<_>>()
                .join("\n");
            error = Some(if err_text.trim().is_empty() {
                format!("{} exited with an error. Is it installed and signed in?", bin)
            } else {
                err_text.chars().take(400).collect()
            });
        }
        let _ = app.emit("mistbar://cli-done", CliDone { run_id, error });
    });

    Ok(())
}

#[tauri::command]
pub fn cli_login(kind: String) -> Result<(), String> {
    let bin = binary(&kind)?;
    let login = if kind == "claude" { "claude" } else { "codex login" };
    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "Mistbar sign-in", "cmd", "/K", login])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("osascript")
            .args(["-e", &format!("tell application \"Terminal\" to do script \"{}\"", login)])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("x-terminal-emulator")
            .args(["-e", login])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    let _ = bin;
    Ok(())
}
