use base64::{engine::general_purpose::STANDARD, Engine};
use std::io::Cursor;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager};

static CACHE: Mutex<Option<String>> = Mutex::new(None);

pub fn capture(x: i32, y: i32) -> Option<String> {
    let monitor = xcap::Monitor::from_point(x, y).ok()?;
    let img = monitor.capture_image().ok()?;
    let small = image::imageops::resize(&img, (img.width() / 6).max(1), (img.height() / 6).max(1), image::imageops::FilterType::Triangle);
    let rgb = image::DynamicImage::ImageRgba8(small).to_rgb8();
    let mut buf = Cursor::new(Vec::new());
    rgb.write_to(&mut buf, image::ImageFormat::Jpeg).ok()?;
    Some(format!("data:image/jpeg;base64,{}", STANDARD.encode(buf.into_inner())))
}

pub fn cached() -> Option<String> {
    CACHE.lock().ok()?.clone()
}

pub fn start(app: AppHandle) {
    std::thread::spawn(move || loop {
        if let Some(window) = app.get_webview_window("main") {
            if !window.is_visible().unwrap_or(false) {
                if let Ok(p) = window.cursor_position() {
                    if let Some(shot) = capture(p.x as i32, p.y as i32) {
                        if let Ok(mut c) = CACHE.lock() {
                            *c = Some(shot);
                        }
                    }
                }
            }
        }
        std::thread::sleep(Duration::from_millis(1500));
    });
}
