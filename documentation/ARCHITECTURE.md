# Xceef Auto-Update Architecture

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Xceef Application                           │
├─────────────────────────────────────────────────────────────────────┤
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │                     Main Process                              │  │
│  │  (src/main/main.js)                                          │  │
│  │                                                               │  │
│  │  ┌────────────────────────────────────────────────────────┐ │  │
│  │  │         AutoUpdateService                              │ │  │
│  │  │  (src/services/AutoUpdateService.js)                  │ │  │
│  │  │                                                        │ │  │
│  │  │  • Initialize electron-updater                       │ │  │
│  │  │  • Check for updates                                 │ │  │
│  │  │  • Handle update events                              │ │  │
│  │  │  • Show dialogs                                      │ │  │
│  │  │  • Manage download/install                           │ │  │
│  │  └────────────────────────────────────────────────────────┘ │  │
│  │                          │                                    │  │
│  │                          │ IPC                                │  │
│  │                          ▼                                    │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                             │                                        │
│                             │                                        │
│  ┌─────────────────────────┴────────────────────────────────────┐  │
│  │                  Renderer Process                             │  │
│  │  (src/renderer/)                                              │  │
│  │                                                               │  │
│  │  ┌────────────────────────────────────────────────────────┐ │  │
│  │  │      Update Notification UI                           │ │  │
│  │  │  (update-notification.js)                            │ │  │
│  │  │                                                       │ │  │
│  │  │  • Display notification banner                      │ │  │
│  │  │  • Show download progress                           │ │  │
│  │  │  • Handle theme changes                             │ │  │
│  │  └────────────────────────────────────────────────────────┘ │  │
│  │                                                               │  │
│  │  ┌────────────────────────────────────────────────────────┐ │  │
│  │  │      Main UI (index.pug)                              │ │  │
│  │  │                                                        │ │  │
│  │  │  • Application interface                             │ │  │
│  │  │  • EXIF viewer/editor                                │ │  │
│  │  └────────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                       │
└───────────────────────────────┬───────────────────────────────────────┘
                                │
                                │ HTTPS
                                ▼
        ┌─────────────────────────────────────────────┐
        │          GitHub Releases API                │
        │  (api.github.com/repos/user/xceef/releases)│
        │                                             │
        │  • Version metadata                         │
        │  • Release notes                            │
        │  • Download URLs                            │
        │  • Platform-specific assets                 │
        └─────────────────────────────────────────────┘
                                │
                                │
                                ▼
        ┌─────────────────────────────────────────────┐
        │         Release Assets (Downloads)          │
        │                                             │
        │  • Xceef-1.0.1.dmg (macOS)                 │
        │  • Xceef Setup 1.0.1.exe (Windows)         │
        │  • Xceef-1.0.1.AppImage (Linux)            │
        └─────────────────────────────────────────────┘
```

## Update Flow Sequence

```
User Starts App
     │
     ├──► Main Process Initializes
     │         │
     │         ├──► Create Windows
     │         │
     │         ├──► Initialize AutoUpdateService
     │         │         │
     │         │         └──► Configure electron-updater
     │         │
     │         └──► Wait 3 seconds
     │                   │
     │                   └──► checkForUpdates()
     │                             │
     ├─────────────────────────────┘
     │
     ├──► Check GitHub Releases API
     │         │
     │         ├──── Get latest version
     │         │
     │         └──── Compare with current version
     │                   │
     │                   ├─── Same Version ─────► Continue normal operation
     │                   │
     │                   └─── New Version Available
     │                             │
     │                             └──► Show "Update Available" Dialog
     │                                       │
     ├───────────────────────────────────────┘
     │
     ├──► User Choice:
     │      │
     │      ├─── "Download Update"
     │      │         │
     │      │         ├──► Start background download
     │      │         │         │
     │      │         │         ├──► Show progress notification
     │      │         │         │         │
     │      │         │         │         └──► Update progress bar (0-100%)
     │      │         │         │
     │      │         │         └──► Download complete
     │      │         │                   │
     │      │         │                   └──► Show "Update Ready" Dialog
     │      │         │                             │
     │      │         └───────────────────────────────┘
     │      │                                       │
     │      │                                       ├─── "Restart Now"
     │      │                                       │         │
     │      │                                       │         └──► Quit & Install
     │      │                                       │                   │
     │      │                                       │                   ├──► App quits
     │      │                                       │                   │
     │      │                                       │                   ├──► Install update
     │      │                                       │                   │
     │      │                                       │                   └──► App restarts (new version)
     │      │                                       │
     │      │                                       └─── "Restart Later"
     │      │                                                 │
     │      │                                                 └──► Install on next quit
     │      │
     │      ├─── "Remind Me Later"
     │      │         │
     │      │         └──► Check again on next launch
     │      │
     │      └─── "Skip This Version"
     │                │
     │                └──► Don't notify for this version
     │
     └──► Continue normal operation
