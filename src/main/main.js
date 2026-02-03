const { app, BrowserWindow, ipcMain, dialog, Menu, MenuItem, clipboard, Tray } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const { promisify } = require('util');
const pug = require('pug');
const MainController = require('../controllers/MainController');
const AutoUpdateService = require('../services/AutoUpdateService');

const execAsync = promisify(exec);

// Template rendering function
function renderTemplate(templateName, locals = {}) {
  const templatePath = path.join(__dirname, '../views', `${templateName}.pug`);
  try {
    const compiledFunction = pug.compileFile(templatePath);
    // Add project root to locals for absolute paths
    const projectRoot = path.join(__dirname, '../..');
    locals.projectRoot = `file://${projectRoot}`;
    return compiledFunction(locals);
  } catch (error) {
    console.error(`Error rendering template ${templateName}:`, error);
    // Fallback to static HTML files
    const fallbackPath = path.join(__dirname, '../../', `${templateName}.html`);
    if (fs.existsSync(fallbackPath)) {
      let html = fs.readFileSync(fallbackPath, 'utf8');

      // Also add base tag to fallback HTML
      const projectRoot = path.join(__dirname, '../..');
      const baseTag = `<base href="file://${projectRoot}/">`;
      html = html.replace('<head>', `<head>\n  ${baseTag}`);

      return html;
    }
    throw error;
  }
}

// Load template into window
function loadTemplate(window, templateName, locals = {}) {
  const html = renderTemplate(templateName, locals);
  const tempPath = path.join(app.getPath('temp'), `exif-viewer-${templateName}-${Date.now()}.html`);
  fs.writeFileSync(tempPath, html);
  window.loadFile(tempPath);
}

// Optimize Chromium for memory usage
app.commandLine.appendSwitch('--max-tiles-for-interest-area', '512');
app.commandLine.appendSwitch('--num-raster-threads', '2');
app.commandLine.appendSwitch('--disable-accelerated-video-decode');
app.commandLine.appendSwitch('--disable-background-timer-throttling');

let mainWindow;
let settingsWindow;
let splashWindow;
let tray = null;
let currentPath = null;
let isSettingsMode = false;
let mainController;
let autoUpdateService = null;

function createSplashWindow() {
  const iconPath = process.platform === 'darwin' ? 'icon-macosx.png' : 'icon.png';
  splashWindow = new BrowserWindow({
    width: 500,
    height: 400,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    icon: path.join(__dirname, '../../assets/icons', iconPath),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      preload: path.join(__dirname, '../preload/preload.js')
    }
  });

  loadTemplate(splashWindow, 'splash');
  return splashWindow;
}

