# Xceef Auto-Update Feature

## Overview

The Xceef application now includes a fully functional auto-update system that automatically checks for new versions, downloads updates, and installs them with minimal user interaction. Updates are distributed through GitHub Releases.

## Features

✅ **Automatic update checking** on app startup  
✅ **Manual update checking** via Help menu  
✅ **Background downloads** with progress tracking  
✅ **User-friendly notifications** with update details  
✅ **Secure updates** from GitHub Releases only  
✅ **Cross-platform support** (macOS, Windows, Linux)  
✅ **Release notes display** in update dialogs  
✅ **Flexible install options** (install now or later)

## What's Been Implemented

### 1. Auto-Update Service (`src/services/AutoUpdateService.js`)
- Complete auto-updater integration using `electron-updater`
- Event handling for all update lifecycle stages
- User-friendly dialog boxes for update notifications
- Error handling and retry logic
- Logging for debugging and analytics

### 2. Main Process Integration (`src/main/main.js`)
- Auto-update service initialization
- Automatic update checks on startup (3-second delay)
- "Check for Updates" menu item in Help menu
- About dialog showing current version

### 3. Update Notification UI
- **Renderer script**: `src/renderer/update-notification.js`
- **Styles**: `static/css/update-notification.css`
- In-app notification banner with:
  - Update status messages
  - Download progress bar
  - Theme support (light/dark/system)
  - Close button for dismissal

### 4. Build Configuration (`package.json`)
- GitHub publish configuration
- Version management
- Platform-specific build settings

### 5. GitHub Actions Workflow (`.github/workflows/build-release.yml`)
- Automated builds on tag push
- Multi-platform builds (macOS, Windows, Linux)
- Automatic publishing to GitHub Releases

### 6. Release Script (`release-new.sh`)
- Automated version bumping
- Git tagging and pushing
- Build and publish in one command

### 7. Documentation
- **[GITHUB_SETUP.md](GITHUB_SETUP.md)**: Complete setup guide
- GitHub token creation instructions
- Build and publish workflow
- Troubleshooting guide

## Quick Start

### Prerequisites

1. **Install missing dependency** (if not already installed):
   ```bash
   npm install electron-log --save
   ```

2. **Configure GitHub**:
   - Create a GitHub Personal Access Token (see [GITHUB_SETUP.md](GITHUB_SETUP.md))
   - Set environment variable:
     ```bash
     export GH_TOKEN="your_github_token_here"
     ```

3. **Update package.json**:
   Replace `YOUR_GITHUB_USERNAME` with your actual GitHub username in the `build.publish` section.

### Testing Updates

1. **Build current version** (1.0.0):
   ```bash
   npm run build
   ```

2. **Install and run** the built app

3. **Create a new version** (1.0.1):
   ```bash
   # Update version in package.json
   npm version patch
   
   # Build and publish
   npm run build -- --publish always
   ```

4. **Test auto-update**:
   - Launch the 1.0.0 app
   - Wait 3 seconds for auto-check
   - You should see "Update available" dialog
   - Click "Download Update" and test the flow

### Manual Update Check

Users can manually check for updates:
- **Menu**: Help → Check for Updates...

## How It Works

### Update Flow

```
1. App Starts
   ↓
2. Wait 3 seconds
   ↓
3. Check GitHub Releases
   ↓
4. New version found?
   ├─ Yes → Show dialog "Update Available"
   │         ├─ User clicks "Download Update"
   │         │  ↓
   │         │  Download in background (with progress)
   │         │  ↓
   │         │  Show "Update Ready" dialog
   │         │  ├─ User clicks "Restart Now"
   │         │  │  → Quit and install update
   │         │  └─ User clicks "Restart Later"
   │         │     → Install on next app launch
   │         │
   │         ├─ User clicks "Remind Me Later"
   │         │  → Check again on next launch
   │         │
   │         └─ User clicks "Skip This Version"
   │            → Don't show this version again
   │
   └─ No → Continue normally
```

### Update Detection

The auto-updater compares version numbers:
- **Current version**: From `package.json` (e.g., 1.0.0)
- **Latest version**: From GitHub Releases (e.g., 1.0.1)
- Uses semantic versioning (SemVer) comparison

### Download & Install

- **macOS**: Downloads `.dmg` file, replaces app on quit
- **Windows**: Downloads `.exe` installer, runs on quit
- **Linux**: Downloads `.AppImage`, replaces executable

## Configuration

### Update Check Timing

Change auto-check delay in `src/main/main.js`:

```javascript
// Default: 3 seconds after app launch
setTimeout(() => {
  if (autoUpdateService) {
    autoUpdateService.checkForUpdates();
  }
}, 3000); // Change this value
```