```

## Component Interaction

```
┌──────────────────┐         ┌──────────────────┐         ┌──────────────────┐
│   Application    │         │  AutoUpdate      │         │   GitHub         │
│   Lifecycle      │         │   Service        │         │   Releases       │
└────────┬─────────┘         └────────┬─────────┘         └────────┬─────────┘
         │                            │                            │
         │  App Ready                 │                            │
         ├───────────────────────────>│                            │
         │                            │                            │
         │                            │  checkForUpdates()         │
         │                            ├───────────────────────────>│
         │                            │                            │
         │                            │  Return version info       │
         │                            │<───────────────────────────┤
         │                            │                            │
         │  Show Dialog               │                            │
         │<───────────────────────────┤                            │
         │                            │                            │
         │  User clicks "Download"    │                            │
         ├───────────────────────────>│                            │
         │                            │                            │
         │                            │  Download asset            │
         │                            ├───────────────────────────>│
         │                            │                            │
         │                            │  Stream download           │
         │                            │<═══════════════════════════╗
         │                            │                            ║
         │  Progress updates          │                            ║
         │<═══════════════════════════╗                            ║
         │                            ║                            ║
         │  Download complete         │                            ║
         │<───────────────────────────╝<═══════════════════════════╝
         │                            │                            │
         │  Show "Ready" Dialog       │                            │
         │<───────────────────────────┤                            │
         │                            │                            │
         │  User clicks "Restart"     │                            │
         ├───────────────────────────>│                            │
         │                            │                            │
         │  quitAndInstall()          │                            │
         │<───────────────────────────┤                            │
         │                            │                            │
         │  [App Quits]               │                            │
         │                            │                            │
         │  [Install Update]          │                            │
         │                            │                            │
         │  [App Restarts]            │                            │
         │                            │                            │
```

## File Structure Map

```
xceef/
│
├── src/
│   ├── main/
│   │   └── main.js                      ┐
│   │       • App initialization         │
│   │       • Window management          │
│   │       • AutoUpdate init            │── Main Process
│   │       • Menu creation              │
│   │       • IPC handling               ┘
│   │
│   ├── services/
│   │   └── AutoUpdateService.js         ┐
│   │       • electron-updater config    │
│   │       • Update event handlers      │── Update Logic
│   │       • Dialog management          │
│   │       • Logging                    ┘
│   │
│   ├── renderer/
│   │   ├── renderer.js                  ┐
│   │   └── update-notification.js       │── Renderer Process
│   │       • UI notifications           │
│   │       • Progress display           │
│   │       • Theme support              ┘
│   │
│   └── views/
│       └── index.pug                     ── HTML Template
│           • Main UI structure
│           • CSS/JS includes
│
├── static/
│   └── css/
│       └── update-notification.css      ── Notification Styles
│
├── .github/
│   └── workflows/
│       └── build-release.yml            ── CI/CD Pipeline
│
├── package.json                         ┐
│   • Version number                     │
│   • Publish config                     │── Configuration
│   • Dependencies                       │
│   • Build settings                     ┘
│
└── Documentation/
    ├── GITHUB_SETUP.md                  ── Setup Guide
    ├── AUTOUPDATE_README.md             ── Feature Docs
    ├── IMPLEMENTATION_SUMMARY.md        ── Implementation Details
    ├── SETUP_CHECKLIST.md               ── Quick Checklist
    └── ARCHITECTURE.md                  ── This File
```

## Data Flow

```
┌────────────────────────────────────────────────────────────────┐
│                       Update Detection                          │
└────────────────────────────────────────────────────────────────┘
                                │
                                ▼
              ┌─────────────────────────────────┐
              │  Current Version: package.json  │
              │  Example: 1.0.0                 │
              └─────────────────┬───────────────┘
                                │
                                ▼
              ┌─────────────────────────────────┐
              │  GitHub API Request             │
              │  GET /repos/user/xceef/releases │
              └─────────────────┬───────────────┘
                                │
                                ▼
              ┌─────────────────────────────────┐
              │  Latest Version: GitHub Release │
              │  Example: 1.0.1                 │
              └─────────────────┬───────────────┘
                                │
                                ▼
              ┌─────────────────────────────────┐
              │  Version Comparison             │
              │  1.0.1 > 1.0.0 ?                │
              └─────────────────┬───────────────┘
                                │
                    ┌───────────┴───────────┐
                    │                       │
                   Yes                     No
                    │                       │
                    ▼                       ▼
        ┌─────────────────────┐   ┌─────────────────┐
        │  Update Available   │   │  Up to Date     │
        └─────────────────────┘   └─────────────────┘
                    │
                    ▼
        ┌─────────────────────┐
        │  Fetch Release Info │
        │  • Version          │
        │  • Release Notes    │
        │  • Asset URLs       │
        └─────────────────────┘