function createWindow(isSettings = false) {
  const iconPath = process.platform === 'darwin' ? 'icon-macosx.png' : 'icon.png';
  const window = new BrowserWindow({
    width: isSettings ? 800 : 1000,
    height: isSettings ? 600 : 700,
    icon: path.join(__dirname, '../../assets/icons', iconPath),
    show: false, // Don't show until ready
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      preload: path.join(__dirname, '../preload/preload.js'),
      // Optimize memory usage to prevent tile memory limits
      webgl: false, // Disable WebGL to reduce GPU memory usage
      experimentalFeatures: false,
      enableBlinkFeatures: '', // Disable experimental Blink features
      disableBlinkFeatures: 'CSSBackdropFilter,CompositedSelectionUpdated' // Disable features that may cause memory issues
    }
  });

  if (isSettings) {
    loadTemplate(window, 'settings');
    settingsWindow = window;
    global.settingsWindow = window;
    isSettingsMode = true;
    window.setTitle('Xceef - Settings');
  } else {
    loadTemplate(window, 'index');
    mainWindow = window;
    global.mainWindow = window;
    isSettingsMode = false;
    window.setTitle('Xceef');
    
    // Show main window and close splash when ready
    window.once('ready-to-show', () => {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
      }
      window.maximize();
      window.show();
    });
  }

  // Handle window close
  window.on('close', (event) => {
    // On macOS, hide window instead of closing (unless explicitly quitting)
    if (!isSettings && process.platform === 'darwin' && !app.isQuitting) {
      event.preventDefault();
      window.hide();
      // Hide app from dock when window is hidden
      if (app.dock) {
        app.dock.hide();
      }
      return false;
    }
    // On other platforms or when quitting, allow normal close
  });

  window.on('closed', () => {
    if (isSettings) {
      settingsWindow = null;
    } else {
      mainWindow = null;
    }
  });

  // Add context menu for inspect element
  window.webContents.on('context-menu', async (event, params) => {
    const inspectElement = mainController ? await mainController.configService.getInspectElement() : false;

    if (inspectElement) {
      const contextMenu = Menu.buildFromTemplate([
        {
          label: 'Inspect Element',
          click: () => {
            window.webContents.inspectElement(params.x, params.y);
          }
        }
      ]);
      // Ensure the context menu appears above other app windows by
      // temporarily setting the window to always-on-top while the
      // native menu is displayed. Use 'screen-saver' level (highest)
      // to ensure it stacks above ALL other windows. Restore the
      // previous boolean state after popup completes.
      const prevAlwaysOnTop = (typeof window.isAlwaysOnTop === 'function') ? window.isAlwaysOnTop() : false;
      try {
        // Focus the window so it moves to the front before raising level
        if (typeof window.focus === 'function') window.focus();
        window.setAlwaysOnTop(true, 'screen-saver');
      } catch (e) {
        // ignore if not supported
      }
      contextMenu.popup({ window, x: params.x, y: params.y, callback: () => {
        try {
          window.setAlwaysOnTop(!!prevAlwaysOnTop);
        } catch (e) {
          // ignore
        }
      } });
    }
  });

  // Handle show event - show in dock when window is shown
  window.on('show', () => {
    if (!isSettings && process.platform === 'darwin') {
      if (app.dock) {
        app.dock.show();
      }
    }
  });

  return window;
}

function createTray() {
  if (tray) {
    return tray; // Already created
  }

  const { nativeImage } = require('electron');

  const rawIconPath = process.platform === 'darwin'
    ? path.join(__dirname, '../../assets/icons/icon-macosx.png')
    : path.join(__dirname, '../../assets/icons/icon.png');

  // Load and resize the icon to platform-recommended sizes for the menubar/tray
  let trayImage;
  try {
    trayImage = nativeImage.createFromPath(rawIconPath);
    if (!trayImage.isEmpty()) {
      if (process.platform === 'darwin') {
        // macOS menubar icons are typically ~18px (36px for retina). Use 18 and let system scale.
        trayImage = trayImage.resize({ width: 18, height: 18 });
        // Don't use template image to preserve colors
      } else if (process.platform === 'win32') {
        // Windows prefers 16/32 sizes; use 16 for small trays
        trayImage = trayImage.resize({ width: 16, height: 16 });
      } else {
        // Linux: keep a slightly larger icon to account for scaling
        trayImage = trayImage.resize({ width: 24, height: 24 });
      }
    }
  } catch (e) {
    trayImage = null;
  }

  tray = trayImage ? new Tray(trayImage) : new Tray(rawIconPath);
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show App',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          if (process.platform === 'darwin' && app.dock) {
            app.dock.show();
          }
        } else {
          createMainWindow();
        }
      }
    },
    {
      label: 'Open File',
      click: async () => {
        if (!mainWindow) {
          createMainWindow();
        }
        mainWindow.show();
        if (process.platform === 'darwin' && app.dock) {
          app.dock.show();
        }
        const result = await dialog.showOpenDialog(mainWindow, {
          properties: ['openFile']
        });
        if (!result.canceled) {
          mainWindow.webContents.send('open-file', result.filePaths[0]);
        }
      }
    },
    {
      label: 'Open Folder',
      click: async () => {
        if (!mainWindow) {
          createMainWindow();
        }
        mainWindow.show();
        if (process.platform === 'darwin' && app.dock) {
          app.dock.show();
        }
        const result = await dialog.showOpenDialog(mainWindow, {
          properties: ['openDirectory']
        });
        if (!result.canceled) {
          mainWindow.webContents.send('open-folder', result.filePaths[0]);
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        app.quit();
      }
    }
  ]);
  
  tray.setToolTip('Xceef');
  tray.setContextMenu(contextMenu);
  
  // Double-click to show window
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      if (process.platform === 'darwin' && app.dock) {
        app.dock.show();
      }
    } else {
      createMainWindow();
    }
  });
  
  return tray;
}

