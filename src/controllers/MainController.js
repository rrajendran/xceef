const { ipcMain, dialog, BrowserWindow, shell } = require('electron');
const ConfigService = require('../services/ConfigService');
const ExifService = require('../services/ExifService');
const path = require('path');
const fs = require('fs').promises;

class MainController {
  constructor() {
    this.configService = new ConfigService();
    this.exifService = new ExifService();
    this.setupIpcHandlers();
  }

  async initialize() {
    // Set exiftool path from config
    const config = await this.configService.getConfig();
    this.exifService.setExiftoolPath(config.exiftoolPath || '/usr/local/bin/exiftool');
  }

  setupIpcHandlers() {
    // Configuration handlers
    ipcMain.handle('settings:get-show-hidden-files', async () => {
      return await this.configService.getShowHiddenFiles();
    });

    ipcMain.handle('settings:set-show-hidden-files', async (event, enabled) => {
      await this.configService.setShowHiddenFiles(enabled);
    });

    // File operations handlers
    ipcMain.handle('select-files', async () => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      const result = await dialog.showOpenDialog(focusedWindow, {
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'Images', extensions: await this.configService.getImageExtensions() },
          { name: 'Videos', extensions: await this.configService.getVideoExtensions() },
          { name: 'Audio', extensions: await this.configService.getAudioExtensions() },
          { name: 'All Files', extensions: ['*'] }
        ]
      });
      return result.filePaths;
    });

    ipcMain.handle('select-directory', async () => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      const result = await dialog.showOpenDialog(focusedWindow, {
        properties: ['openDirectory']
      });
      return result.filePaths[0];
    });

    ipcMain.handle('read-directory', async (event, dirPath) => {
      try {
        const items = await fs.readdir(dirPath, { withFileTypes: true });
        const imageExtensions = await this.configService.getImageExtensions();
        const videoExtensions = await this.configService.getVideoExtensions();
        const audioExtensions = await this.configService.getAudioExtensions();
        const supportedExtensions = [...imageExtensions, ...videoExtensions, ...audioExtensions];

        const files = items
          .filter(item => item.isFile() && supportedExtensions.includes(path.extname(item.name).toLowerCase().slice(1)))
          .map(item => path.join(dirPath, item.name));

        return files;
      } catch (error) {
        console.error('Error reading directory:', error);
        return [];
      }
    });

    // EXIF processing handlers
    ipcMain.handle('process-files', async (event, filePaths) => {
      const results = [];
      const categories = await this.configService.getCategories();

      for (const filePath of filePaths) {
        try {
          const fileData = await this.exifService.processFile(filePath);
          const { categorized, uncategorized } = this.exifService.categorizeMetadata(fileData.exifData, categories);

          results.push({
            ...fileData,
            categorized,
            uncategorized,
            fileType: this.exifService.getFileType(filePath)
          });
        } catch (error) {
          console.error(`Error processing file ${filePath}:`, error);
          results.push({
            filePath,
            error: error.message,
            fileType: this.exifService.getFileType(filePath)
          });
        }
      }

      return results;
    });

    ipcMain.handle('process-single-file', async (event, filePath) => {
      try {
        const fileData = await this.exifService.processFile(filePath);
        const categories = await this.configService.getCategories();
        const { categorized, uncategorized } = this.exifService.categorizeMetadata(fileData.exifData, categories);

        return {
          ...fileData,
          categorized,
          uncategorized,
          fileType: this.exifService.getFileType(filePath)
        };
      } catch (error) {
        console.error(`Error processing file ${filePath}:`, error);
        return {
          filePath,
          error: error.message,
          fileType: this.exifService.getFileType(filePath)
        };
      }
    });

    // Utility handlers
    ipcMain.handle('format-value', (event, value) => {
      return this.exifService.formatValue(value);
    });

    ipcMain.handle('get-file-type', (event, filePath) => {
      return this.exifService.getFileType(filePath);
    });

    // Legacy handlers for backward compatibility
    ipcMain.handle('set-current-path', (event, path) => {
      // This was used for currentPath tracking, but we can keep it for compatibility
    });

    ipcMain.handle('dialog:openDirectory', async () => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      const result = await dialog.showOpenDialog(focusedWindow, { properties: ['openDirectory'] });
      return result;
    });

    ipcMain.handle('fs:readdirSync', (event, dir) => {
      return require('fs').readdirSync(dir);
    });

    ipcMain.handle('fs:statSync', (event, fullPath) => {
      try {
        const stat = require('fs').statSync(fullPath);
        return {
          isDirectory: stat.isDirectory(),
          isFile: stat.isFile()
        };
      } catch (e) {
        return null;
      }
    });

    ipcMain.handle('exec:exiftool', async (event, filePath) => {
      try {
        const tags = await this.exifService.extractExifData(filePath);
        return JSON.stringify(tags);
      } catch (error) {
        console.error('exiftool read error:', error.message);
        throw new Error(error.message);
      }
    });

    ipcMain.handle('exec:exiftool-write', async (event, filePath, tags) => {
      try {
        let command = `"${this.exifService.exiftoolPath}" -overwrite_original`;
        tags.forEach(tag => {
          command += ` -${tag.key}="${tag.value}"`;
        });
        command += ` "${filePath}"`;
        await require('child_process').execSync(command);
        return '';
      } catch (error) {
        console.error('exiftool write error:', error.message);
        throw new Error(error.message);
      }
    });

    ipcMain.handle('dialog:showMessageBox', async (event, options) => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      return await dialog.showMessageBox(focusedWindow, options);
    });

    // Legacy settings handlers
    ipcMain.handle('settings:get-config', async () => {
      return await this.configService.getConfig();
    });

    ipcMain.handle('settings:set-config', async (event, key, value) => {
      await this.configService.setConfig(key, value);
      // Update exiftool path if changed
      if (key === 'exiftoolPath') {
        this.exifService.setExiftoolPath(value);
      }
    });

    ipcMain.handle('settings:get-exiftool-path', async () => {
      const config = await this.configService.getConfig();
      return config.exiftoolPath || '/usr/local/bin/exiftool';
    });

    ipcMain.handle('settings:set-exiftool-path', async (event, path) => {
      await this.configService.setConfig('exiftoolPath', path);
      this.exifService.setExiftoolPath(path);
    });

    ipcMain.handle('settings:check-exiftool-path', async (event, path) => {
      try {
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);
        await execAsync(`"${path}" -ver`);
        return true;
      } catch (error) {
        return false;
      }
    });

    ipcMain.handle('settings:auto-resolve-exiftool-path', async () => {
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);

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
          await this.configService.setConfig('exiftoolPath', path);
          this.exifService.setExiftoolPath(path);
          return path;
        } catch (error) {
          // Continue checking other paths
        }
      }

      return null;
    });

    ipcMain.handle('close-settings', () => {
      // Use global window variables set in main.js
      if (global.settingsWindow && !global.settingsWindow.isDestroyed()) {
        global.settingsWindow.close();
      }

      if (global.mainWindow && !global.mainWindow.isDestroyed()) {
        global.mainWindow.show();
        global.mainWindow.focus();
      }
    });

    ipcMain.handle('notify-theme-change', (event, theme) => {
      // Notify main window of theme change
      const mainWindow = BrowserWindow.getAllWindows().find(w => w !== BrowserWindow.getFocusedWindow());
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('set-theme', theme);
      }
    });

    ipcMain.handle('settings:get-image-extensions', async () => {
      return await this.configService.getImageExtensions();
    });

    ipcMain.handle('settings:set-image-extensions', async (event, extensions) => {
      await this.configService.setImageExtensions(extensions);
    });

    ipcMain.handle('settings:get-video-extensions', async () => {
      return await this.configService.getVideoExtensions();
    });

    ipcMain.handle('settings:set-video-extensions', async (event, extensions) => {
      await this.configService.setVideoExtensions(extensions);
    });

    ipcMain.handle('settings:get-audio-extensions', async () => {
      return await this.configService.getAudioExtensions();
    });

    ipcMain.handle('settings:set-audio-extensions', async (event, extensions) => {
      await this.configService.setAudioExtensions(extensions);
    });

    ipcMain.handle('settings:get-categories', async () => {
      return await this.configService.getCategories();
    });

    ipcMain.handle('settings:set-categories', async (event, categories) => {
      await this.configService.setCategories(categories);
    });

    ipcMain.handle('settings:get-category-order', async () => {
      return await this.configService.getCategoryOrder();
    });

    ipcMain.handle('settings:set-category-order', async (event, order) => {
      await this.configService.setCategoryOrder(order);
    });

    ipcMain.handle('settings:get-inspect-element', async () => {
      return await this.configService.getInspectElement();
    });

    ipcMain.handle('settings:set-inspect-element', async (event, enabled) => {
      await this.configService.setInspectElement(enabled);
    });

    ipcMain.handle('settings:get-show-dev-tools', async () => {
      return await this.configService.getShowDevTools();
    });

    ipcMain.handle('settings:set-show-dev-tools', async (event, enabled) => {
      await this.configService.setShowDevTools(enabled);
    });

    ipcMain.handle('update-dev-tools-menu', async (event, enabled) => {
      // This was for updating menu, but we can keep it for compatibility
    });

    // Export and file save handlers
    ipcMain.handle('dialog:showSaveDialog', async (event, options) => {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      return await dialog.showSaveDialog(focusedWindow, options);
    });

    ipcMain.handle('fs:writeFile', async (event, filePath, content) => {
      try {
        await fs.writeFile(filePath, content, 'utf8');
        return { success: true };
      } catch (error) {
        console.error('Error writing file:', error);
        throw error;
      }
    });

    // Context menu handlers
    ipcMain.handle('context:open-containing-folder', async (event, filePath) => {
      try {
        shell.showItemInFolder(filePath);
        return { success: true };
      } catch (error) {
        console.error('Error opening containing folder:', error);
        throw error;
      }
    });

    ipcMain.handle('context:refresh-tree', async (event) => {
      // Send event to renderer to refresh the tree
      const focusedWindow = BrowserWindow.getFocusedWindow();
      if (focusedWindow) {
        focusedWindow.webContents.send('refresh-tree');
      }
      return { success: true };
    });

    // Auto-update handlers
    ipcMain.handle('updates:check', async () => {
      if (global.autoUpdateService) {
        global.autoUpdateService.checkForUpdatesManually();
        return { success: true };
      }
      throw new Error('Auto-update service not available');
    });
  }
}

module.exports = MainController;