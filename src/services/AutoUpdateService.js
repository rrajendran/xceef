const { autoUpdater } = require('electron-updater');
const { app, dialog } = require('electron');
const log = require('electron-log');

class AutoUpdateService {
  constructor(mainWindow) {
    this.mainWindow = mainWindow;
    this.updateAvailable = false;
    this.downloadComplete = false;
    
    // Configure logger
    log.transports.file.level = 'info';
    autoUpdater.logger = log;
    
    // Configure auto-updater
    autoUpdater.autoDownload = false; // Don't auto-download, ask user first
    autoUpdater.autoInstallOnAppQuit = true; // Install when app quits
    
    // Explicitly set feed URL for GitHub
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: 'rrajendran',
      repo: 'xceef'
    });
    
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Check for updates
    autoUpdater.on('checking-for-update', () => {
      log.info('Checking for updates...');
      this.sendStatusToWindow('Checking for updates...');
    });

    // Update available
    autoUpdater.on('update-available', (info) => {
      log.info('Update available:', info.version);
      this.updateAvailable = true;
      this.sendStatusToWindow(`Update available: v${info.version}`);
      this.showUpdateAvailableDialog(info);
    });

    // Update not available
    autoUpdater.on('update-not-available', (info) => {
      log.info('Update not available. Current version is up to date.');
      this.sendStatusToWindow('App is up to date');
    });

    // Download progress
    autoUpdater.on('download-progress', (progressObj) => {
      let logMessage = `Download speed: ${progressObj.bytesPerSecond}`;
      logMessage += ` - Downloaded ${progressObj.percent}%`;
      logMessage += ` (${progressObj.transferred}/${progressObj.total})`;
      log.info(logMessage);
      
      this.sendStatusToWindow({
        action: 'download-progress',
        percent: Math.floor(progressObj.percent),
        transferred: progressObj.transferred,
        total: progressObj.total
      });
    });

    // Update downloaded
    autoUpdater.on('update-downloaded', (info) => {
      log.info('Update downloaded:', info.version);
      this.downloadComplete = true;
      this.sendStatusToWindow('Update downloaded');
      this.showUpdateDownloadedDialog(info);
    });

    // Error handler
    autoUpdater.on('error', (err) => {
      log.error('Error in auto-updater:', err);
      this.sendStatusToWindow('Error checking for updates');
      this.showErrorDialog(err);
    });
  }

  /**
   * Show dialog when update is available
   */
  showUpdateAvailableDialog(info) {
    if (!this.mainWindow) return;

    const dialogOpts = {
      type: 'info',
      buttons: ['Download Update', 'Remind Me Later', 'Skip This Version'],
      title: 'Update Available',
      message: `Xceef v${info.version} is now available!`,
      detail: `You are currently using v${app.getVersion()}.\n\nRelease Notes:\n${info.releaseNotes || 'No release notes available'}\n\nWould you like to download it now?`
    };

    dialog.showMessageBox(this.mainWindow, dialogOpts).then((returnValue) => {
      if (returnValue.response === 0) {
        // Download Update
        log.info('User chose to download update');
        autoUpdater.downloadUpdate();
        this.showDownloadingDialog();
      } else if (returnValue.response === 2) {
        // Skip This Version
        log.info('User chose to skip this version');
        // Store skipped version in user preferences if needed
      } else {
        // Remind Me Later
        log.info('User chose to be reminded later');
      }
    });
  }

  /**
   * Show dialog during download
   */
  showDownloadingDialog() {
    if (!this.mainWindow) return;

    dialog.showMessageBox(this.mainWindow, {
      type: 'info',
      title: 'Downloading Update',
      message: 'Downloading update in the background...',
      detail: 'You can continue using the app. You will be notified when the download is complete.',
      buttons: ['OK']
    });
  }

  /**
   * Show dialog when download is complete
   */
  showUpdateDownloadedDialog(info) {
    if (!this.mainWindow) return;

    const dialogOpts = {
      type: 'info',
      buttons: ['Restart Now', 'Restart Later'],
      title: 'Update Ready',
      message: 'Update downloaded successfully!',
      detail: `Xceef v${info.version} has been downloaded and is ready to install.\n\nThe update will be installed the next time you restart the app.\n\nWould you like to restart now?`
    };

    dialog.showMessageBox(this.mainWindow, dialogOpts).then((returnValue) => {
      if (returnValue.response === 0) {
        // Restart Now
        log.info('User chose to restart and install update');
        setImmediate(() => autoUpdater.quitAndInstall());
      } else {
        // Restart Later
        log.info('User chose to restart later. Update will be installed on next launch.');
      }
    });
  }

  /**
   * Show error dialog
   */
  showErrorDialog(error) {
    if (!this.mainWindow) return;

    dialog.showMessageBox(this.mainWindow, {
      type: 'error',
      title: 'Update Error',
      message: 'Error checking for updates',
      detail: `An error occurred while checking for updates:\n\n${error.message}\n\nPlease try again later or check manually at https://github.com/rrajendran/xceef/releases`,
      buttons: ['OK']
    });
  }

  /**
   * Send status updates to renderer process
   */
  sendStatusToWindow(message) {
    if (this.mainWindow && this.mainWindow.webContents) {
      this.mainWindow.webContents.send('update-status', message);
    }
  }

  /**
   * Check for updates (called on app start or manually)
   */
  checkForUpdates() {
    if (process.env.NODE_ENV === 'development') {
      log.info('Skipping update check in development mode');
      return;
    }

    log.info('Initiating update check...');
    autoUpdater.checkForUpdates();
  }

  /**
   * Manually trigger update check (for menu item or button)
   */
  checkForUpdatesManually() {
    log.info('Manual update check requested');
    autoUpdater.checkForUpdates().then((result) => {
      if (!result || !result.updateInfo) {
        dialog.showMessageBox(this.mainWindow, {
          type: 'info',
          title: 'No Updates',
          message: 'You are already running the latest version of Xceef!',
          buttons: ['OK']
        });
      }
    }).catch((err) => {
      log.error('Error during manual update check:', err);
    });
  }

  /**
   * Download update (if available)
   */
  downloadUpdate() {
    if (this.updateAvailable && !this.downloadComplete) {
      autoUpdater.downloadUpdate();
    }
  }

  /**
   * Install update and restart
   */
  quitAndInstall() {
    if (this.downloadComplete) {
      autoUpdater.quitAndInstall();
    }
  }
}

module.exports = AutoUpdateService;
