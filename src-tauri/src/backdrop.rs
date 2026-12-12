use base64::{engine::general_purpose::STANDARD, Engine};
use std::io::Cursor;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

#[derive(Default)]
pub struct Backdrop(pub Mutex<Option<String>>);

pub fn capture(app: &AppHandle, x: i32, y: i32) {
    let shot = (|| -> Option<String> {
        let monitor = xcap::Monitor::from_point(x, y).ok()?;
        let img = monitor.capture_image().ok()?;
        let small = image::imageops::thumbnail(&img, img.width() / 3, img.height() / 3);
        let rgb = image::DynamicImage::ImageRgba8(small).to_rgb8();
        let mut buf = Cursor::new(Vec::new());
        rgb.write_to(&mut buf, image::ImageFormat::Jpeg).ok()?;
        Some(format!("data:image/jpeg;base64,{}", STANDARD.encode(buf.into_inner())))
    })();
    if let Some(state) = app.try_state::<Backdrop>() {
        *state.0.lock().unwrap() = shot;
    }
}

#[tauri::command]
pub fn get_backdrop(state: tauri::State<Backdrop>) -> Option<String> {
    state.0.lock().unwrap().clone()
}
