use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::RngCore;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const SUCCESS_PAGE: &str = "<!doctype html><html><head><meta charset=\"utf-8\"><title>Mistbar</title></head><body style=\"margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0A0A0B;color:#e4e4e7;font-family:system-ui,sans-serif\"><div style=\"text-align:center\"><p style=\"font-size:16px\">Mistbar account connected.</p><p style=\"font-size:13px;color:#71717a\">You can close this tab and return to Mistbar.</p></div></body></html>";

#[derive(Serialize)]
pub struct OAuthResult {
    code: String,
    code_verifier: String,
    redirect_uri: String,
}

fn random_token(len: usize) -> String {
    let mut bytes = vec![0u8; len];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn url_encode(value: &str) -> String {
    value
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{:02X}", b),
        })
        .collect()
}

fn url_decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                if let Ok(b) = u8::from_str_radix(&value[i + 1..i + 3], 16) {
                    out.push(b);
                    i += 3;
                    continue;
                }
                out.push(b'%');
            }
            b'+' => out.push(b' '),
            b => out.push(b),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn query_params(request: &str) -> Option<Vec<(String, String)>> {
    let path = request.lines().next()?.split_whitespace().nth(1)?;
    let query = path.split_once('?')?.1;
    Some(
        query
            .split('&')
            .filter_map(|pair| pair.split_once('='))
            .map(|(k, v)| (k.to_string(), url_decode(v)))
            .collect(),
    )
}

fn respond(stream: &mut std::net::TcpStream, status: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        body.len(),
        body
    );
    let _ = stream.write_all(response.as_bytes());
}

fn wait_for_code(listener: TcpListener, state: &str) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(300);
    while Instant::now() < deadline {
        let mut stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
            Err(e) => return Err(e.to_string()),
        };
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let mut buffer = [0u8; 8192];
        let size = stream.read(&mut buffer).unwrap_or(0);
        let request = String::from_utf8_lossy(&buffer[..size]);
        let Some(params) = query_params(&request) else {
            respond(&mut stream, "404 Not Found", "");
            continue;
        };
        let get = |key: &str| params.iter().find(|(k, _)| k == key).map(|(_, v)| v.clone());
        if let Some(error) = get("error") {
            respond(&mut stream, "400 Bad Request", "Sign-in was cancelled. You can close this tab.");
            return Err(error);
        }
        let Some(code) = get("code") else {
            respond(&mut stream, "404 Not Found", "");
            continue;
        };
        if let Some(returned) = get("state") {
            if returned != state {
                respond(&mut stream, "400 Bad Request", "State mismatch. You can close this tab.");
                return Err("State mismatch".into());
            }
        }
        respond(&mut stream, "200 OK", SUCCESS_PAGE);
        return Ok(code);
    }
    Err("Sign-in timed out".into())
}

#[tauri::command]
pub async fn oauth_pkce(
    app: AppHandle,
    authorize_url: String,
    client_id: Option<String>,
    scope: Option<String>,
    redirect_param: Option<String>,
) -> Result<OAuthResult, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://localhost:{}/callback", port);

    let code_verifier = random_token(32);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(code_verifier.as_bytes()));
    let state = random_token(16);

    let separator = if authorize_url.contains('?') { '&' } else { '?' };
    let redirect_key = redirect_param.unwrap_or_else(|| "redirect_uri".into());
    let mut url = format!(
        "{}{}{}={}&response_type=code&code_challenge={}&code_challenge_method=S256&state={}",
        authorize_url,
        separator,
        redirect_key,
        url_encode(&redirect_uri),
        challenge,
        state
    );
    if let Some(id) = client_id.filter(|v| !v.is_empty()) {
        url.push_str(&format!("&client_id={}", url_encode(&id)));
    }
    if let Some(scope) = scope.filter(|v| !v.is_empty()) {
        url.push_str(&format!("&scope={}", url_encode(&scope)));
    }

    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())?;

    let code = tauri::async_runtime::spawn_blocking(move || wait_for_code(listener, &state))
        .await
        .map_err(|e| e.to_string())??;

    Ok(OAuthResult {
        code,
        code_verifier,
        redirect_uri,
    })
}
