# Xceef Auto-Update Quick Reference

## 🚀 One-Time Setup (5 minutes)

### 1. Create GitHub Token
```
GitHub → Settings → Developer Settings → Tokens → Generate new token
✓ Select: public_repo (or repo for private)
✓ Copy token
```

### 2. Set Environment Variable
```bash
# macOS/Linux (use either name)
export GH_TOKEN="ghp_xxxxxxxxxxxx"
# OR
export XCEEF_SECRET="ghp_xxxxxxxxxxxx"

echo 'export GH_TOKEN="ghp_xxxxxxxxxxxx"' >> ~/.zshrc

# Windows PowerShell
$env:GH_TOKEN="ghp_xxxxxxxxxxxx"
```

### 3. Update package.json
```json
"publish": {
  "owner": "YOUR_GITHUB_USERNAME"  // ← Change this
}
```

### 4. Install Dependencies
```bash
npm install
```

## 📦 Creating Releases

### Quick Method (Recommended)
```bash
# Patch release (1.0.0 → 1.0.1)
./release-new.sh patch

# Minor release (1.0.0 → 1.1.0)
./release-new.sh minor

# Major release (1.0.0 → 2.0.0)
./release-new.sh major
```

### Manual Method
```bash
# 1. Bump version
npm version patch

# 2. Build & publish
npm run build -- --publish always

# 3. Push to GitHub
git push origin main --tags
```

## 🔍 Testing Updates

### Test Locally
```bash
# 1. Build v1.0.0
npm run build
# Install the built app

# 2. Bump to v1.0.1
npm version patch

# 3. Publish
npm run build -- --publish always

# 4. Launch v1.0.0 app
# Wait 3 seconds → See update notification
```

## 📋 Common Commands

```bash
# Check current version
node -p "require('./package.json').version"

# Build without publishing
npm run build

# Build and publish
npm run build -- --publish always

# Build specific platform
npm run build:mac
npm run build:win
npm run build:linux

# Check GitHub releases
open https://github.com/YOUR_USERNAME/xceef/releases
```

## 🛠️ Troubleshooting

| Problem | Fix |
|---------|-----|
| No update found | Verify version is higher |
| Build fails | Check GH_TOKEN or XCEEF_SECRET is set |
| "Cannot find module" | Run `npm install` |
| Update error | Check internet connection |

## 📁 Important Files

```
src/main/main.js                  - Auto-update initialization
src/services/AutoUpdateService.js - Update logic
package.json                      - Version & config
GITHUB_SETUP.md                   - Full setup guide
AUTOUPDATE_README.md              - Feature docs
```

## 🔧 Configuration

### Change Update Timing
```javascript
// src/main/main.js - Line ~750
setTimeout(() => {
  autoUpdateService.checkForUpdates();
}, 3000); // ← Change delay in ms
```

### Enable Auto-Download
```javascript
// src/services/AutoUpdateService.js - Line ~16
autoUpdater.autoDownload = true; // ← Change from false
```

## 📍 Log Locations

```
macOS:    ~/Library/Logs/Xceef/main.log
Windows:  %USERPROFILE%\AppData\Roaming\Xceef\logs\main.log
Linux:    ~/.config/Xceef/logs/main.log
```

## ✅ Pre-Release Checklist

- [ ] GH_TOKEN set
- [ ] package.json updated (YOUR_GITHUB_USERNAME)
- [ ] Version bumped
- [ ] Code committed
- [ ] Tested locally
- [ ] Build successful
- [ ] GitHub release visible

## 🎯 User Experience

1. **Launch app** → Auto-check after 3 seconds
2. **Update found** → Dialog: "New version available"
3. **Click "Download"** → Progress bar
4. **Download done** → Dialog: "Ready to install"
5. **Click "Restart"** → App updates and restarts

## 📞 Help

- Setup issues: See [GITHUB_SETUP.md](GITHUB_SETUP.md)
- Feature details: See [AUTOUPDATE_README.md](AUTOUPDATE_README.md)
- Architecture: See [ARCHITECTURE.md](ARCHITECTURE.md)

---

**Print this page for quick reference!**
