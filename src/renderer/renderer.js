class ExifViewer {
  constructor() {
    this.currentFolder = '/'; // Start with root directory
    this.currentFile = null;
    this.currentFolderPath = null; // For folder-level operations
    this.metadata = null;
    this.newMetadata = {}; // Track newly added metadata
    this.imageExtensions = [];
    this.videoExtensions = [];
    this.audioExtensions = [];
    this.categories = {};
    this.categoryOrder = [];
    this.undoStack = []; // For undo functionality
    this.redoStack = []; // For redo functionality
    this.init();
  }

  async init() {
    await this.loadSettings();
    this.bindEvents();
    // Load theme from database instead of localStorage
    const config = await window.electronAPI.settingsGetConfig();
    window.applyTheme(config.theme || 'system');
    
    // Only init tree if tree element exists
    if (document.getElementById('tree')) {
      this.initTree();
    }
  }

  async loadSettings() {
    try {
      this.imageExtensions = await window.electronAPI.settingsGetImageExtensions();
      this.videoExtensions = await window.electronAPI.settingsGetVideoExtensions();
      this.audioExtensions = await window.electronAPI.settingsGetAudioExtensions();
      this.categories = await window.electronAPI.settingsGetCategories();
      this.categoryOrder = await window.electronAPI.settingsGetCategoryOrder();
      this.showHiddenFiles = await window.electronAPI.settingsGetShowHiddenFiles();
    } catch (e) {
      console.error('Error loading settings:', e);
      // Fallback to defaults
      this.imageExtensions = [
        "jpg", "jpeg", "jpe",
        "png",
        "gif",
        "webp",
        "bmp",
        "tiff", "tif",
        "ico",
        "heic", "heif",
        "avif",
        "jp2", "j2k", "jpf", "jpx",

        "raw",
        "cr2", "cr3",
        "nef",
        "arw",
        "orf",
        "rw2",
        "srw",
        "raf",
        "dng",

        "svg", "svgz",
        "eps",
        "ai",
        "pdf",

        "psd",
        "xcf",
        "tga",
        "pcx",
        "ppm", "pgm", "pbm",
        "hdr", "exr"
      ];
      this.videoExtensions = [
        "mp4", "m4v",
        "mov",
        "mkv",
        "avi",
        "webm",
        "wmv",
        "flv",
        "f4v",
        "3gp", "3g2",

        "mpg", "mpeg",
        "mpe",
        "mts", "m2ts", "ts",
        "vob",

        "prores",
        "mx",
        "xf",
        "r3d",
        "braw",

        "asf",
        "ogv",
        "rm", "rmvb",
        "divx",
        "dv",
        "amv",

        "dpx",
        "cin"
      ];
      this.audioExtensions = [
        "mp3",
        "wav",
        "aiff", "aif", "aifc",
        "aac",
        "m4a",
        "ogg",
        "oga",
        "opus",
        "flac",
        "alac",

        "wma",
        "ra",
        "amr",
        "gsm",
        "vox",

        "pcm",
        "dsd",
        "dff",
        "dsf",

        "mod",
        "xm",
        "s3m",
        "it",

        "mid", "midi",
        "kar"
      ];
      this.categories = {
        'File System Info': ['SourceFile', 'FileName', 'Directory', 'FileSize', 'FilePermissions', 'FileModifyDate', 'FileAccessDate', 'FileInodeChangeDate'],
        'File & Container Format': ['FileType', 'FileTypeExtension', 'MIMEType', 'MajorBrand', 'MinorVersion', 'CompatibleBrands'],
        'Media Timing & Duration': ['TimeScale', 'Duration', 'MediaDuration', 'TrackDuration', 'MediaTimeScale', 'PlaybackFrameRate'],
        'Creation & Modification Dates': ['CreateDate', 'ModifyDate', 'TrackCreateDate', 'TrackModifyDate', 'MediaCreateDate', 'MediaModifyDate'],
        'Video Properties': ['ImageWidth', 'ImageHeight', 'SourceImageWidth', 'SourceImageHeight', 'ImageSize', 'Megapixels', 'VideoFrameRate', 'AvgBitrate', 'CompressorID', 'Encoder', 'Rotation'],
        'Color & Color Science': ['ColorPrimaries', 'TransferCharacteristics', 'MatrixCoefficients', 'VideoFullRangeFlag', 'ColorProfiles', 'BitDepth'],
        'Audio Properties': ['AudioFormat', 'AudioChannels', 'AudioBitsPerSample', 'AudioSampleRate'],
        'Track & Timecode Info': ['TrackID', 'TrackLayer', 'TrackVolume', 'TimecodeTrack', 'HandlerDescription', 'HandlerVendorID'],
        'Embedded Media': ['CoverArt', 'PreviewImage', 'ThumbnailImage'],
        'Camera & Device Metadata': ['Make', 'Model', 'Encoder', 'OriginalFilePath', 'Category', 'HighlightMarkers'],
        'Image Processing / Beauty Settings': ['BeautyEnable', 'Smoother', 'Whitening', 'FaceSlimming', 'EyeEnlarge', 'NoseSlimming', 'MouthModify', 'TeethWhitening', 'LegLonger', 'HeadShrinking', 'Lipstick', 'Blush', 'DarkCircle', 'AcneSpotRemoval', 'Eyebrows'],
        'Misc / Warnings': ['Warning']
      };
      this.categoryOrder = [
        'File System Info',
        'File & Container Format',
        'Media Timing & Duration',
        'Creation & Modification Dates',
        'Video Properties',
        'Color & Color Science',
        'Audio Properties',
        'Track & Timecode Info',
        'Embedded Media',
        'Camera & Device Metadata',
        'Image Processing / Beauty Settings',
        'Misc / Warnings'
      ];
      this.showHiddenFiles = true; // Default to true
    }
  }

  bindEvents() {
    // Button event listeners - only if elements exist in DOM
    const refreshBtn = document.getElementById('refresh');
    const viewJsonBtn = document.getElementById('view-json');
    
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => this.refreshMetadata());
    }
    if (viewJsonBtn) {
      viewJsonBtn.addEventListener('click', () => this.toggleJsonView());
    }

    // Menu event listeners
    window.electronAPI.onOpenFile((event, filePath) => {
      // Use tab system instead of loading directly
      if (window.tabManager) {
        window.tabManager.openFile(filePath);
      } else {
        // Fallback to old behavior
        this.loadMetadata(filePath);
      }
    });

    window.electronAPI.onOpenFolder((event, folderPath) => {
      this.currentFolder = '/'; // Reset to root to show full path
      $('#tree').jstree('refresh');
      // Expand to the selected folder
      setTimeout(() => {
        this.expandTreeToFolder(folderPath);
      }, 100);
    });

    window.electronAPI.onSetTheme((event, theme) => {
      window.applyTheme(theme);
      // Save theme to database instead of localStorage
      window.electronAPI.settingsSetConfig('theme', theme);
    });

    // Listen for open settings tab event
    window.electronAPI.onOpenSettingsTab(() => {
      if (window.tabManager) {
        window.tabManager.openSettings();
      }
    });

    // Listen for save changes shortcut (Cmd/Ctrl+S)
    window.electronAPI.onSaveChanges(() => {
      this.saveMetadataChanges();
    });

    // Listen for copy metadata shortcut (Cmd/Ctrl+Shift+C)
    window.electronAPI.onCopyMetadata(() => {
      this.copyMetadataToClipboard();
    });

    // Listen for export metadata shortcut (Cmd/Ctrl+E)
    window.electronAPI.onExportMetadata(() => {
      this.exportMetadata();
    });

    // Listen for refresh tree event
    window.electronAPI.onRefreshTree(() => {
      // Reload settings in case they changed
      this.loadSettings().then(() => {
        $('#tree').jstree('refresh');
      });
    });

    // Sidebar resize functionality
    this.initSidebarResize();
  }

  initSidebarResize() {
    const sidebar = document.getElementById('sidebar');
    const resizeHandle = document.getElementById('sidebar-resize-handle');
    
    if (!sidebar || !resizeHandle) return;

    let isResizing = false;
    let startX = 0;
    let startWidth = 0;

    const startResize = (e) => {
      isResizing = true;
      startX = e.clientX;
      startWidth = sidebar.offsetWidth;
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
    };

    const resize = (e) => {
      if (!isResizing) return;
      
      const newWidth = startWidth + (e.clientX - startX);
      const minWidth = 200;
      const maxWidth = 500;
      
      if (newWidth >= minWidth && newWidth <= maxWidth) {
        sidebar.style.width = newWidth + 'px';
      }
    };

    const stopResize = () => {
      if (isResizing) {
        isResizing = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };

    resizeHandle.addEventListener('mousedown', startResize);
    document.addEventListener('mousemove', resize);
    document.addEventListener('mouseup', stopResize);
  }

  initTree() {
    $('#tree').jstree({
      'core': {
        'data': (node, cb) => this.loadNodeData(node, cb),
        'themes': {
          'name': 'default',
          'responsive': true
        }
      },
      'types': {
        'folder': {
          'icon': 'fa fa-folder'
        },
        'file': {
          'icon': 'fa fa-file'
        },
        'image': {
          'icon': 'fa fa-image'
        },
        'video': {
          'icon': 'fa fa-video'
        },
        'audio': {
          'icon': 'fa fa-music'
        }
      },
      'contextmenu': {
        'items': (node) => this.getContextMenuItems(node)
      },
      'plugins': ['types', 'contextmenu']
    }).on('select_node.jstree', (e, data) => {
      const node = data.node;
      if (node.type === 'image' || node.type === 'video' || node.type === 'audio') {
        // Load metadata in the single metadata tab
        this.loadMetadataInTab(node.original.path);
      } else if (node.type === 'folder') {
        // For folders, show folder info
        this.showFolderInfo(node.original.path);
      }
    }).on('contextmenu.jstree', (e) => {
      // Prevent default browser context menu
      e.preventDefault();
    });
  }

  getContextMenuItems(node) {
    const items = {};
    const nodePath = node.original.path;

    // Common items for both files and folders
    items.copyPath = {
      label: 'Copy Path',
      action: () => {
        navigator.clipboard.writeText(nodePath);
      }
    };

    items.openContainingFolder = {
      label: 'Open Containing Folder',
      action: () => {
        window.electronAPI.openContainingFolder(nodePath);
      }
    };

    items.refresh = {
      label: 'Refresh',
      action: () => {
        window.electronAPI.refreshTree();
      }
    };

    // File-specific items
    if (node.type === 'image' || node.type === 'video' || node.type === 'audio') {
      items.viewMetadata = {
        label: 'View Metadata',
        action: () => {
          this.loadMetadataInTab(nodePath);
        }
      };

      items.copyMetadata = {
        label: 'Copy Metadata',
        action: () => {
          this.copyMetadataToClipboard(nodePath);
        }
      };

      items.exportMetadata = {
        label: 'Export Metadata',
        action: () => {
          this.exportMetadata(nodePath);
        }
      };
    }

    return items;
  }

  async addBulkMetadata(folderPath) {
    const keyInput = document.getElementById('bulk-metadata-key');
    const valueInput = document.getElementById('bulk-metadata-value');
    const statusDiv = document.getElementById('bulk-metadata-status');
    const listDiv = document.getElementById('bulk-metadata-list');

    const key = keyInput.value.trim();
    const value = valueInput.value.trim();

    if (!key || !value) {
      if (statusDiv) {
        statusDiv.style.display = 'block';
        statusDiv.textContent = 'Please enter both key and value';
        statusDiv.style.color = 'red';
      }
      return;
    }

    try {
      if (statusDiv) {
        statusDiv.style.display = 'block';
        statusDiv.textContent = 'Finding media files...';
        statusDiv.style.color = 'blue';
      }

      // Find all media files in the folder recursively
      const mediaFiles = await this.findMediaFiles(folderPath);
      
      if (mediaFiles.length === 0) {
        if (statusDiv) {
          statusDiv.textContent = 'No media files found in this folder';
          statusDiv.style.color = 'orange';
        }
        return;
      }

      if (statusDiv) {
        statusDiv.textContent = `Adding metadata to ${mediaFiles.length} files...`;
      }

      // Add metadata to each file
      const results = [];
      for (const filePath of mediaFiles) {
        try {
          await window.electronAPI.execExiftoolWrite(filePath, { [key]: value });
          results.push({ file: filePath.split('/').pop(), success: true });
        } catch (error) {
          results.push({ file: filePath.split('/').pop(), success: false, error: error.message });
        }
      }

      // Update the UI
      const successCount = results.filter(r => r.success).length;
      const failCount = results.length - successCount;

      if (statusDiv) {
        statusDiv.textContent = `Completed: ${successCount} successful, ${failCount} failed`;
        statusDiv.style.color = failCount > 0 ? 'orange' : 'green';
      }

      // Add to the list
      if (listDiv) {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'bulk-metadata-item';
        itemDiv.innerHTML = `
          <strong>${key}:</strong> ${value} 
          <span style="color: ${failCount > 0 ? 'orange' : 'green'}">
            (${successCount}/${results.length} files)
          </span>
        `;
        listDiv.appendChild(itemDiv);
      }

      // Clear inputs
      keyInput.value = '';
      valueInput.value = '';

    } catch (error) {
      if (statusDiv) {
        statusDiv.textContent = 'Error: ' + error.message;
        statusDiv.style.color = 'red';
      }
    }
  }

  async findMediaFiles(folderPath) {
    const mediaFiles = [];
    
    async function scanDir(dirPath) {
      try {
        const items = await window.electronAPI.readdirSync(dirPath);
        for (const item of items) {
          // Skip hidden files if setting is disabled
          if (!this.showHiddenFiles && item.startsWith('.')) {
            continue;
          }
          
          const fullPath = window.electronAPI.pathJoin(dirPath, item);
          const stat = await window.electronAPI.statSync(fullPath);
          
          if (stat.isDirectory) {
            await scanDir.call(this, fullPath);
          } else {
            const ext = item.toLowerCase().split('.').pop();
            if (this.isImageFile(ext) || this.isVideoFile(ext) || this.isAudioFile(ext)) {
              mediaFiles.push(fullPath);
            }
          }
        }
      } catch (error) {
        console.error('Error scanning directory:', error);
      }
    }

    await scanDir.call(this, folderPath);
    return mediaFiles;
  }

  async loadNodeData(node, cb) {
    const path = node.id === '#' ? this.currentFolder : node.original.path;
    try {
      const items = await window.electronAPI.readdirSync(path);
      items.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
      const children = [];
      const maxItems = 200; // Limit to prevent memory issues
      let itemCount = 0;
      for (const item of items) {
        if (itemCount >= maxItems) break;
        
        // Skip hidden files if showHiddenFiles is disabled
        if (!this.showHiddenFiles && item.startsWith('.')) {
          continue;
        }
        
        const fullPath = window.electronAPI.pathJoin(path, item);
        try {
          const stat = await window.electronAPI.statSync(fullPath);
          if (stat) {
            if (stat.isDirectory) {
              children.push({
                id: fullPath,
                text: item,
                type: 'folder',
                path: fullPath,
                children: true
              });
            } else {
              const ext = item.toLowerCase().split('.').pop();
              let type = 'file';
              if (this.isImageFile(ext)) {
                type = 'image';
              } else if (this.isVideoFile(ext)) {
                type = 'video';
              } else if (this.isAudioFile(ext)) {
                type = 'audio';
              }
              children.push({
                id: fullPath,
                text: item,
                type: type,
                path: fullPath
              });
            }
            itemCount++;
          }
        } catch (e) {
          // Skip
        }
      }
      if (items.length > maxItems) {
        children.push({
          id: `${path}/...more`,
          text: `... and ${items.length - maxItems} more items`,
          type: 'file',
          path: null
        });
      }
      cb(children);
    } catch (e) {
      cb([]);
    }
  }

  async browseFolder() {
    const result = await window.electronAPI.openDirectory();
    if (!result.canceled) {
      this.currentFolder = result.filePaths[0];
      $('#tree').jstree('refresh');
    }
  }



  isImageFile(ext) {
    return this.imageExtensions.includes(ext);
  }

  isVideoFile(ext) {
    return this.videoExtensions.includes(ext);
  }

  isAudioFile(ext) {
    return this.audioExtensions.includes(ext);
  }

  async loadMetadataInTab(filePath) {
    this.currentFile = filePath;
    this.currentFolderPath = null;
    this.newMetadata = {};
    
    const fileName = filePath.split('/').pop() || filePath.split('\\').pop();
    const ext = filePath.split('/').pop().toLowerCase().split('.').pop();
    
    if (!this.isImageFile(ext) && !this.isVideoFile(ext) && !this.isAudioFile(ext)) {
      if (window.tabManager) {
        window.tabManager.updateMetadataContent(fileName, '<p>This file type is not supported for EXIF metadata viewing.</p>');
      }
      return;
    }
    
    try {
      // Show loading
      if (window.tabManager) {
        window.tabManager.updateMetadataContent(fileName, '<p>Loading metadata...</p>');
      }
      
      const stdout = await window.electronAPI.execExiftool(filePath);
      this.metadata = JSON.parse(stdout);
      
      // Render metadata to HTML
      const metadataHTML = this.renderMetadataToHTML();
      
      if (window.tabManager) {
        window.tabManager.updateMetadataContent(fileName, metadataHTML);
      }
      
      // Setup event handlers for tabs and save button
      setTimeout(() => this.setupMetadataEventHandlers(), 100);
      
      // Expand tree to show file path
      if (document.getElementById('tree')) {
        this.expandTreeToFile(filePath);
      }
      
      // Send current path to main for context menu
      window.electronAPI.setCurrentPath(filePath);
    } catch (e) {
      if (window.tabManager) {
        window.tabManager.updateMetadataContent(fileName, `<pre>Error: ${e.message}</pre>`);
      }
    }
  }

  setupMetadataEventHandlers() {
    // Refresh and View JSON buttons
    const refreshBtn = document.getElementById('refresh-metadata');
    const viewJsonBtn = document.getElementById('view-json-metadata');
    
    if (refreshBtn) {
      refreshBtn.onclick = () => {
        if (this.currentFile) {
          this.loadMetadataInTab(this.currentFile);
        }
      };
    }
    
    if (viewJsonBtn) {
      viewJsonBtn.onclick = () => {
        const metadataContent = document.getElementById('metadata-content');
        if (!metadataContent) return;
        
        if (metadataContent.dataset.view === 'json') {
          // Switch back to form view
          const metadataHTML = this.renderMetadataToHTML();
          metadataContent.innerHTML = metadataHTML;
          metadataContent.dataset.view = 'form';
          viewJsonBtn.textContent = 'View JSON';
          // Re-setup handlers after rendering
          setTimeout(() => this.setupMetadataEventHandlers(), 100);
        } else {
          // Switch to JSON view
          if (!this.metadata) return;
          metadataContent.innerHTML = `<pre>${JSON.stringify(this.metadata, null, 2)}</pre>`;
          metadataContent.dataset.view = 'json';
          viewJsonBtn.textContent = 'Back to Form';
        }
      };
    }
    
    // Category tab switching
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabContents = document.querySelectorAll('.tab-content');
    
    if (tabButtons.length > 0) {
      // Show first tab by default
      tabButtons[0].classList.add('active');
      tabContents[0].style.display = 'block';
    }
    
    tabButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const cat = e.target.dataset.cat;
        
        // Update active states
        tabButtons.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        
        // Show/hide content
        tabContents.forEach(content => {
          if (content.dataset.cat === cat) {
            content.style.display = 'block';
          } else {
            content.style.display = 'none';
          }
        });
      });
    });
    
    // Add metadata buttons
    document.querySelectorAll('.add-kv').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const cat = e.target.dataset.cat;
        const keyInput = document.querySelector(`.new-key-${cat}`);
        const valueInput = document.querySelector(`.new-value-${cat}`);
        
        if (keyInput && valueInput && keyInput.value && valueInput.value) {
          const tabContent = document.querySelector(`.tab-content[data-cat="${cat}"]`);
          const addForm = tabContent.querySelector('.add-form');
          
          const newItem = document.createElement('div');
          newItem.className = 'metadata-item';
          newItem.innerHTML = `
            <label for="${keyInput.value}">${keyInput.value}:</label>
            <input type="text" id="${keyInput.value}" value="${valueInput.value}" data-original="" data-new="true">
          `;
          
          addForm.insertAdjacentElement('afterend', newItem);
          
          keyInput.value = '';
          valueInput.value = '';
        }
      });
    });
    
    // Save button
    const saveBtn = document.getElementById('save-metadata-btn');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => this.saveMetadataChanges());
    }
  }
  
  async saveMetadataChanges() {
    if (!this.currentFile) return;
    
    const changes = {};
    const inputs = document.querySelectorAll('#metadata-content input[type="text"]');
    
    inputs.forEach(input => {
      const key = input.id;
      const newValue = input.value;
      const originalValue = input.dataset.original;
      const isNew = input.dataset.new === 'true';
      
      if (key && (isNew || newValue !== originalValue)) {
        changes[key] = newValue;
      }
    });
    
    if (Object.keys(changes).length === 0) {
      alert('No changes to save');
      return;
    }

    try {
      // Auto-backup: Create backup before saving
      await this.createBackup(this.currentFile);
      
      // Save to undo stack
      this.saveToUndoStack(this.currentFile, changes);
      
      await window.electronAPI.execExiftoolWrite(this.currentFile, changes);
      
      // Show success notification
      const notification = document.createElement('div');
      notification.className = 'notification';
      notification.textContent = 'Metadata saved successfully! Backup created.';
      notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--accent-color); color: white; padding: 10px 20px; border-radius: 4px; z-index: 10000;';
      document.body.appendChild(notification);
      setTimeout(() => notification.remove(), 3000);
      
      // Reload metadata
      this.loadMetadataInTab(this.currentFile);
    } catch (e) {
      alert('Error saving metadata: ' + e.message);
    }
  }

  async createBackup(filePath) {
    try {
      const backupPath = filePath + '.Xceef.backup';
      const originalMetadata = await window.electronAPI.execExiftool(filePath);
      await window.electronAPI.writeFile(backupPath, originalMetadata);
      console.log(`Backup created: ${backupPath}`);
    } catch (e) {
      console.error('Error creating backup:', e);
      // Continue even if backup fails
    }
  }

  saveToUndoStack(filePath, changes) {
    this.undoStack.push({
      filePath,
      changes,
      timestamp: Date.now()
    });
    // Clear redo stack when new change is made
    this.redoStack = [];
    // Limit undo stack to 50 items
    if (this.undoStack.length > 50) {
      this.undoStack.shift();
    }
  }

  async undo() {
    if (this.undoStack.length === 0) {
      alert('Nothing to undo');
      return;
    }

    const lastAction = this.undoStack.pop();
    this.redoStack.push(lastAction);

    try {
      // Reload the original metadata
      await this.loadMetadataInTab(lastAction.filePath);
      
      const notification = document.createElement('div');
      notification.className = 'notification';
      notification.textContent = 'Undo successful';
      notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--accent-color); color: white; padding: 10px 20px; border-radius: 4px; z-index: 10000;';
      document.body.appendChild(notification);
      setTimeout(() => notification.remove(), 2000);
    } catch (e) {
      alert('Error undoing: ' + e.message);
    }
  }

  async redo() {
    if (this.redoStack.length === 0) {
      alert('Nothing to redo');
      return;
    }

    const action = this.redoStack.pop();
    this.undoStack.push(action);

    try {
      await window.electronAPI.execExiftoolWrite(action.filePath, action.changes);
      await this.loadMetadataInTab(action.filePath);
      
      const notification = document.createElement('div');
      notification.className = 'notification';
      notification.textContent = 'Redo successful';
      notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--accent-color); color: white; padding: 10px 20px; border-radius: 4px; z-index: 10000;';
      document.body.appendChild(notification);
      setTimeout(() => notification.remove(), 2000);
    } catch (e) {
      alert('Error redoing: ' + e.message);
    }
  }

  async copyMetadataToClipboard(filePath = null) {
    let metadata = this.metadata;
    let fileToUse = this.currentFile;

    if (filePath) {
      // Load metadata for the specified file
      try {
        metadata = await window.electronAPI.processSingleFile(filePath);
        fileToUse = filePath;
      } catch (e) {
        alert('Error loading metadata for ' + filePath + ': ' + e.message);
        return;
      }
    }

    if (!metadata) {
      alert('No metadata to copy');
      return;
    }

    try {
      const metadataText = JSON.stringify(metadata, null, 2);
      await navigator.clipboard.writeText(metadataText);
      // Show a brief notification
      const notification = document.createElement('div');
      notification.className = 'notification';
      notification.textContent = 'Metadata copied to clipboard!';
      notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--accent-color); color: white; padding: 10px 20px; border-radius: 4px; z-index: 10000;';
      document.body.appendChild(notification);
      setTimeout(() => notification.remove(), 2000);
    } catch (e) {
      alert('Error copying metadata: ' + e.message);
    }
  }

  async exportMetadata(filePath = null) {
    let metadata = this.metadata;
    let fileToUse = this.currentFile;

    if (filePath) {
      // Load metadata for the specified file
      try {
        metadata = await window.electronAPI.processSingleFile(filePath);
        fileToUse = filePath;
      } catch (e) {
        alert('Error loading metadata for ' + filePath + ': ' + e.message);
        return;
      }
    }

    if (!metadata || !fileToUse) {
      alert('No metadata to export');
      return;
    }

    try {
      const result = await window.electronAPI.showSaveDialog({
        title: 'Export Metadata',
        defaultPath: fileToUse.replace(/\.[^/.]+$/, '') + '_metadata',
        filters: [
          { name: 'JSON', extensions: ['json'] },
          { name: 'CSV', extensions: ['csv'] },
          { name: 'Text', extensions: ['txt'] }
        ]
      });

      if (result.canceled || !result.filePath) {
        return;
      }

      const exportFilePath = result.filePath;
      const ext = exportFilePath.split('.').pop().toLowerCase();
      let content = '';

      if (ext === 'json') {
        content = JSON.stringify(metadata, null, 2);
      } else if (ext === 'csv') {
        content = 'Key,Value\n';
        Object.entries(metadata).forEach(([key, value]) => {
          const escapedValue = typeof value === 'string' ? value.replace(/"/g, '""') : value;
          content += `"${key}","${escapedValue}"\n`;
        });
      } else if (ext === 'txt') {
        Object.entries(metadata).forEach(([key, value]) => {
          content += `${key}: ${value}\n`;
        });
      }

      await window.electronAPI.writeFile(exportFilePath, content);
      
      // Show success notification
      const notification = document.createElement('div');
      notification.className = 'notification';
      notification.textContent = `Metadata exported to ${exportFilePath.split('/').pop()}`;
      notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--accent-color); color: white; padding: 10px 20px; border-radius: 4px; z-index: 10000;';
      document.body.appendChild(notification);
      setTimeout(() => notification.remove(), 3000);
    } catch (e) {
      alert('Error exporting metadata: ' + e.message);
    }
  }

  renderMetadataToHTML() {
    if (!this.metadata || this.metadata.length === 0) {
      return '<p>No metadata found.</p>';
    }

    const data = this.metadata[0] || this.metadata;
    const categoryOrder = this.categoryOrder;
    const categories = this.categories;

    // Group by categories
    const grouped = {};
    for (const [key, value] of Object.entries(data)) {
      if (key === 'ExifToolVersion' || key === 'SourceFile') continue;
      let cat = 'Misc / Warnings';
      for (const [c, tags] of Object.entries(categories)) {
        if (tags.includes(key)) {
          cat = c;
          break;
        }
      }
      if (!grouped[cat]) grouped[cat] = {};
      grouped[cat][key] = value;
    }

    let html = '<div class="metadata-tabs">';
    
    // Create category tabs
    html += '<div class="tabs">';
    for (const cat of categoryOrder) {
      if (grouped[cat]) {
        const tabId = cat.replace(/[^a-zA-Z0-9]/g, '-');
        html += `<button class="tab-button" data-cat="${tabId}">${cat}</button>`;
      }
    }
    html += '</div>';

    // Create category content
    for (const cat of categoryOrder) {
      if (grouped[cat]) {
        const tabId = cat.replace(/[^a-zA-Z0-9]/g, '-');
        html += `<div class="tab-content" data-cat="${tabId}" style="display: none;">`;
        
        // Add metadata form
        html += `
          <div class="add-form">
            <label>Metadata Name:</label>
            <input type="text" placeholder="Key" class="new-key-${tabId}">
            <label>Metadata Value:</label>
            <input type="text" placeholder="Value" class="new-value-${tabId}">
            <button class="add-kv" data-cat="${tabId}">Add</button>
          </div>
        `;
        
        const fields = Object.entries(grouped[cat]);
        for (const [key, value] of fields) {
          html += `
            <div class="metadata-item">
              <label for="${key}">${key}:</label>
              <input type="text" id="${key}" value="${value || ''}" data-original="${value || ''}">
            </div>
          `;
        }
        html += '</div>';
      }
    }
    
    html += '</div>';
    html += '<div class="button-group"><button id="save-metadata-btn" class="btn btn-primary">Save Changes</button></div>';
    
    return html;
  }

  async loadMetadataInView(filePath) {
    this.currentFile = filePath;
    this.currentFolderPath = null;
    this.newMetadata = {};
    
    const metadataDiv = document.getElementById('metadata');
    const fileTitle = document.getElementById('file-title');
    const fileActions = document.getElementById('file-actions');
    
    if (!metadataDiv) return;
    
    // Update header
    if (fileTitle) {
      const fileName = filePath.split('/').pop() || filePath.split('\\').pop();
      fileTitle.textContent = fileName;
    }
    if (fileActions) {
      fileActions.style.display = 'flex';
    }
    
    const ext = filePath.split('/').pop().toLowerCase().split('.').pop();
    if (!this.isImageFile(ext) && !this.isVideoFile(ext) && !this.isAudioFile(ext)) {
      metadataDiv.innerHTML = '<p>This file type is not supported for EXIF metadata viewing.</p>';
      return;
    }
    
    try {
      metadataDiv.innerHTML = '<p>Loading metadata...</p>';
      const stdout = await window.electronAPI.execExiftool(filePath);
      this.metadata = JSON.parse(stdout);
      this.renderMetadata();
      
      // Expand tree to show file path
      if (document.getElementById('tree')) {
        this.expandTreeToFile(filePath);
      }
      
      // Send current path to main for context menu
      window.electronAPI.setCurrentPath(filePath);
    } catch (e) {
      metadataDiv.innerHTML = `<pre>Error: ${e.message}</pre>`;
    }
  }

  showFolderInfo(folderPath) {
    const metadataDiv = document.getElementById('metadata');
    const fileTitle = document.getElementById('file-title');
    const fileActions = document.getElementById('file-actions');
    
    if (fileTitle) {
      fileTitle.textContent = 'Folder: ' + (folderPath.split('/').pop() || folderPath);
    }
    if (fileActions) {
      fileActions.style.display = 'none';
    }
    if (metadataDiv) {
      metadataDiv.innerHTML = `
        <div class="folder-metadata-form">
          <h3>Add Metadata to All Media Files in Folder</h3>
          <p>This will add the specified metadata to all image and video files in this folder and its subfolders.</p>
          <div class="metadata-input-group">
            <input type="text" id="bulk-metadata-key" placeholder="Metadata Key (e.g., Copyright, Artist)" class="metadata-input">
            <input type="text" id="bulk-metadata-value" placeholder="Metadata Value" class="metadata-input">
            <button id="add-bulk-metadata-btn" class="btn btn-primary">Add to All Files</button>
          </div>
          <div id="bulk-metadata-status" class="status-message" style="display: none;"></div>
          <div class="bulk-metadata-list" id="bulk-metadata-list">
            <!-- Added metadata will appear here -->
          </div>
        </div>
      `;

      // Add event listener for the add button
      const addBtn = document.getElementById('add-bulk-metadata-btn');
      if (addBtn) {
        addBtn.addEventListener('click', () => this.addBulkMetadata(folderPath));
      }
    }
  }

  async loadMetadata(filePath) {
    this.currentFile = filePath;
    this.currentFolderPath = null; // Clear folder context
    this.newMetadata = {}; // Reset new metadata
    const metadataDiv = document.getElementById('metadata');
    
    // If metadata div doesn't exist (new tab-based layout), skip
    if (!metadataDiv) {
      return;
    }
    
    const ext = filePath.split('/').pop().toLowerCase().split('.').pop();
    if (!this.isImageFile(ext) && !this.isVideoFile(ext) && !this.isAudioFile(ext)) {
      metadataDiv.innerHTML = '<p>This file type is not supported for EXIF metadata viewing.</p>';
      return;
    }
    try {
      const stdout = await window.electronAPI.execExiftool(filePath);
      this.metadata = JSON.parse(stdout);
      this.renderMetadata();
      // Expand tree to show file path
      if (document.getElementById('tree')) {
        this.expandTreeToFile(filePath);
      }
      // Send current path to main for context menu
      window.electronAPI.setCurrentPath(filePath);
    } catch (e) {
      metadataDiv.innerHTML = `<pre>Error: ${e.message}</pre>`;
    }
  }

  async expandTreeToFolder(folderPath) {
    const pathSegments = folderPath.split('/').filter(segment => segment.length > 0);
    
    let currentPath = '';
    const nodesToOpen = [];
    
    for (const segment of pathSegments) {
      currentPath += '/' + segment;
      nodesToOpen.push(currentPath);
    }
    
    // Open each level sequentially
    for (const nodePath of nodesToOpen) {
      await this.ensureNodeLoaded(nodePath);
      await this.openTreeNode(nodePath);
    }
    
    // Select the folder
    setTimeout(() => {
      const tree = $('#tree').jstree(true);
      if (tree) {
        const folderNode = tree.get_node(folderPath);
        if (folderNode) {
          tree.select_node(folderNode);
        }
      }
    }, 500);
  }

  async loadFolderMetadata(folderPath) {
    this.currentFile = null;
    this.currentFolderPath = folderPath;
    this.newMetadata = {}; // Reset new metadata
    const metadataDiv = document.getElementById('metadata');
    
    // If metadata div doesn't exist (new tab-based layout), skip
    if (!metadataDiv) {
      return;
    }
    
    metadataDiv.innerHTML = `
      <h3>Folder: ${folderPath}</h3>
      <div class="add-form">
        <label for="folder-key">Metadata Name:</label>
        <input type="text" placeholder="Key" id="folder-key">
        <label for="folder-value">Metadata Value:</label>
        <input type="text" placeholder="Value" id="folder-value">
        <button id="add-folder-kv">Add Metadata</button>
      </div>
      <div id="new-metadata-section" style="display: none;">
        <h4>New Metadata (will be applied to all video files in this folder):</h4>
        <div id="new-metadata-list"></div>
        <button id="save-folder-changes">Save Changes to All Video Files</button>
      </div>
      <p>Note: Adding metadata at folder level will update all video files in this folder and its subfolders.</p>
    `;
    metadataDiv.dataset.view = 'folder';

    // Send current path to main for context menu
    window.electronAPI.setCurrentPath(folderPath);

    // Add event listener for folder metadata
    document.getElementById('add-folder-kv').addEventListener('click', () => {
      const key = document.getElementById('folder-key').value.trim();
      const value = document.getElementById('folder-value').value.trim();
      if (key && value) {
        this.newMetadata[key] = value;
        this.renderFolderMetadata();
        document.getElementById('folder-key').value = '';
        document.getElementById('folder-value').value = '';
      }
    });

    // Add event listener for saving folder changes
    document.getElementById('save-folder-changes').addEventListener('click', () => this.saveFolderChanges());
  }

  async saveFolderChanges() {
    if (!this.currentFolderPath || Object.keys(this.newMetadata).length === 0) return;

    const tags = Object.entries(this.newMetadata).map(([key, value]) => ({ key, value }));

    // Show confirmation dialog
    const confirmResult = await window.electronAPI.showMessageBox({
      type: 'question',
      buttons: ['Cancel', 'Save to All Files'],
      defaultId: 1,
      title: 'Confirm Bulk Save',
      message: `Apply ${tags.length} metadata tags to ALL video files in this folder and subfolders?`,
      detail: `Folder: ${this.currentFolderPath}\n\nTags to apply:\n${tags.map(tag => `${tag.key}: ${tag.value}`).join('\n')}\n\nThis operation cannot be undone.`
    });

    if (confirmResult.response !== 1) return; // User cancelled

    // Find all video files in the folder
    this.showProgress('Scanning for video files...', 0);
    const videoFiles = await this.findVideoFiles(this.currentFolderPath);
    
    if (videoFiles.length === 0) {
      this.hideProgress();
      alert('No video files found in this folder.');
      return;
    }

    // Confirm with file count
    const fileCountResult = await window.electronAPI.showMessageBox({
      type: 'question',
      buttons: ['Cancel', 'Proceed'],
      defaultId: 1,
      title: 'Confirm File Count',
      message: `Found ${videoFiles.length} video files. Proceed with update?`,
      detail: videoFiles.slice(0, 10).join('\n') + (videoFiles.length > 10 ? '\n...' : '')
    });

    if (fileCountResult.response !== 1) {
      this.hideProgress();
      return;
    }

    // Update all files with progress
    let completed = 0;
    const total = videoFiles.length;
    
    for (const filePath of videoFiles) {
      try {
        await window.electronAPI.execExiftoolWrite(filePath, tags);
        completed++;
        const progress = Math.round((completed / total) * 100);
        this.showProgress(`Updating files... (${completed}/${total})`, progress);
      } catch (e) {
        console.error(`Failed to update ${filePath}:`, e);
      }
    }

    this.showProgress(`Completed! Updated ${completed} files.`, 100);
    this.newMetadata = {}; // Clear new metadata
    setTimeout(() => {
      this.hideProgress();
      this.loadFolderMetadata(this.currentFolderPath); // Refresh folder view
    }, 2000);
  }

  async findVideoFiles(folderPath) {
    const videoFiles = [];
    
    async function scanDirectory(dirPath) {
      try {
        const items = await window.electronAPI.readdirSync(dirPath);
        for (const item of items) {
          const fullPath = window.electronAPI.pathJoin(dirPath, item);
          try {
            const stat = await window.electronAPI.statSync(fullPath);
            if (stat.isDirectory) {
              await scanDirectory(fullPath); // Recurse into subdirectories
            } else {
              const ext = item.toLowerCase().split('.').pop();
              if (this.isVideoFile(ext)) {
                videoFiles.push(fullPath);
              }
            }
          } catch (e) {
            // Skip inaccessible files
          }
        }
      } catch (e) {
        // Skip inaccessible directories
      }
    }
    
    await scanDirectory.call(this, folderPath);
    return videoFiles;
  }

  showProgress(message, percentage) {
    let progressDiv = document.getElementById('progress-container');
    if (!progressDiv) {
      progressDiv = document.createElement('div');
      progressDiv.id = 'progress-container';
      progressDiv.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: var(--vscode-panel-background);
        border: 1px solid var(--vscode-input-border);
        padding: 20px;
        border-radius: 4px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        z-index: 10000;
        min-width: 300px;
      `;
      document.body.appendChild(progressDiv);
    }

    progressDiv.innerHTML = `
      <div style="margin-bottom: 10px; font-weight: bold;">${message}</div>
      <div style="width: 100%; height: 20px; background: var(--vscode-input-background); border-radius: 10px; overflow: hidden;">
        <div style="width: ${percentage}%; height: 100%; background: var(--vscode-button-background); transition: width 0.3s ease;"></div>
      </div>
      <div style="margin-top: 10px; text-align: center;">${percentage}%</div>
    `;
  }

  hideProgress() {
    const progressDiv = document.getElementById('progress-container');
    if (progressDiv) {
      progressDiv.remove();
    }
  }

  renderFolderMetadata() {
    const newMetadataSection = document.getElementById('new-metadata-section');
    const newMetadataList = document.getElementById('new-metadata-list');
    
    if (Object.keys(this.newMetadata).length > 0) {
      newMetadataSection.style.display = 'block';
      let html = '';
      for (const [key, value] of Object.entries(this.newMetadata)) {
        html += `
          <div class="metadata-item">
            <label>${key}:</label>
            <input type="text" value="${value}" readonly>
            <button class="remove-metadata" data-key="${key}">Remove</button>
          </div>
        `;
      }
      newMetadataList.innerHTML = html;

      // Add remove event listeners
      document.querySelectorAll('.remove-metadata').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const key = e.target.dataset.key;
          delete this.newMetadata[key];
          this.renderFolderMetadata();
        });
      });
    } else {
      newMetadataSection.style.display = 'none';
    }
  }

  async expandTreeToFile(filePath) {
    const dirPath = window.electronAPI.pathDirname(filePath);
    const pathSegments = dirPath.split('/').filter(segment => segment.length > 0);
    
    let currentPath = '';
    const nodesToOpen = [];
    
    for (const segment of pathSegments) {
      currentPath += '/' + segment;
      nodesToOpen.push(currentPath);
    }
    
    // Open each level sequentially
    for (const nodePath of nodesToOpen) {
      await this.ensureNodeLoaded(nodePath);
      await this.openTreeNode(nodePath);
    }
    
    // Select the file
    setTimeout(() => {
      const tree = $('#tree').jstree(true);
      if (tree) {
        const fileNode = tree.get_node(filePath);
        if (fileNode) {
          tree.select_node(fileNode);
        }
      }
    }, 500);
  }

  async ensureNodeLoaded(nodePath) {
    return new Promise((resolve) => {
      const tree = $('#tree').jstree(true);
      if (!tree) {
        resolve();
        return;
      }
      
      const node = tree.get_node(nodePath);
      if (node) {
        resolve();
        return;
      }
      
      // If node doesn't exist, we need to load its parent first
      const parentPath = window.electronAPI.pathDirname(nodePath);
      if (parentPath !== nodePath) { // Avoid infinite recursion
        this.ensureNodeLoaded(parentPath).then(() => {
          // Now load this node
          tree.open_node(parentPath, () => {
            resolve();
          });
        });
      } else {
        resolve();
      }
    });
  }

  async openTreeNode(nodePath) {
    return new Promise((resolve) => {
      const tree = $('#tree').jstree(true);
      if (!tree) {
        resolve();
        return;
      }
      
      const node = tree.get_node(nodePath);
      if (!node) {
        resolve();
        return;
      }
      
      if (node.state && node.state.opened) {
        resolve();
        return;
      }
      
      tree.open_node(nodePath, () => {
        resolve();
      });
    });
  }

  renderMetadata() {
    const metadataDiv = document.getElementById('metadata');
    if (!this.metadata) return;

    const categoryOrder = this.categoryOrder;
    const categories = this.categories;

    const grouped = {};
    for (const [key, value] of Object.entries(this.metadata)) {
      if (key === 'ExifToolVersion') continue;
      let cat = 'Misc / Warnings';
      for (const [c, tags] of Object.entries(categories)) {
        if (tags.includes(key)) {
          cat = c;
          break;
        }
      }
      if (!grouped[cat]) grouped[cat] = {};
      grouped[cat][key] = value;
    }

    let html = '<div class="tabs">';
    for (const cat of categoryOrder) {
      if (grouped[cat]) {
        html += `<button class="tab-button" data-cat="${cat}">${cat}</button>`;
      }
    }
    html += '</div>';

    for (const cat of categoryOrder) {
      if (grouped[cat]) {
        html += `<div class="tab-content" data-cat="${cat}">`;
        html += '<div class="add-form"><label for="new-key">Metadata Name:</label><input type="text" placeholder="Key" class="new-key"><label for="new-value">Metadata Value:</label><input type="text" placeholder="Value" class="new-value"><button class="add-kv">Add</button></div>';
        const fields = Object.entries(grouped[cat]);
        const maxFields = 250; // Limit to prevent memory issues
        const displayFields = fields.slice(0, maxFields);
        for (const [key, value] of displayFields) {
          html += `
            <div class="metadata-item">
              <label for="${key}">${key}:</label>
              <input type="text" id="${key}" value="${value || ''}">
            </div>
          `;
        }
        if (fields.length > maxFields) {
          html += `<p>... and ${fields.length - maxFields} more fields</p>`;
        }
        html += '<button class="save-changes">Save Changes</button>';
        html += '</div>';
      }
    }

    // Add new metadata section
    if (Object.keys(this.newMetadata).length > 0) {
      html += '<div class="new-metadata-section">';
      html += '<h4>New Metadata:</h4>';
      for (const [key, value] of Object.entries(this.newMetadata)) {
        html += `
          <div class="metadata-item">
            <label>${key}:</label>
            <input type="text" value="${value}" readonly>
            <button class="remove-metadata" data-key="${key}">Remove</button>
          </div>
        `;
      }
      html += '</div>';
    }

    metadataDiv.innerHTML = html;

    metadataDiv.dataset.view = 'form';

    // Add tab switching
    document.querySelectorAll('.tab-button').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-content').forEach(div => div.style.display = 'none');
        document.querySelector(`.tab-content[data-cat="${btn.dataset.cat}"]`).style.display = 'block';
        document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Save changes
    document.querySelectorAll('.save-changes').forEach(btn => {
      btn.addEventListener('click', () => this.saveChanges());
    });

    // Add key-value
    document.querySelectorAll('.add-kv').forEach(btn => {
      btn.addEventListener('click', () => {
        const tabContent = btn.closest('.tab-content');
        const keyInput = tabContent.querySelector('.new-key');
        const valueInput = tabContent.querySelector('.new-value');
        const key = keyInput.value.trim();
        const value = valueInput.value.trim();
        if (key && value) {
          this.newMetadata[key] = value;
          this.renderMetadata(); // Re-render to show new field
          keyInput.value = '';
          valueInput.value = '';
        }
      });
    });

    // Add remove event listeners for new metadata
    document.querySelectorAll('.remove-metadata').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const key = e.target.dataset.key;
        delete this.newMetadata[key];
        this.renderMetadata();
      });
    });

    // Show first tab
    const firstBtn = document.querySelector('.tab-button');
    if (firstBtn) firstBtn.click();
  }

  async saveChanges() {
    if (!this.currentFile || (!this.metadata && Object.keys(this.newMetadata).length === 0)) return;

    // Prepare tags from existing metadata changes and new metadata
    const tags = [];

    // Add changes to existing metadata
    if (this.metadata) {
      const inputs = document.querySelectorAll('#metadata input:not([readonly])');
      inputs.forEach(input => {
        const key = input.id;
        const value = input.value;
        if (key && value !== (this.metadata[key] || '')) {
          tags.push({ key, value });
        }
      });
    }

    // Add new metadata
    for (const [key, value] of Object.entries(this.newMetadata)) {
      tags.push({ key, value });
    }

    if (tags.length === 0) return;

    // Show confirmation dialog
    const confirmResult = await window.electronAPI.showMessageBox({
      type: 'question',
      buttons: ['Cancel', 'Save'],
      defaultId: 1,
      title: 'Confirm Save',
      message: `Save ${tags.length} metadata changes to file?`,
      detail: tags.map(tag => `${tag.key}: ${tag.value}`).join('\n')
    });

    if (confirmResult.response !== 1) return; // User cancelled

    // Show progress
    this.showProgress('Saving metadata...', 0);

    try {
      await window.electronAPI.execExiftoolWrite(this.currentFile, tags);
      this.showProgress('Metadata saved successfully!', 100);
      this.newMetadata = {}; // Clear new metadata
      setTimeout(() => {
        this.hideProgress();
        this.refreshMetadata();
      }, 1000);
    } catch (e) {
      this.hideProgress();
      alert(`Error saving changes: ${e.message}`);
    }
  }

  async refreshMetadata() {
    if (this.currentFile) {
      await this.loadMetadata(this.currentFile);
    }
  }

  toggleJsonView() {
    const metadataDiv = document.getElementById('metadata');
    const btn = document.getElementById('view-json');
    if (metadataDiv.dataset.view === 'json') {
      this.renderMetadata();
      btn.textContent = 'View JSON';
    } else {
      if (!this.metadata) return;
      metadataDiv.innerHTML = `<pre>${JSON.stringify(this.metadata, null, 2)}</pre>`;
      metadataDiv.dataset.view = 'json';
      btn.textContent = 'Back to Form';
    }
  }

  async switchTheme() {
    const themes = ['light', 'dark', 'system'];
    const config = await window.electronAPI.settingsGetConfig();
    const current = config.theme || 'dark';
    const nextIndex = (themes.indexOf(current) + 1) % themes.length;
    const next = themes[nextIndex];
    window.applyTheme(next);
    await window.electronAPI.settingsSetConfig('theme', next);
  }

}

// Global instance
const app = new ExifViewer();