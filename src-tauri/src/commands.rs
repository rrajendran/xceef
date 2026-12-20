//! Tauri commands: the UI's whole interface to the backend.

use crate::{
    config::{Settings, THEMES},
    exif::{self, Change, Group, WriteOutcome},
    export::{self, Format},
    media::{self, Entry, Kind, Resolved},
    shell, AppState,
};
use serde::Serialize;
use serde_json::{Map, Value};
use std::{
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

type Res<T> = Result<T, String>;

fn err(e: impl ToString) -> String {
    e.to_string()
}

#[derive(Serialize)]
pub struct ThemeInfo {
    id: &'static str,
    label: &'static str,
    dark: bool,
}

#[derive(Serialize)]
pub struct EngineInfo {
    /// `bundled`, `custom`, `system` or `native` (read-only fallback).
    source: String,
    version: String,
}

#[derive(Serialize)]
pub struct Bootstrap {
    settings: Settings,
    themes: Vec<ThemeInfo>,
    platform: &'static str,
    version: String,
    home: Option<String>,
    native_glass: bool,
    engine: EngineInfo,
    debug: bool,
}

fn engine_info(state: &AppState) -> EngineInfo {
    match state.tool() {
        Some(t) => EngineInfo {
            source: t.source.into(),
            version: t.version.clone(),
        },
        None => EngineInfo {
            source: "native".into(),
            version: String::new(),
        },
    }
}

#[tauri::command(async)]
pub fn bootstrap(app: AppHandle, state: State<AppState>) -> Bootstrap {
    Bootstrap {
        settings: state.settings.get(),
        themes: THEMES
            .iter()
            .map(|&(id, label, dark)| ThemeInfo { id, label, dark })
            .collect(),
        platform: std::env::consts::OS,
        version: app.package_info().version.to_string(),
        home: std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
            .map(|h| h.to_string_lossy().into_owned()),
        native_glass: *state.native_glass.lock().expect("glass lock"),
        engine: engine_info(&state),
        debug: cfg!(debug_assertions),
    }
}

#[derive(Serialize)]
pub struct SettingsResult {
    settings: Settings,
    engine: EngineInfo,
}

#[tauri::command(async)]
pub fn update_settings(
    app: AppHandle,
    state: State<AppState>,
    patch: Value,
) -> Res<SettingsResult> {
    let before = state.settings.get();
    let after = state.settings.patch(patch)?;
    if before.exiftool_path != after.exiftool_path {
        state.forget_tool();
    }
    if before.tray_mode != after.tray_mode {
        shell::set_tray_mode(&app, after.tray_mode);
    }
    if before.dev_tools != after.dev_tools {
        shell::build_menu(&app, &after).map_err(err)?;
    }
    Ok(SettingsResult {
        engine: engine_info(&state),
        settings: after,
    })
}

#[tauri::command(async)]
pub fn list_writable_tags(state: State<AppState>) -> Res<Vec<String>> {
    require_tool(&state)?.writable_tags()
}

#[tauri::command(async)]
pub fn reset_settings(app: AppHandle, state: State<AppState>) -> Res<SettingsResult> {
    let after = state.settings.reset()?;
    state.forget_tool();
    shell::set_tray_mode(&app, after.tray_mode);
    shell::build_menu(&app, &after).map_err(err)?;
    Ok(SettingsResult {
        engine: engine_info(&state),
        settings: after,
    })
}

#[tauri::command(async)]
pub fn list_dir(state: State<AppState>, path: String) -> Res<Vec<Entry>> {
    media::list_dir(Path::new(&path), &state.settings.get())
}

#[tauri::command(async)]
pub fn scan_media(state: State<AppState>, path: String) -> Vec<String> {
    media::scan(Path::new(&path), &state.settings.get())
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

#[tauri::command(async)]
pub fn resolve_paths(state: State<AppState>, paths: Vec<String>) -> Resolved {
    media::resolve_paths(&paths, &state.settings.get())
}

#[derive(Serialize)]
pub struct MetadataView {
    path: String,
    name: String,
    directory: String,
    kind: Kind,
    size: u64,
    modified: Option<u64>,
    /// `exiftool` (read/write) or `native` (read-only fallback).
    engine: &'static str,
    writable: bool,
    has_backup: bool,
    groups: Vec<Group>,
    raw: Map<String, Value>,
}

fn load_metadata(state: &AppState, path: &str) -> Res<(Map<String, Value>, &'static str)> {
    if !Path::new(path).is_absolute() {
        return Err("path must be absolute".into());
    }
    match state.tool() {
        Some(t) => Ok((t.read(path)?, "exiftool")),
        None => Ok((exif::read_native(Path::new(path))?, "native")),
    }
}

#[tauri::command(async)]
pub fn read_metadata(state: State<AppState>, path: String) -> Res<MetadataView> {
    let settings = state.settings.get();
    let p = PathBuf::from(&path);
    let stat = std::fs::metadata(&p).map_err(|e| format!("{path}: {e}"))?;
    let (raw, engine) = load_metadata(&state, &path)?;
    Ok(MetadataView {
        name: p
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
        directory: p
            .parent()
            .unwrap_or(Path::new(""))
            .to_string_lossy()
            .into_owned(),
        kind: media::classify(&p, &settings),
        size: stat.len(),
        modified: stat
            .modified()
            .ok()
            .and_then(|m| m.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs()),
        engine,
        writable: engine == "exiftool",
        has_backup: exif::backup_path(&p).is_file(),
        groups: exif::categorize(&raw, &settings.categories),
        raw,
        path,
    })
}

fn require_tool(state: &AppState) -> Res<std::sync::Arc<exif::ExifTool>> {
    state.tool().ok_or_else(|| {
        "ExifTool is not available, so metadata is read-only. Set its location in Settings."
            .to_string()
    })
}

#[tauri::command(async)]
pub fn write_metadata(
    state: State<AppState>,
    path: String,
    changes: Vec<Change>,
) -> Res<WriteOutcome> {
    require_tool(&state)?.write(&path, &changes)
}

#[derive(Serialize)]
pub struct BatchItem {
    path: String,
    ok: bool,
    error: Option<String>,
    outcome: Option<WriteOutcome>,
}

/// Apply the same edits to many files. Each file is backed up and written independently; one failure does not stop the rest.
#[tauri::command(async)]
pub fn batch_write(
    state: State<AppState>,
    paths: Vec<String>,
    changes: Vec<Change>,
) -> Res<Vec<BatchItem>> {
    let tool = require_tool(&state)?;
    let settings = state.settings.get();
    Ok(paths
        .into_iter()
        .map(|path| {
            if media::classify(Path::new(&path), &settings) == Kind::Unknown {
                return BatchItem {
                    path,
                    ok: false,
                    error: Some("unsupported file type".into()),
                    outcome: None,
                };
            }
            match tool.write(&path, &changes) {
                Ok(o) => BatchItem {
                    path,
                    ok: true,
                    error: None,
                    outcome: Some(o),
                },
                Err(e) => BatchItem {
                    path,
                    ok: false,
                    error: Some(e),
                    outcome: None,
                },
            }
        })
        .collect())
}

#[tauri::command(async)]
pub fn restore_backup(path: String) -> Res<()> {
    exif::restore_backup(Path::new(&path))
}

/// Ask where to save, then write the chosen format (taken from the file extension; JSON by default).
#[tauri::command(async)]
pub fn export_metadata(
    app: AppHandle,
    state: State<AppState>,
    paths: Vec<String>,
    format: Option<String>,
) -> Res<Option<String>> {
    if paths.is_empty() {
        return Err("nothing to export".into());
    }
    let mut files = Vec::new();
    for p in &paths {
        let (raw, _) = load_metadata(&state, p)?;
        files.push((p.clone(), raw));
    }
    let default_name = match paths.as_slice() {
        [one] => format!(
            "{}_metadata",
            Path::new(one)
                .file_stem()
                .unwrap_or_default()
                .to_string_lossy()
        ),
        _ => "xceef_export".into(),
    };
    let chosen = format.as_deref().and_then(Format::parse);
    let mut dialog = app
        .dialog()
        .file()
        .set_title("Export Metadata")
        .set_file_name(default_name);
    dialog = match chosen {
        Some(f) => dialog.add_filter(f.label(), &[f.extension()]),
        None => dialog
            .add_filter("JSON", &["json"])
            .add_filter("CSV", &["csv"])
            .add_filter("Excel", &["xlsx"])
            .add_filter("Text", &["txt"]),
    };
    let Some(dest) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let mut dest = dest.into_path().map_err(err)?;
    // The chosen format wins; otherwise the extension decides (JSON by default).
    let fmt = chosen
        .or_else(|| {
            dest.extension()
                .and_then(|e| e.to_str())
                .and_then(Format::parse)
        })
        .unwrap_or(Format::Json);
    if dest.extension().and_then(|e| e.to_str()) != Some(fmt.extension()) {
        dest.set_extension(fmt.extension());
    }
    let bytes = if fmt == Format::Xlsx {
        export::render_xlsx(&files, &state.settings.get().categories).map_err(err)?
    } else {
        export::render(&files, fmt).into_bytes()
    };
    crate::config::write_atomic(&dest, &bytes)?;
    Ok(Some(dest.to_string_lossy().into_owned()))
}

#[tauri::command(async)]
pub fn pick_files(app: AppHandle, state: State<AppState>) -> Vec<String> {
    let s = state.settings.get();
    let exts: Vec<&str> = s
        .image_extensions
        .iter()
        .chain(&s.video_extensions)
        .chain(&s.audio_extensions)
        .map(String::as_str)
        .collect();
    app.dialog()
        .file()
        .set_title("Open File")
        .add_filter("Media", &exts)
        .add_filter("All files", &["*"])
        .blocking_pick_files()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

#[tauri::command(async)]
pub fn pick_folder(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .set_title("Open Folder")
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn take_pending_paths(state: State<AppState>) -> Vec<String> {
    std::mem::take(&mut *state.pending.lock().expect("pending lock"))
}

#[tauri::command(async)]
pub fn reveal_path(path: String) -> Res<()> {
    let p = Path::new(&path);
    let (cmd, args): (&str, Vec<String>) = if cfg!(target_os = "macos") {
        ("open", vec!["-R".into(), path.clone()])
    } else if cfg!(windows) {
        ("explorer", vec![format!("/select,{path}")])
    } else {
        (
            "xdg-open",
            vec![p.parent().unwrap_or(p).to_string_lossy().into_owned()],
        )
    };
    std::process::Command::new(cmd)
        .args(args)
        .spawn()
        .map(|_| ())
        .map_err(err)
}

/// Only these https URLs may be opened in the system browser.
const ALLOWED_URLS: &[&str] = &[
    "https://buymeacoffee.com/",
    "https://github.com/rrajendran/xceef",
];

fn url_allowed(url: &str) -> bool {
    !url.contains(char::is_whitespace)
        && ALLOWED_URLS
            .iter()
            .any(|a| url == a.trim_end_matches('/') || url.starts_with(a))
}

#[tauri::command(async)]
pub fn open_url(url: String) -> Res<()> {
    if !url_allowed(&url) {
        return Err("This link is not allowed".into());
    }
    let (cmd, args): (&str, Vec<String>) = if cfg!(target_os = "macos") {
        ("open", vec![url])
    } else if cfg!(windows) {
        ("explorer", vec![url])
    } else {
        ("xdg-open", vec![url])
    };
    std::process::Command::new(cmd)
        .args(args)
        .spawn()
        .map(|_| ())
        .map_err(err)
}

#[tauri::command]
pub fn toggle_devtools(app: AppHandle, state: State<AppState>) {
    use tauri::Manager;
    if !(cfg!(debug_assertions) || state.settings.get().dev_tools) {
        return;
    }
    if let Some(w) = app.get_webview_window("main") {
        if w.is_devtools_open() {
            w.close_devtools();
        } else {
            w.open_devtools();
        }
    }
}

#[derive(Serialize)]
pub struct UpdateInfo {
    version: String,
    current: String,
    notes: Option<String>,
}

/// Ask GitHub Releases (rrajendran/xceef) for a newer signed build. Sends no user data.
#[tauri::command(async)]
pub async fn check_update(app: AppHandle) -> Res<Option<UpdateInfo>> {
    let updater = app.updater().map_err(err)?;
    Ok(updater.check().await.map_err(err)?.map(|u| UpdateInfo {
        version: u.version.clone(),
        current: u.current_version.clone(),
        notes: u.body.clone(),
    }))
}

/// Download, verify the signature, install, then restart. Emits `update-progress` {downloaded,total}.
#[tauri::command(async)]
pub async fn install_update(app: AppHandle) -> Res<()> {
    let updater = app.updater().map_err(err)?;
    let Some(update) = updater.check().await.map_err(err)? else {
        return Err("Already up to date".into());
    };
    let mut downloaded: u64 = 0;
    let emitter = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = emitter.emit(
                    "update-progress",
                    serde_json::json!({ "downloaded": downloaded, "total": total }),
                );
            },
            || {},
        )
        .await
        .map_err(err)?;
    app.restart();
}

#[cfg(test)]
mod url_tests {
    use super::url_allowed;

    #[test]
    fn only_allow_listed_https_urls() {
        assert!(url_allowed("https://buymeacoffee.com/rrajendran"));
        assert!(url_allowed("https://github.com/rrajendran/xceef/releases"));
        assert!(!url_allowed("http://buymeacoffee.com/x"));
        assert!(!url_allowed(
            "https://evil.example/https://buymeacoffee.com/"
        ));
        assert!(!url_allowed("file:///etc/passwd"));
        assert!(!url_allowed("https://buymeacoffee.com/a b"));
    }
}
