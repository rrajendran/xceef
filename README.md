# Xceef

**See Beyond the Image** - A professional Electron-based desktop application for viewing and editing EXIF metadata of images and videos.

## Features

- **Professional Metadata Viewer**: Browse and categorize EXIF, IPTC, and XMP metadata
- **Advanced Editing**: Edit metadata fields with undo/redo support (50-item history)
- **Auto-Backup**: Automatic backup creation before saving changes (.Xceef.backup)
- **Batch Processing**: Edit multiple files simultaneously
- **Export Capabilities**: Export metadata as JSON, CSV, or TXT
- **Keyboard Shortcuts**: 
  - `Cmd/Ctrl+O`: Open File
  - `Cmd/Ctrl+S`: Save Changes
  - `Cmd/Ctrl+Shift+C`: Copy Metadata
  - `Cmd/Ctrl+E`: Export Metadata
  - `Cmd/Ctrl+,`: Settings
- **Menu Bar App**: Runs in macOS menu bar (hides from dock when closed)
- **Modern UI**: VS Code-inspired dark theme with multiple color palettes
- **Cross-platform**: Windows, macOS, Linux support

## Prerequisites

- Node.js (v14 or later)
- ExifTool (must be installed on your system)
  - Download from: https://exiftool.org/
  - Ensure `exiftool` is in your PATH

## Development

1. Install dependencies: `npm install`
2. Run: `npm start`

## Building

To create installable packages:

- Windows: `npm run dist`
- Linux: `npm run dist`
- macOS: `npm run dist`

This will generate installers for Windows (NSIS), Linux (AppImage), and macOS (DMG for both Intel and Apple Silicon).

## Usage

1. Launch Xceef
2. Click the menu bar icon (macOS) or open from applications
3. Navigate the file tree in the sidebar to select images/videos
4. View categorized metadata in the main panel
5. Edit fields as needed
6. Save changes with auto-backup (Cmd/Ctrl+S)
7. Export metadata to JSON/CSV/TXT (Cmd/Ctrl+E)
8. Use undo/redo for change management

## Supported Formats

- **Images**: JPEG, PNG, TIFF, HEIC, RAW (CR2, NEF, and more)
- **Videos**: MP4, AVI, MOV, MKV, WMV, FLV, WebM

## Color Themes

- Classic Blue Professional
- Tech Neon
- Elegant Purple
- Warm Intelligence
- Light Clean Mode