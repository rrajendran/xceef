//! Native shell integration: window effects, menu bar, tray, "open with" delivery.

use crate::{
    config::{Settings, THEMES},
    AppState,
};
use std::path::PathBuf;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

pub const TRAY_ID: &str = "main";

/// Real OS translucency where available. Returns whether it was applied; otherwise the UI draws its own glass.
pub fn apply_window_effects(win: &tauri::WebviewWindow) -> bool {
    #[cfg(target_os = "macos")]
    {
        use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial};
        apply_vibrancy(win, NSVisualEffectMaterial::HudWindow, None, Some(18.0)).is_ok()
    }
    #[cfg(target_os = "windows")]
    {
        use window_vibrancy::{apply_acrylic, apply_mica};
        apply_mica(win, None).is_ok() || apply_acrylic(win, Some((18, 18, 18, 80))).is_ok()
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = win;
        false
    }
}

pub fn show_main(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Tray mode: hide the window and, on macOS, drop the Dock icon so Xceef lives in the menu bar only.
pub fn hide_to_tray(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
}

/// Apply the tray-mode setting live: show/hide the tray icon and restore the Dock icon when turned off.
pub fn set_tray_mode(app: &AppHandle, enabled: bool) {
    if let Some(t) = app.tray_by_id(TRAY_ID) {
        let _ = t.set_visible(enabled);
    }
    if !enabled {
        show_main(app);
    }
}

pub fn emit_menu(app: &AppHandle, id: &str) {
    if id == "tray-show" {
        return show_main(app);
    }
    if id == "quit" {
        return app.exit(0);
    }
    // Tray entries act on the main window, so bring it forward first.
    if id.starts_with("tray-") {
        show_main(app);
    }
    let id = id.strip_prefix("tray-").unwrap_or(id);
    let _ = app.emit("menu", id);
}

pub fn build_tray(app: &AppHandle, visible: bool) -> tauri::Result<()> {
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "tray-show", "Show Xceef", true, None::<&str>)?,
            &MenuItem::with_id(app, "tray-open-file", "Open File…", true, None::<&str>)?,
            &MenuItem::with_id(app, "tray-open-folder", "Open Folder…", true, None::<&str>)?,
            &MenuItem::with_id(
                app,
                "tray-check-updates",
                "Check for Updates…",
                true,
                None::<&str>,
            )?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "Quit Xceef", true, None::<&str>)?,
        ],
    )?;
    let mut b = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Xceef")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = e
            {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    let tray = b.build(app)?;
    tray.set_visible(visible)?;
    Ok(())
}