```

## Security & Authentication Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    Build & Publish Process                       │
└─────────────────────────────────────────────────────────────────┘

Developer Machine / CI Server
      │
      ├──► Set GH_TOKEN environment variable
      │
      ├──► Run: npm run build -- --publish always
      │
      └──► electron-builder
                │
                ├──► Build app for platforms
                │
                └──► Publish to GitHub
                          │
                          ├──► Authenticate with GH_TOKEN
                          │
                          ├──► Create GitHub Release
                          │
                          └──► Upload artifacts
                                    │
                                    ▼
                          GitHub Releases (Public)
                                    │
                                    │
                                    │ HTTPS (Public Access)
                                    │
                                    ▼
                          User's Xceef App
                                    │
                                    ├──► Check for updates (no auth needed)
                                    │
                                    ├──► Download assets (no auth needed)
                                    │
                                    └──► Install update
```

## Platform-Specific Details

```
┌──────────────────────────────────────────────────────────────────┐
│                           macOS                                   │
├──────────────────────────────────────────────────────────────────┤
│  Build Output:   Xceef-1.0.0.dmg, Xceef-1.0.0-mac.zip          │
│  Install Method: Replace app in /Applications                    │
│  Update Process: DMG auto-mounted, app replaced on quit         │
│  Location:       /Applications/Xceef.app                         │
└──────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│                          Windows                                  │
├──────────────────────────────────────────────────────────────────┤
│  Build Output:   Xceef Setup 1.0.0.exe                          │
│  Install Method: NSIS installer                                  │
│  Update Process: Installer runs on quit, replaces files         │
│  Location:       C:\Program Files\Xceef\                         │
└──────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│                           Linux                                   │
├──────────────────────────────────────────────────────────────────┤
│  Build Output:   Xceef-1.0.0.AppImage, .deb, .rpm              │
│  Install Method: AppImage (no install), Package managers         │
│  Update Process: Replace AppImage file or package update        │
│  Location:       User-defined (AppImage), /usr/bin (packages)   │
└──────────────────────────────────────────────────────────────────┘
```

## Event Timeline

```
Time    Event                           Source              Action
────────────────────────────────────────────────────────────────────
T+0s    App launches                    User                Initialize app
T+1s    Windows created                 Main Process        Display UI
T+2s    Services initialized            Main Process        Load config
T+3s    Check for updates               AutoUpdateService   API request
T+3.5s  Update found                    GitHub API          Parse response
T+4s    Show dialog                     AutoUpdateService   User notification
T+5s    User clicks "Download"          User                Start download
T+5s    Download begins                 electron-updater    Stream data
T+6s    Progress: 10%                   electron-updater    Update UI
T+7s    Progress: 25%                   electron-updater    Update UI
...     ...                             ...                 ...
T+30s   Download complete               electron-updater    Verify integrity
T+31s   Show "Ready" dialog             AutoUpdateService   User notification
T+32s   User clicks "Restart"           User                Trigger install
T+32s   App quits                       Main Process        Cleanup
T+33s   Installer runs                  OS                  Replace files
T+35s   App restarts                    OS                  Launch new version
T+36s   New version running             Main Process        Verify update
```

## Error Handling

```
Error Type                 Handler                      User Impact
──────────────────────────────────────────────────────────────────────
Network error              Retry with backoff           "Check connection"
Invalid version            Skip update check            Log error
Download failed            Show error dialog            "Try again later"
Install failed             Show error, keep download    "Restart manually"
Corrupted download         Re-download                  "Downloading again"
Insufficient permissions   Show permission error        "Run as admin"
Disk space low             Show space error             "Free up space"
```

## Configuration Points

```
File: src/services/AutoUpdateService.js
├── autoDownload: false              (Ask before downloading)
├── autoInstallOnAppQuit: true       (Install when app closes)
└── logger: electron-log             (Debug logging)

File: src/main/main.js
├── Update check delay: 3000ms       (3 seconds after launch)
└── Menu integration: Help menu      (Manual check option)

File: package.json
├── version: "1.0.0"                 (Current version)
├── publish.provider: "github"       (Update source)
├── publish.owner: "username"        (GitHub owner)
└── publish.repo: "xceef"            (Repository name)
```

---

This architecture enables:
- ✅ Automatic update detection
- ✅ User-controlled update installation
- ✅ Background downloads
- ✅ Cross-platform support
- ✅ Secure GitHub-based distribution
- ✅ Graceful error handling
- ✅ Minimal user disruption
