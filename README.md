<div align="center">

<img src="assets/icons/icon.png" alt="Xceef logo" width="128" height="128">

# Xceef

**See Beyond the Image**

A fast desktop viewer and editor for EXIF, IPTC and XMP metadata of images and videos<br>
(JPEG, PNG, TIFF, HEIC, RAW, MP4, MOV, MKV, AVI, WebM…) on macOS, Windows and Linux.

[Features](#features) · [Development](#development) · [Releasing](#releasing) · [Architecture](documentation/ARCHITECTURE.md)

<a href="https://buymeacoffee.com/rrajendran">☕ Buy me a coffee</a>

</div>

---

<div align="center">

Built with Tauri 2 (Rust backend) and a small vanilla-JS UI in the Liquid Glass style. ExifTool does the reading and writing; a copy is bundled, so nothing needs installing (macOS/Linux need the system `perl`, present by default).

</div>

## Features

- Categorised metadata view, filter, raw JSON view; editable fields and custom tags
- Undo/redo (50 steps) across saves, batch editing of many files, restore-original
- Automatic backup before the first save (`<file>.Xceef.backup`); originals are never modified without one
- Export to JSON / CSV / TXT; copy metadata
- File-tree sidebar, tabs, drag and drop of files and folders, "Open with" file associations, single instance
- 12 themes (Light, Dark, Classic Blue, Tech Neon, Elegant Purple, Warm Intelligence, Ocean, Forest, Sunset, Rose Quartz, Graphite, Nord) or follow the system
- Menu-bar / tray mode (hides from the Dock when the window closes; toggle in Settings)
- Signed in-app updates from GitHub Releases (manual check in the menu, optional check on launch)

Shortcuts: `Cmd/Ctrl+O` open · `Cmd/Ctrl+Shift+O` folder · `S` save · `Z` / `Shift+Z` undo/redo · `Shift+C` copy metadata · `E` export · `,` settings.

## Development

Requires Node 20+, Rust 1.92+ and (macOS/Linux) `perl`.

```sh
npm install
npm run dev          # tauri dev: hot-reload UI, devtools, verbose logging
npm test             # cargo tests (includes a real ExifTool round trip)
npm run build        # signed release bundles (needs TAURI_SIGNING_PRIVATE_KEY)
```

`npm run fetch-exiftool` downloads the pinned ExifTool into `src-tauri/resources/exiftool` (run automatically by dev/build).

## Releasing

Tag `vX.Y.Z` and push; `.github/workflows/release.yml` builds all platforms and uploads `latest.json`. Add the repository secrets `TAURI_SIGNING_PRIVATE_KEY` (and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if set). The matching public key is in `src-tauri/tauri.conf.json`.

See `documentation/ARCHITECTURE.md`.