### Periodic Checks

Add periodic checks (e.g., every 24 hours):

```javascript
// In src/main/main.js, after creating autoUpdateService
setInterval(() => {
  if (autoUpdateService) {
    autoUpdateService.checkForUpdates();
  }
}, 24 * 60 * 60 * 1000); // 24 hours
```

### Auto-Download

Enable automatic downloading in `src/services/AutoUpdateService.js`:

```javascript
// In constructor
autoUpdater.autoDownload = true;  // Change from false to true
```

### Development Mode

Updates are disabled in development mode by default:

```javascript
// In AutoUpdateService.checkForUpdates()
if (process.env.NODE_ENV === 'development') {
  log.info('Skipping update check in development mode');
  return;
}
```

## Publishing Workflow

### Option 1: Using Release Script (Recommended)

```bash
# Patch release (1.0.0 → 1.0.1)
./release-new.sh patch

# Minor release (1.0.0 → 1.1.0)
./release-new.sh minor

# Major release (1.0.0 → 2.0.0)
./release-new.sh major

# Custom version
./release-new.sh custom 1.5.0
```

### Option 2: Manual Process

```bash
# 1. Update version
npm version patch

# 2. Build and publish
export GH_TOKEN="your_token"
npm run build -- --publish always

# 3. Push changes
git push origin main --tags
```

### Option 3: GitHub Actions

Push a version tag to trigger automated builds:

```bash
git tag v1.0.1
git push origin v1.0.1
```

GitHub Actions will automatically:
- Build for macOS, Windows, and Linux
- Create a GitHub Release
- Upload all build artifacts

## File Structure

```
xceef/
├── src/
│   ├── main/
│   │   └── main.js                    # Auto-update initialization
│   ├── services/
│   │   └── AutoUpdateService.js       # Core auto-update logic
│   └── renderer/
│       └── update-notification.js     # UI notification handler
├── static/
│   └── css/
│       └── update-notification.css    # Notification styles
├── .github/
│   └── workflows/
│       └── build-release.yml          # GitHub Actions workflow
├── package.json                       # Build and publish config
├── release-new.sh                     # Release automation script
├── GITHUB_SETUP.md                    # Setup documentation
└── AUTOUPDATE_README.md              # This file
```

## Dependencies

```json
{
  "dependencies": {
    "electron-updater": "^6.7.3",
    "electron-log": "^5.4.3"
  }
}
```

## Debugging

### View Logs

Logs are stored at:
- **macOS**: `~/Library/Logs/Xceef/main.log`
- **Windows**: `%USERPROFILE%\AppData\Roaming\Xceef\logs\main.log`
- **Linux**: `~/.config/Xceef/logs/main.log`

### Enable Debug Mode

In `src/services/AutoUpdateService.js`:

```javascript
log.transports.file.level = 'debug';  // Change from 'info'
```

### Test Update Server

For testing without publishing:

```javascript
// In src/services/AutoUpdateService.js
autoUpdater.setFeedURL({
  provider: 'generic',
  url: 'http://localhost:8080/updates'
});
```

## Security

### Update Verification

- Updates are only downloaded from GitHub Releases
- HTTPS encryption for all downloads
- Version signatures validated by electron-updater

### Token Security

- Never commit `GH_TOKEN` to git
- Store in environment variables or CI/CD secrets
- Use minimal required permissions (public_repo)

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| "No updates available" when update exists | Verify version number is higher, check GitHub releases |
| "Error checking for updates" | Check internet connection, verify GitHub credentials |
| Download fails | Check firewall, antivirus settings |
| Install fails | Run with admin privileges, check disk space |

See [GITHUB_SETUP.md](GITHUB_SETUP.md#troubleshooting) for detailed troubleshooting.

## Future Enhancements

Potential improvements:
- [ ] Beta channel support using pre-releases
- [ ] Delta updates for smaller download sizes
- [ ] Auto-rollback on failed updates
- [ ] Update scheduling (install at specific time)
- [ ] Bandwidth throttling for downloads
- [ ] Offline update packages
- [ ] Custom update server support

## Resources

- [electron-updater Documentation](https://www.electron.build/auto-update)
- [GitHub Releases API](https://docs.github.com/en/rest/releases/releases)
- [Semantic Versioning](https://semver.org/)
- [Code Signing Guide](https://www.electron.build/code-signing)

## Support

For issues or questions:
1. Check logs in the application log directory
2. Review [GITHUB_SETUP.md](GITHUB_SETUP.md)
3. Check GitHub Issues for known problems

## License

Same as Xceef application (MIT License)

---

**Last Updated**: January 2026  
**Version**: 1.0.0
