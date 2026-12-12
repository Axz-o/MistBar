use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const SUCCESS_PAGE: &str = "<!doctype html><html><head><meta charset=\"utf-8\"><title>Mistbar</title></head><body style=\"margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0A0A0B;color:#e4e4e7;font-family:system-ui,sans-serif\"><div style=\"text-align:center\"><p style=\"font-size:16px\">Mistbar is connected to OpenRouter.</p><p style=\"font-size:13px;color:#71717a\">You can close this tab and return to Mistbar.</p></div></body></html>";

fn extract_code(request: &str) -> Option<String> {
    let path = request.lines().next()?.split_whitespace().nth(1)?;
    let query = path.split_once('?')?.1;
    query
        .split('&')
        .filter_map(|pair| pair.split_once('='))
        .find(|(key, _)| *key == "code")
        .map(|(_, value)| value.to_string())
}

#[tauri::command]
pub fn start_oauth_listener(app: AppHandle) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:3000")
        .or_else(|_| TcpListener::bind("127.0.0.1:0"))
        .map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();

    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
            let mut buffer = [0u8; 8192];
            let size = stream.read(&mut buffer).unwrap_or(0);
            let request = String::from_utf8_lossy(&buffer[..size]);
            match extract_code(&request) {
                Some(code) => {
                    let response = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                        SUCCESS_PAGE.len(),
                        SUCCESS_PAGE
                    );
                    let _ = stream.write_all(response.as_bytes());
                    let _ = app.emit("mistbar://oauth-code", code);
                    break;
                }
                None => {
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                }
            }
        }
    });

    Ok(port)
}
