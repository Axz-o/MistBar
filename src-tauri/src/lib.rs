mod backdrop;
mod cli;
mod files;
mod oauth;
mod secrets;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WebviewWindow,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

fn fit_to_monitor(window: &WebviewWindow) {
    let monitor = window
        .cursor_position()
        .ok()
        .and_then(|p| window.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| window.current_monitor().ok().flatten())
        .or_else(|| window.primary_monitor().ok().flatten());
    if let Some(m) = monitor {
        let _ = window.set_position(*m.position());
        let _ = window.set_size(*m.size());
    }
}

fn apply_backdrop(window: &WebviewWindow, enabled: bool) {
    #[cfg(target_os = "windows")]
    {
        if enabled {
let _ = window_vibrancy::clear_acrylic(window);
        } else {
            let _ = window_vibrancy::clear_acrylic(window);
        }
    }
    #[cfg(target_os = "macos")]
    {
        if enabled {
            let _ = window_vibrancy::apply_vibrancy(window, window_vibrancy::NSVisualEffectMaterial::HudWindow, None, None);
        } else {
            let _ = window_vibrancy::clear_vibrancy(window);
        }
    }
    let _ = (window, enabled);
}

fn show_overlay(app: &AppHandle) {
    let Some(window) = main_window(app) else { return };
    fit_to_monitor(&window);
    let _ = window.emit("mistbar://shown", ());
    let _ = window.emit("mistbar://backdrop", backdrop::cached());
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

fn hide_overlay(app: &AppHandle) {
    if let Some(window) = main_window(app) {
        let _ = window.hide();
    }
}

fn toggle_overlay(app: &AppHandle) {
    if let Some(window) = main_window(app) {
        if window.is_visible().unwrap_or(false) {
            hide_overlay(app);
        } else {
            show_overlay(app);
        }
    }
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    hide_overlay(&app);
}

#[tauri::command]
fn resize_window(_app: AppHandle, _height: f64) {}

#[tauri::command]
fn set_backdrop(app: AppHandle, enabled: bool) {
    if let Some(window) = main_window(&app) {
        apply_backdrop(&window, enabled);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let toggle_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &toggle_shortcut && event.state() == ShortcutState::Pressed {
                        toggle_overlay(app);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            app.global_shortcut().register(toggle_shortcut)?;
            backdrop::start(app.handle().clone());

            if let Some(window) = app.get_webview_window("main") {
                fit_to_monitor(&window);
                apply_backdrop(&window, false);
            }

            let show_item = MenuItem::with_id(app, "show", "Show Mistbar", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray = TrayIconBuilder::with_id("mistbar-tray")
                .tooltip("Mistbar")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_overlay(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_overlay(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            hide_window,
            resize_window,
            set_backdrop,
            oauth::oauth_pkce,
            cli::cli_status,
            cli::cli_run,
            cli::cli_login,
            cli::cli_install,
            cli::cli_account_status,
            cli::cli_remove_account,
            cli::open_in_editor,
            cli::open_file,
            secrets::secret_set,
            secrets::secret_get,
            secrets::secret_delete,
            files::list_folder,
            files::apply_moves,
            files::undo_moves
        ])
        .run(tauri::generate_context!())
        .expect("error while running Mistbar");
}
