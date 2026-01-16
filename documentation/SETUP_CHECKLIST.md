# Auto-Update Setup Checklist

Use this checklist to ensure your auto-update system is properly configured and ready to use.

## ✅ Setup Checklist

### 1. Dependencies
- [ ] Run `npm install` to ensure all dependencies are installed
- [ ] Verify `electron-updater` is in package.json dependencies
- [ ] Verify `electron-log` is in package.json dependencies

### 2. GitHub Configuration
- [ ] Create GitHub Personal Access Token
  - Go to: https://github.com/settings/tokens
  - Click "Generate new token (classic)"
  - Select scope: `public_repo` (or `repo` for private repos)
  - Copy the token
- [ ] Set GH_TOKEN environment variable
  ```bash
  # macOS/Linux (use either name)
  export GH_TOKEN="your_token_here"
  # OR
  export XCEEF_SECRET="your_token_here"
  
  echo 'export GH_TOKEN="your_token"' >> ~/.zshrc
  source ~/.zshrc
  ```
- [ ] Update `YOUR_GITHUB_USERNAME` in package.json publish section (already set to rrajendran)

### 3. Repository Setup
- [ ] Ensure repository exists on GitHub
- [ ] Verify repository name is `xceef` (or update in package.json)
- [ ] Push code to GitHub if not already done

### 4. Build Configuration
- [ ] Review package.json build settings
- [ ] Confirm app version is correct (e.g., "1.0.0")
- [ ] Verify icon paths exist for all platforms

### 5. Testing

#### Local Build Test
- [ ] Run `npm run build`
- [ ] Install the built application
- [ ] Launch app and verify it works
- [ ] Check Help → Check for Updates menu item exists

#### Update Flow Test
- [ ] Build version 1.0.0 and install
- [ ] Bump version to 1.0.1: `npm version patch`
- [ ] Build and publish: `npm run build -- --publish always`
- [ ] Launch 1.0.0 app
- [ ] Wait 3 seconds for update check
- [ ] Verify update dialog appears
- [ ] Test download and install flow

### 6. Documentation Review
- [ ] Read [GITHUB_SETUP.md](GITHUB_SETUP.md)
- [ ] Read [AUTOUPDATE_README.md](AUTOUPDATE_README.md)
- [ ] Bookmark troubleshooting section

### 7. Optional: GitHub Actions
- [ ] Review `.github/workflows/build-release.yml`
- [ ] Ensure GitHub Actions is enabled in your repository
- [ ] Test by pushing a version tag: `git tag v1.0.1 && git push origin v1.0.1`
- [ ] Verify builds complete successfully

### 8. Production Release
- [ ] Make release script executable: `chmod +x release-new.sh`
- [ ] Test release script in dry-run mode
- [ ] Create first production release
- [ ] Verify release appears on GitHub: https://github.com/YOUR_USERNAME/xceef/releases
- [ ] Download and test production builds

## 🔍 Verification Commands

```bash
# Check dependencies
npm list electron-updater electron-log

# Check environment variable
echo $GH_TOKEN
# OR
echo $XCEEF_SECRET

# Check package.json version
node -p "require('./package.json').version"

# Check GitHub repository
git remote -v

# Test build
npm run build

# Verify build output
ls -la dist/
```

## ⚠️ Common Issues

| Issue | Solution |
|-------|----------|
| `GH_TOKEN not set` | Export GH_TOKEN or XCEEF_SECRET in terminal |
| `Cannot find module 'electron-log'` | Run `npm install electron-log --save` |
| `YOUR_GITHUB_USERNAME not replaced` | Already set to rrajendran in package.json |
| `Build fails` | Check electron-builder logs in terminal |
| `No updates found` when testing | Verify new version > current version |

## 📝 Pre-Release Checklist

Before creating your first release:

- [ ] Test on all target platforms (macOS, Windows, Linux)
- [ ] Verify all features work in built app
- [ ] Test update flow end-to-end
- [ ] Prepare release notes
- [ ] Update version number
- [ ] Commit all changes
- [ ] Tag release
- [ ] Build and publish
- [ ] Verify GitHub Release is visible
- [ ] Download and test artifacts

## 🎯 Quick Start

If everything is already set up:

```bash
# 1. Update code and commit changes
git add .
git commit -m "feat: your changes"

# 2. Create new release (choose one):
./release-new.sh patch    # 1.0.0 → 1.0.1
./release-new.sh minor    # 1.0.0 → 1.1.0
./release-new.sh major    # 1.0.0 → 2.0.0

# 3. Done! Check GitHub Releases
```

## 📞 Need Help?

1. Check [GITHUB_SETUP.md](GITHUB_SETUP.md) troubleshooting section
2. Review application logs:
   - macOS: `~/Library/Logs/Xceef/main.log`
   - Windows: `%USERPROFILE%\AppData\Roaming\Xceef\logs\main.log`
   - Linux: `~/.config/Xceef/logs/main.log`
3. Review [electron-updater documentation](https://www.electron.build/auto-update)

---

**Save this file**: Print or bookmark for easy reference during setup!