pub fn build_menu(app: &AppHandle, s: &Settings) -> tauri::Result<()> {
    let item =
        |id: &str, label: &str, accel: Option<&str>| MenuItem::with_id(app, id, label, true, accel);

    let themes = Submenu::with_id(app, "themes", "Theme", true)?;
    themes.append(&item("theme:system", "Match System", None)?)?;
    for (id, label, _) in THEMES {
        themes.append(&item(&format!("theme:{id}"), label, None)?)?;
    }

    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &item("open-file", "Open File…", Some("CmdOrCtrl+O"))?,
            &item("open-folder", "Open Folder…", Some("CmdOrCtrl+Shift+O"))?,
            &PredefinedMenuItem::separator(app)?,
            &item("save", "Save Changes", Some("CmdOrCtrl+S"))?,
            &item("export", "Export Metadata…", Some("CmdOrCtrl+E"))?,
            &item("restore", "Restore from Backup…", None)?,
        ],
    )?;
    if !cfg!(target_os = "macos") {
        // On macOS these live in the application menu.
        file.append(&PredefinedMenuItem::separator(app)?)?;
        file.append(&item("settings", "Settings…", Some("CmdOrCtrl+,"))?)?;
        file.append(&PredefinedMenuItem::quit(app, None)?)?;
    }
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            // Custom (not predefined) so the UI can route Undo/Redo between text fields and saved changes.
            &item("undo", "Undo", Some("CmdOrCtrl+Z"))?,
            &item("redo", "Redo", Some("CmdOrCtrl+Shift+Z"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &item("copy-metadata", "Copy Metadata", Some("CmdOrCtrl+Shift+C"))?,
            &item("batch-edit", "Batch Edit…", Some("CmdOrCtrl+B"))?,
        ],
    )?;
    let mut view_items: Vec<Box<dyn tauri::menu::IsMenuItem<tauri::Wry>>> = vec![
        Box::new(item("refresh", "Refresh", Some("CmdOrCtrl+R"))?),
        Box::new(item(
            "toggle-sidebar",
            "Toggle Sidebar",
            Some("CmdOrCtrl+\\"),
        )?),
        Box::new(themes),
    ];
    if cfg!(debug_assertions) || s.dev_tools {
        view_items.push(Box::new(PredefinedMenuItem::separator(app)?));
        view_items.push(Box::new(item(
            "devtools",
            "Toggle Developer Tools",
            Some("CmdOrCtrl+Alt+I"),
        )?));
    }
    let refs: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> =
        view_items.iter().map(|b| b.as_ref()).collect();
    let view = Submenu::with_items(app, "View", true, &refs)?;
    let help = Submenu::with_items(
        app,
        "Help",
        true,
        &[
            &item("check-updates", "Check for Updates…", None)?,
            &item("about", "About Xceef", None)?,
        ],
    )?;

    #[cfg(target_os = "macos")]
    let app_menu = Submenu::with_items(
        app,
        "Xceef",
        true,
        &[
            &item("about", "About Xceef", None)?,
            &item("check-updates", "Check for Updates…", None)?,
            &PredefinedMenuItem::separator(app)?,
            &item("settings", "Settings…", Some("CmdOrCtrl+,"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;
    #[cfg(target_os = "macos")]
    let menu = Menu::with_items(app, &[&app_menu, &file, &edit, &view, &help])?;
    #[cfg(not(target_os = "macos"))]
    let menu = Menu::with_items(app, &[&file, &edit, &view, &help])?;
    app.set_menu(menu)?;
    Ok(())
}

/// Turn argv / URLs into existing absolute paths (relative ones resolve against `cwd`); flags are ignored.
pub fn paths_from_args(args: impl Iterator<Item = String>, cwd: Option<PathBuf>) -> Vec<String> {
    args.filter(|a| !a.starts_with('-'))
        .map(PathBuf::from)
        .map(|p| {
            if p.is_absolute() {
                p
            } else {
                cwd.clone()
                    .unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
                    .join(p)
            }
        })
        .filter(|p| p.exists())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/// Paths that arrive before setup has registered the app state (macOS can deliver "opened file" events that early).
static EARLY_PATHS: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

/// Move any early paths into the pending queue; called once state exists.
pub fn drain_early(app: &AppHandle) {
    let early = std::mem::take(&mut *EARLY_PATHS.lock().expect("early lock"));
    if !early.is_empty() {
        app.state::<AppState>()
            .pending
            .lock()
            .expect("pending lock")
            .extend(early);
    }
}

/// Queue paths for the UI, bring the window forward and tell the UI to collect them.
pub fn deliver_paths(app: &AppHandle, paths: Vec<String>) {
    if app.try_state::<AppState>().is_none() {
        EARLY_PATHS.lock().expect("early lock").extend(paths);
        return;
    }
    if paths.is_empty() {
        show_main(app);
        return;
    }
    log::info!("opening {} path(s) from the OS", paths.len());
    app.state::<AppState>()
        .pending
        .lock()
        .expect("pending lock")
        .extend(paths);
    show_main(app);
    let _ = app.emit("open-paths", ());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn args_drop_flags_and_missing_files() {
        let d = std::env::temp_dir();
        let existing = d.to_string_lossy().into_owned();
        let out = paths_from_args(
            vec![
                "--dev".into(),
                existing.clone(),
                "/definitely/not/here.jpg".into(),
            ]
            .into_iter(),
            None,
        );
        assert_eq!(out, vec![existing]);
    }

    #[test]
    fn relative_args_resolve_against_cwd() {
        let d = std::env::temp_dir();
        let out = paths_from_args(vec![".".into()].into_iter(), Some(d.clone()));
        assert_eq!(out.len(), 1);
        assert!(PathBuf::from(&out[0]).starts_with(&d));
    }
}
