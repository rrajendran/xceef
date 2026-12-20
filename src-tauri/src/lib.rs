//! Xceef: EXIF / IPTC / XMP viewer and editor. Rust backend for the Tauri 2 shell.

pub mod commands;
pub mod config;
pub mod exif;
pub mod export;
pub mod media;
pub mod shell;

use config::SettingsStore;
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{Manager, WindowEvent};

pub struct AppState {
    pub settings: SettingsStore,
    pub resource_dir: Option<PathBuf>,
    tool: Mutex<Option<Option<Arc<exif::ExifTool>>>>,
    /// Paths handed to us by "Open with", the command line or a second launch, waiting for the UI to take them.
    pub pending: Mutex<Vec<String>>,
    pub native_glass: Mutex<bool>,
}

impl AppState {
    /// The located ExifTool (cached). `None` means only the native read-only fallback is available.
    pub fn tool(&self) -> Option<Arc<exif::ExifTool>> {
        let mut slot = self.tool.lock().expect("tool lock");
        slot.get_or_insert_with(|| {
            let custom = self.settings.get().exiftool_path;
            let found = exif::ExifTool::locate(&custom, self.resource_dir.as_deref()).map(Arc::new);
            match &found {
                Some(t) => log::info!("ExifTool {} ({})", t.version, t.source),
                None => {
                    log::warn!("ExifTool not found; falling back to the native read-only reader")
                }
            }
            found
        })
        .clone()
    }

    pub fn forget_tool(&self) {
        *self.tool.lock().expect("tool lock") = None;
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let debug = cfg!(debug_assertions);
    let app = tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(if debug {
                    log::LevelFilter::Debug
                } else {
                    log::LevelFilter::Info
                })
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // A second launch (for example "Open with" while Xceef is running) is forwarded here instead of starting a new app.
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            let paths = shell::paths_from_args(argv.into_iter().skip(1), Some(PathBuf::from(cwd)));
            shell::deliver_paths(app, paths);
        }))
        .setup(move |app| {
            let cfg_dir = app.path().app_config_dir()?;
            std::fs::create_dir_all(&cfg_dir)?;
            let settings = SettingsStore::open(&cfg_dir);
            let initial = settings.get();
            app.manage(AppState {
                settings,
                resource_dir: app.path().resource_dir().ok(),
                tool: Mutex::new(None),
                pending: Mutex::new(Vec::new()),
                native_glass: Mutex::new(false),
            });

            shell::drain_early(app.handle());
            if let Some(win) = app.get_webview_window("main") {
                let glass = shell::apply_window_effects(&win);
                *app.state::<AppState>()
                    .native_glass
                    .lock()
                    .expect("glass lock") = glass;
                if debug {
                    win.open_devtools();
                }
            }
            shell::build_menu(app.handle(), &initial)?;
            shell::build_tray(app.handle(), initial.tray_mode)?;
            // Files passed on the command line (Windows / Linux "Open with", or `xceef photo.jpg`).
            let paths = shell::paths_from_args(std::env::args().skip(1), None);
            if !paths.is_empty() {
                app.state::<AppState>()
                    .pending
                    .lock()
                    .expect("pending lock")
                    .extend(paths);
            }
            log::info!(
                "Xceef {} started (debug={debug})",
                app.package_info().version
            );
            Ok(())
        })
        .on_menu_event(|app, event| shell::emit_menu(app, event.id().as_ref()))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main"
                    && window
                        .app_handle()
                        .state::<AppState>()
                        .settings
                        .get()
                        .tray_mode
                {
                    api.prevent_close();
                    shell::hide_to_tray(window.app_handle());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::update_settings,
            commands::reset_settings,
            commands::list_writable_tags,
            commands::list_dir,
            commands::scan_media,
            commands::resolve_paths,
            commands::read_metadata,
            commands::write_metadata,
            commands::batch_write,
            commands::restore_backup,
            commands::export_metadata,
            commands::pick_files,
            commands::pick_folder,
            commands::take_pending_paths,
            commands::reveal_path,
            commands::open_url,
            commands::toggle_devtools,
            commands::check_update,
            commands::install_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Xceef");

    app.run(|app, event| match event {
        // macOS: files opened from Finder / the Dock ("Open with", drop on the app icon) arrive as URLs.
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Opened { urls } => {
            let paths = urls
                .into_iter()
                .filter_map(|u| u.to_file_path().ok())
                .map(|p| p.to_string_lossy().into_owned())
                .collect();
            shell::deliver_paths(app, paths);
        }
        // macOS: clicking the Dock icon while the window is hidden brings it back.
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Reopen { .. } => shell::show_main(app),
        _ => {
            let _ = app;
        }
    });
}
