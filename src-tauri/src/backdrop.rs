use base64::{engine::general_purpose::STANDARD, Engine};
use std::io::Cursor;

pub fn capture(x: i32, y: i32) -> Option<String> {
    let monitor = xcap::Monitor::from_point(x, y).ok()?;
    let img = monitor.capture_image().ok()?;
    let small = image::imageops::resize(&img, (img.width() / 6).max(1), (img.height() / 6).max(1), image::imageops::FilterType::Triangle);
    let rgb = image::DynamicImage::ImageRgba8(small).to_rgb8();
    let mut buf = Cursor::new(Vec::new());
    rgb.write_to(&mut buf, image::ImageFormat::Jpeg).ok()?;
    Some(format!("data:image/jpeg;base64,{}", STANDARD.encode(buf.into_inner())))
}
