# Architecture

```
ui/                 Vite + vanilla ES modules (Liquid Glass CSS, 12 themes)
  src/main.js       boot, menu/shortcut routing, drag and drop, open-with queue
  src/viewer.js     tabs, metadata view, editing, undo/redo history
  src/tree.js       lazy file tree, selection, context menu
  src/sheets.js     settings, batch edit, export, about
  src/update.js     update banner / install flow
src-tauri/src/
  lib.rs            app state, plugins, window/tray/open events
  commands.rs       the only IPC surface (invoke handlers)
  exif.rs           ExifTool engine, tag validation, backup/restore, native read fallback, categorise
  media.rs          classify, list/scan folders, resolve dropped paths
  export.rs         JSON/CSV/TXT rendering (CSV formula-guarded)
  config.rs         settings.json (atomic writes), themes, default categories
  shell.rs          menu, tray, vibrancy, activation policy, argv handling
```

- **Engine order**: custom path → bundled ExifTool → system ExifTool → read-only native (`kamadak-exif`).
- **Safe writes**: tags are validated (no option injection, no rename/move tags); a `.Xceef.backup` is created once before the first write; ExifTool's `previous` values drive undo.
- **Open with / launch**: macOS `RunEvent::Opened`, Windows/Linux argv; a second launch forwards to the running instance (single-instance plugin). Paths queue in `AppState.pending` and the UI is told via `open-paths`.
- **Tray mode**: closing the window hides it; on macOS the activation policy becomes Accessory (no Dock icon).
- **Glass**: real vibrancy on macOS, Mica/Acrylic on Windows; Linux and unsupported webviews use CSS backdrop blur with opaque fallbacks.
- **Updates**: Tauri updater against `https://github.com/rrajendran/xceef/releases/latest/download/latest.json`, signature-verified.