function createMainWindow() {
  return createWindow(false);
}

async function createSettingsWindow() {
  const config = await mainController.configService.getConfig();
  const currentTheme = config.theme || 'system';
  const showDevTools = config.showDevTools || false;

  const window = createWindow(true);
  createMenu(true, currentTheme, showDevTools);
  window.webContents.send('set-theme', currentTheme);
  return window;
}

function createMenu(isSettings = false, currentTheme = 'system', showDevTools = false) {

  const template = [];

  if (isSettings) {
    // Settings mode menu
    template.push({
      label: 'File',
      submenu: [
        {
          label: 'Open Main Application',
          click: () => {
            switchToMainApp();
          }
        },
        { type: 'separator' },
        {
          label: 'Exit',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.isQuitting = true;
            app.quit();
          }
        }
      ]
    });
  } else {
    // Main app menu
    template.push({
      label: 'File',
      submenu: [
        {
          label: 'Open File',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            // Ensure main window exists
            if (!mainWindow) {
              createMainWindow();
            }
            const result = await dialog.showOpenDialog(mainWindow, {
              properties: ['openFile']
            });
            if (!result.canceled) {
              mainWindow.webContents.send('open-file', result.filePaths[0]);
            }
          }
        },
        {
          label: 'Open Folder',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: async () => {
            // Ensure main window exists
            if (!mainWindow) {
              createMainWindow();
            }
            const result = await dialog.showOpenDialog(mainWindow, {
              properties: ['openDirectory']
            });
            if (!result.canceled) {
              mainWindow.webContents.send('open-folder', result.filePaths[0]);
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Save Changes',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('save-changes');
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Exit',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.isQuitting = true;
            app.quit();
          }
        }
      ]
    });
  }

  // Help menu with Check for Updates
  template.push({
    label: 'Help',
    submenu: [
      {
        label: 'Check for Updates...',
        click: () => {
          if (autoUpdateService) {
            autoUpdateService.checkForUpdatesManually();
          }
        }
      },
      { type: 'separator' },
      {
        label: 'About Xceef',
        click: () => {
          dialog.showMessageBox(mainWindow || settingsWindow, {
            type: 'info',
            title: 'About Xceef',
            message: 'Xceef',
            detail: `Version: ${app.getVersion()}\nMultimedia EXIF viewer and Editor\n\nDeveloped by Xceef Team`,
            buttons: ['OK']
          });
        }
      }
    ]
  });

  // Common menus for both modes
  template.push({
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { type: 'separator' },
      {
        label: 'Copy Metadata',
        accelerator: 'CmdOrCtrl+Shift+C',
        click: () => {
          if (mainWindow) {
            mainWindow.webContents.send('copy-metadata');
          }
        }
      },
      {
        label: 'Export Metadata',
        accelerator: 'CmdOrCtrl+E',
        click: () => {
          if (mainWindow) {
            mainWindow.webContents.send('export-metadata');
          }
        }
      },
      { type: 'separator' },
      { role: 'selectAll' }
    ]
  });

  if (!isSettings) {
    template.push({
      label: 'View',
      submenu: [
        {
          label: 'Themes',
          submenu: [
            {
              label: 'Light',
              type: 'radio',
              checked: currentTheme === 'light',
              click: () => {
                if (mainWindow) {
                  mainWindow.webContents.send('set-theme', 'light');
                }
              }
            },
            {
              label: 'Dark',
              type: 'radio',
              checked: currentTheme === 'dark',
              click: () => {
                if (mainWindow) {
                  mainWindow.webContents.send('set-theme', 'dark');
                }
              }
            },
            {
              label: 'System',
              type: 'radio',
              checked: currentTheme === 'system',
              click: () => {
                if (mainWindow) {
                  mainWindow.webContents.send('set-theme', 'system');
                }
              }
            }
          ]
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    });
  } else {
    // Settings mode - add View menu for developer tools
    const viewMenu = {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    };

    if (showDevTools) {
      viewMenu.submenu.splice(2, 0, { role: 'toggleDevTools' });
    }

    template.push(viewMenu);
  }

  // macOS specific menu adjustments
  if (process.platform === 'darwin') {
    template.unshift({
      label: app.getName(),
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        {
          label: 'Preferences...',
          accelerator: 'Cmd+,',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('open-settings-tab');
            }
          }
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    });

    // Window menu
    template.push({
      label: 'Window',
      submenu: [
        { role: 'close' },
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' }
      ]
    });
  } else {
    // For non-macOS platforms, add Settings menu
    if (!isSettings) {
      template.splice(2, 0, {
        label: 'Settings',
        submenu: [
          {
            label: 'Preferences',
            click: () => {
              if (mainWindow) {
                mainWindow.webContents.send('open-settings-tab');
              }
            }
          }
        ]
      });
    }
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

async function switchToMainApp() {
  const config = await mainController.configService.getConfig();
  const currentTheme = config.theme || 'system';

  if (mainWindow) {
    loadTemplate(mainWindow, 'index');
    isSettingsMode = false;
    createMenu(false, currentTheme);
    mainWindow.webContents.send('set-theme', currentTheme);
  }
}

async function switchToSettings() {
  // Instead of switching the entire window, send message to open settings tab
  if (mainWindow) {
    mainWindow.webContents.send('open-settings-tab');
  }
}

function createContextMenu() {
  const contextMenu = new Menu();
  
  contextMenu.append(new MenuItem({
    label: 'Cut',
    accelerator: 'CmdOrCtrl+X',
    role: 'cut'
  }));
  
  contextMenu.append(new MenuItem({
    label: 'Copy',
    accelerator: 'CmdOrCtrl+C',
    role: 'copy'
  }));
  
  contextMenu.append(new MenuItem({
    label: 'Paste',
    accelerator: 'CmdOrCtrl+V',
    role: 'paste'
  }));
  
  contextMenu.append(new MenuItem({
    type: 'separator'
  }));
  
  contextMenu.append(new MenuItem({
    label: 'Copy Path',
    accelerator: 'CmdOrCtrl+Shift+C',
    click: () => {
      if (currentPath) {
        clipboard.writeText(currentPath);
      }
    }
  }));
  
  contextMenu.append(new MenuItem({
    label: 'Select All',
    accelerator: 'CmdOrCtrl+A',
    role: 'selectAll'
  }));

  // Show context menu on right-click
  if (mainWindow) {
    mainWindow.webContents.on('context-menu', (event, params) => {
      // Temporarily raise mainWindow to always-on-top so the menu is
      // displayed above other in-app windows. Use 'screen-saver' level
      // (highest) to ensure it appears above ALL overlays and windows.
      const prevAlwaysOnTop = (typeof mainWindow.isAlwaysOnTop === 'function') ? mainWindow.isAlwaysOnTop() : false;
      try {
        // Bring mainWindow to front before raising its level
        if (typeof mainWindow.focus === 'function') mainWindow.focus();
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
      } catch (e) {
        // ignore
      }
      contextMenu.popup({
        window: mainWindow,
        x: params.x,
        y: params.y,
        callback: () => {
          try {
            mainWindow.setAlwaysOnTop(!!prevAlwaysOnTop);
          } catch (e) {
            // ignore
          }
        }
      });
    });
  }
}

app.on('ready', async () => {
  // Show splash screen immediately
  createSplashWindow();
  
  // Initialize the main controller
  mainController = new MainController();
  await mainController.initialize();

  // Load config including theme settings
  const config = await mainController.configService.getConfig();
  const currentTheme = config.theme || 'system';

  // Check exiftool availability on startup
  let exiftoolPath = config.exiftoolPath || '/usr/local/bin/exiftool';
  let isValid = false;

  // First check the stored path
  if (exiftoolPath) {
    try {
      await execAsync(`"${exiftoolPath}" -ver`);
      isValid = true;
    } catch (error) {
      // Path doesn't work, continue to auto-resolve
    }
  }

  if (!isValid) {
    // If stored path doesn't work, try to auto-resolve
    const platform = process.platform;
    const possiblePaths = [];

    if (platform === 'darwin') {
      possiblePaths.push(
        '/usr/local/bin/exiftool',
        '/usr/bin/exiftool',
        '/opt/homebrew/bin/exiftool',
        '/opt/local/bin/exiftool'
      );
    } else if (platform === 'win32') {
      possiblePaths.push(
        'C:\\exiftool\\exiftool.exe',
        'C:\\Program Files\\ExifTool\\exiftool.exe',
        'C:\\Program Files (x86)\\ExifTool\\exiftool.exe',
        'exiftool.exe'
      );
    } else if (platform === 'linux') {
      possiblePaths.push(
        '/usr/bin/exiftool',
        '/usr/local/bin/exiftool',
        '/bin/exiftool'
      );
    }

    for (const path of possiblePaths) {
      try {
        await execAsync(`"${path}" -ver`);
        await mainController.configService.setConfig('exiftoolPath', path);
        isValid = true;
        break;
      } catch (error) {
        // Continue checking other paths
      }
    }
  }

  // Create tray for menu bar
  createTray();

  if (!isValid) {
    // Show settings as main window
    const window = createWindow(true);
    createMenu(true, currentTheme); // Settings menu with theme
    // Apply theme to settings window
    window.webContents.send('set-theme', currentTheme);
  } else {
    // Show main app
    const window = createWindow(false);
    createMenu(false, currentTheme); // Main menu with theme
    // Apply theme to main window
    window.webContents.send('set-theme', currentTheme);
  }

  createContextMenu();

  // Initialize auto-update service after main window is created
  if (mainWindow) {
    autoUpdateService = new AutoUpdateService(mainWindow);
    global.autoUpdateService = autoUpdateService; // Make it globally accessible for IPC
    
    // Check for updates on startup if enabled (after a delay to ensure app is fully loaded)
    setTimeout(async () => {
      if (autoUpdateService) {
        const config = await mainController.configService.getConfig();
        const autoCheck = config.autoCheckUpdates !== false; // Default to true
        if (autoCheck) {
          autoUpdateService.checkForUpdates();
        }
      }
    }, 3000); // 3 second delay
  }
});

app.on('window-all-closed', () => {
  // Quit the app when all windows are closed, unless on macOS and not explicitly quitting
  if (process.platform !== 'darwin' || app.isQuitting) {
    app.quit();
  }
  // On macOS, if not explicitly quitting, keep app running in menu bar
});

app.on('before-quit', () => {
  // Mark that we're quitting
  app.isQuitting = true;
  
  // Destroy tray icon
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
    tray = null;
  }
});

app.on('activate', () => {
  // On macOS, re-create window and show in dock when dock icon is clicked
  if (mainWindow === null) {
    createMainWindow();
  } else {
    mainWindow.show();
    if (process.platform === 'darwin' && app.dock) {
      app.dock.show();
    }
  }
});

// IPC handlers are now managed by MainController
