# GitHub Configuration Guide for Xceef Auto-Update

This guide will walk you through setting up GitHub for automatic updates in the Xceef application.

## Table of Contents
- [Prerequisites](#prerequisites)
- [GitHub Repository Setup](#github-repository-setup)
- [Creating a GitHub Personal Access Token](#creating-a-github-personal-access-token)
- [Configuring package.json](#configuring-packagejson)
- [Building and Publishing Releases](#building-and-publishing-releases)
- [Testing Auto-Update](#testing-auto-update)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before you begin, ensure you have:
- A GitHub account
- The Xceef repository hosted on GitHub
- Node.js and npm installed
- Electron-builder installed (included in devDependencies)

---

## GitHub Repository Setup

### 1. Create or Access Your Repository

1. Go to [GitHub](https://github.com)
2. Navigate to your Xceef repository (or create a new one)
3. The repository URL should be: `https://github.com/YOUR_USERNAME/xceef`

### 2. Enable GitHub Releases

GitHub Releases are enabled by default for all repositories. You'll use this feature to publish your app updates.

---

## Creating a GitHub Personal Access Token

A GitHub Personal Access Token (PAT) is required for:
- **Publishing releases** from your build environment
- **Accessing private repositories** (if your repo is private)

### Step-by-Step Token Creation

1. **Go to GitHub Settings**
   - Click your profile picture (top-right corner)
   - Select **Settings**

2. **Navigate to Developer Settings**
   - Scroll down to **Developer settings** (left sidebar)
   - Click **Personal access tokens**
   - Select **Tokens (classic)**

3. **Generate New Token**
   - Click **Generate new token** → **Generate new token (classic)**
   - Give your token a descriptive name (e.g., "Xceef Auto-Update Token")

4. **Set Expiration**
   - Choose an expiration period (recommended: 90 days or 1 year)
   - You'll need to regenerate the token when it expires

5. **Select Scopes/Permissions**
   
   For **public repositories**, select:
   - ✅ `public_repo` - Access public repositories
   
   For **private repositories**, select:
   - ✅ `repo` (Full control of private repositories)
     - This automatically includes: `repo:status`, `repo_deployment`, `public_repo`, `repo:invite`, `security_events`

6. **Generate and Copy Token**
   - Click **Generate token** at the bottom
   - **⚠️ IMPORTANT**: Copy the token immediately and store it securely
   - You won't be able to see it again!

### Token Storage Options

#### Option 1: Environment Variable (Recommended)

**macOS/Linux:**
```bash
# Add to ~/.zshrc or ~/.bash_profile
export GH_TOKEN="your_github_token_here"

# Reload the shell configuration
source ~/.zshrc
```

**Windows (PowerShell):**
```powershell
# Set for current session
$env:GH_TOKEN="your_github_token_here"

# Set permanently (requires admin)
[System.Environment]::SetEnvironmentVariable('GH_TOKEN', 'your_github_token_here', 'User')
```

**Windows (Command Prompt):**
```cmd
# Set for current session
set GH_TOKEN=your_github_token_here

# Set permanently
setx GH_TOKEN "your_github_token_here"
```

#### Option 2: CI/CD Secrets (For Automated Builds)

**GitHub Actions:**
1. Go to your repository → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Name: `XCEEF_SECRET` (or `GH_TOKEN` for local builds)
4. Value: Your GitHub token
5. Click **Add secret**

**Note**: Your existing workflow uses `XCEEF_SECRET`. For local builds, you can use either `GH_TOKEN` or `XCEEF_SECRET`.

---

## Configuring package.json

### 1. Update Repository Information

Open `package.json` and ensure these fields are set correctly:

```json
{
  "name": "xceef",
  "version": "1.0.0",
  "description": "Multimedia EXIF viewer and Editor",
  "author": "YOUR_NAME <your.email@example.com>",
  "repository": {
    "type": "git",
    "url": "https://github.com/YOUR_USERNAME/xceef.git"
  }
}
```

### 2. Update Publish Configuration

The publish configuration is already added to `package.json`. Just replace `YOUR_GITHUB_USERNAME` with your actual GitHub username:

```json
{
  "build": {
    "appId": "com.xceef.clipboard",
    "productName": "Xceef",
    "publish": {
      "provider": "github",
      "owner": "YOUR_GITHUB_USERNAME",
      "repo": "xceef",
      "releaseType": "release"
    }
  }
}
```

**Configuration Options:**
- `provider`: Must be `"github"` for GitHub releases
- `owner`: Your GitHub username or organization name
- `repo`: Repository name (should be `"xceef"`)
- `releaseType`: 
  - `"release"` - Stable releases (default)
  - `"prerelease"` - Beta/pre-release versions
  - `"draft"` - Draft releases (not visible to users)

---

## Building and Publishing Releases

### Build Commands

```bash
# Install dependencies (if not already installed)
npm install

# Build for your current platform
npm run build

# Build for specific platforms
npm run build:mac     # macOS (.dmg)
npm run build:win     # Windows (.exe)
npm run build:linux   # Linux (.AppImage, .deb, .rpm)
```

### Publishing to GitHub

#### Method 1: Using electron-builder (Recommended)

```bash
# Set your GitHub token (use either name)
export GH_TOKEN="your_github_token_here"
# OR
export XCEEF_SECRET="your_github_token_here"

# Build and publish in one command
npm run build -- --publish always
```

**Build options:**
- `--publish always` - Always publish to GitHub
- `--publish never` - Build only, don't publish
- `--publish onTag` - Publish only when on a git tag

#### Method 2: Manual Publishing

1. **Build the application**
   ```bash
   npm run build
   ```

2. **Create a Git Tag**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

3. **Create GitHub Release**
   - Go to your repository on GitHub
   - Click **Releases** → **Create a new release**
   - Choose the tag you just created
   - Add release title (e.g., "Xceef v1.0.0")
   - Add release notes describing changes
   - Upload the built files from `dist/` directory:
     - macOS: `Xceef-1.0.0.dmg`
     - Windows: `Xceef Setup 1.0.0.exe`
     - Linux: `Xceef-1.0.0.AppImage`, `.deb`, `.rpm`
   - Click **Publish release**

### Release File Naming Convention

Electron-builder automatically names files based on your `package.json`:
- **Product name**: From `build.productName` (e.g., "Xceef")
- **Version**: From `version` field (e.g., "1.0.0")
- **Format**: Platform-specific

**Examples:**
- macOS: `Xceef-1.0.0.dmg`, `Xceef-1.0.0-mac.zip`
- Windows: `Xceef Setup 1.0.0.exe`
- Linux: `Xceef-1.0.0.AppImage`

---

## Versioning Best Practices

Follow [Semantic Versioning](https://semver.org/) (SemVer):

```
MAJOR.MINOR.PATCH (e.g., 1.0.0)
```

- **MAJOR**: Breaking changes (e.g., 1.0.0 → 2.0.0)
- **MINOR**: New features, backwards compatible (e.g., 1.0.0 → 1.1.0)
- **PATCH**: Bug fixes, backwards compatible (e.g., 1.0.0 → 1.0.1)

### Updating Version

```bash
# Update version in package.json
npm version patch  # 1.0.0 → 1.0.1
npm version minor  # 1.0.0 → 1.1.0
npm version major  # 1.0.0 → 2.0.0

# This automatically creates a git commit and tag
```

---

## Testing Auto-Update

### 1. Install Current Version

1. Build and install version 1.0.0 on your test machine
2. Run the application

### 2. Create and Publish New Version

1. Update version in `package.json`:
   ```json
   {
     "version": "1.0.1"
   }
   ```

2. Make some visible changes (to verify update worked)

3. Build and publish:
   ```bash
   export GH_TOKEN="your_token"
   npm run build -- --publish always
   ```

### 3. Test Update Process

1. Launch version 1.0.0 of your app
2. Wait 3 seconds (auto-check delay)
3. You should see a dialog: "Xceef v1.0.1 is now available!"
4. Click "Download Update"
5. Wait for download to complete
6. Click "Restart Now" to install

### 4. Manual Check

You can also manually check for updates:
- **Menu**: Help → Check for Updates...

---

## Troubleshooting

### Issue: "No updates available" when update exists

**Possible causes:**
1. **Version not incremented**: Ensure new version is higher than current
2. **Release not published**: Check if release is published (not draft)
3. **Wrong repository configured**: Verify `publish.owner` and `publish.repo` in package.json
4. **Network issues**: Check internet connection

**Solution:**
```bash
# Verify current version
cat package.json | grep version

# Check published releases
# Visit: https://github.com/YOUR_USERNAME/xceef/releases
```

### Issue: "Error checking for updates"

**Possible causes:**
1. **Private repo without token**: Private repos need GH_TOKEN at runtime
2. **Invalid repository**: Repository doesn't exist or is misspelled
3. **Network/firewall**: Connection blocked

**Solution for private repos:**
```javascript
// In src/services/AutoUpdateService.js constructor, add:
autoUpdater.setFeedURL({
  provider: 'github',
  owner: 'YOUR_USERNAME',
  repo: 'xceef',
  token: process.env.GH_TOKEN  // Required for private repos
});
```

### Issue: Download fails or hangs

**Possible causes:**
1. **Large file size**: May take time on slow connections
2. **Missing release assets**: Assets not uploaded properly
3. **Incorrect file names**: electron-updater expects specific naming

**Solution:**
- Ensure all platform files are uploaded to release
- Check file sizes are reasonable
- Verify naming matches electron-builder conventions

### Issue: "Update failed to install"

**Possible causes:**
1. **Insufficient permissions**: App can't write to installation directory
2. **Corrupted download**: Download interrupted or corrupted
3. **Antivirus blocking**: Security software blocking installer

**Solution:**
- Run app with proper permissions
- Check antivirus logs
- Try downloading and installing manually from GitHub releases

### Enable Debug Logging

Add this to your app to see detailed logs:

```javascript
// In src/services/AutoUpdateService.js
const log = require('electron-log');
log.transports.file.level = 'debug';  // Change from 'info' to 'debug'

// View logs at:
// macOS: ~/Library/Logs/Xceef/main.log
// Windows: %USERPROFILE%\AppData\Roaming\Xceef\logs\main.log
// Linux: ~/.config/Xceef/logs/main.log
```

---

## Security Best Practices

### 1. Token Security

- ✅ **DO**: Store token in environment variables or CI/CD secrets
- ✅ **DO**: Set token expiration and rotate regularly
- ✅ **DO**: Use minimal required permissions
- ❌ **DON'T**: Commit tokens to git
- ❌ **DON'T**: Share tokens publicly
- ❌ **DON'T**: Include tokens in code or config files

### 2. Add .gitignore

Ensure your `.gitignore` includes:

```gitignore
# Environment variables
.env
.env.local

# Build outputs
dist/
dist-views/
*.dmg
*.exe
*.AppImage
*.deb
*.rpm

# Logs
*.log
logs/
```

### 3. Code Signing (Optional but Recommended)

For production apps, consider code signing:

**macOS:**
```json
{
  "build": {
    "mac": {
      "identity": "Developer ID Application: Your Name (XXXXXXXXXX)"
    }
  }
}
```

**Windows:**
```json
{
  "build": {
    "win": {
      "certificateFile": "path/to/certificate.pfx",
      "certificatePassword": "password"
    }
  }
}
```

---

## Additional Resources

- [electron-updater Documentation](https://www.electron.build/auto-update)
- [GitHub Releases API](https://docs.github.com/en/rest/releases/releases)
- [Electron Builder Configuration](https://www.electron.build/configuration/configuration)
- [Semantic Versioning](https://semver.org/)

---

## Quick Reference

### Essential Commands

```bash
# Install dependencies
npm install

# Build current platform
npm run build

# Build and publish
export GH_TOKEN="your_token"
npm run build -- --publish always

# Update version
npm version patch
npm version minor
npm version major

# Create and push tag
git tag v1.0.0
git push origin v1.0.0
```

### Environment Variables

```bash
# GitHub token for publishing
export GH_TOKEN="ghp_xxxxxxxxxxxxxxxxxxxx"

# Or use .env file (add to .gitignore!)
echo "GH_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxx" > .env
```

### Package.json Essential Fields

```json
{
  "version": "1.0.0",
  "repository": {
    "type": "git",
    "url": "https://github.com/YOUR_USERNAME/xceef.git"
  },
  "build": {
    "publish": {
      "provider": "github",
      "owner": "YOUR_USERNAME",
      "repo": "xceef"
    }
  }
}
```

---

## Support

If you encounter issues:
1. Check the [Troubleshooting](#troubleshooting) section
2. Review logs in the application log directory
3. Check GitHub repository releases page
4. Verify internet connectivity and firewall settings

For additional help, refer to the [electron-updater documentation](https://www.electron.build/auto-update).
