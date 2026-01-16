class TabManager {
  constructor() {
    this.tabs = new Map();
    this.activeTab = null;
    this.tabCounter = 1;
    this.init();
  }

  init() {
    this.bindEvents();
    // Create the single metadata tab by default
    this.createMetadataTab();
    
    // Keep metadata welcome visible initially
    // It will be hidden when a file is loaded
    
    // Listen for settings tab open event
    if (window.electronAPI && window.electronAPI.onOpenSettingsTab) {
      window.electronAPI.onOpenSettingsTab(() => {
        this.openSettings();
      });
    }
  }

  bindEvents() {
    // Tab click events
    document.addEventListener('click', (e) => {
      if (e.target.closest('.tab')) {
        const tab = e.target.closest('.tab');
        const view = tab.dataset.view;
        this.switchToTab(view);
      }

      if (e.target.classList.contains('tab-close')) {
        e.stopPropagation();
        const tab = e.target.closest('.tab');
        const view = tab.dataset.view;
        this.closeTab(view);
      }
    });
  }

  createTab(viewId, title, isActive = false) {
    if (this.tabs.has(viewId)) {
      this.switchToTab(viewId);
      return;
    }

    const tabElement = document.createElement('div');
    tabElement.className = `tab${isActive ? ' active' : ''}`;
    tabElement.dataset.view = viewId;

    tabElement.innerHTML = `
      <span class="tab-title">${title}</span>
      <span class="tab-close">×</span>
    `;

    document.getElementById('tabs').appendChild(tabElement);
    this.tabs.set(viewId, { element: tabElement, title, viewId });

    if (isActive) {
      this.activeTab = viewId;
      this.showView(viewId);
    }

    return tabElement;
  }

  createMetadataTab() {
    if (this.tabs.has('metadata')) {
      this.switchToTab('metadata');
      return;
    }

    this.createTab('metadata', 'Metadata', true);
    
    // Get the base path from existing script tag for icon path
    const existingScript = document.querySelector('script[src*="static/js/theme.js"]');
    let iconPath = 'assets/icons/icon-dark.svg';
    if (existingScript) {
      const existingSrc = existingScript.src;
      const baseUrl = existingSrc.substring(0, existingSrc.indexOf('static/js/theme.js'));
      iconPath = baseUrl + 'assets/icons/icon-dark.svg';
    }
    
    // Create metadata view
    const viewContainer = document.createElement('div');
    viewContainer.className = 'view-container';
    viewContainer.dataset.view = 'metadata';
    viewContainer.innerHTML = `
      <div class="file-view">
        <div class="file-header">
          <span class="file-name" id="metadata-file-name">No file selected</span>
          <div class="file-actions">
            <button class="btn btn-sm" id="refresh-metadata">Refresh</button>
            <button class="btn btn-sm" id="view-json-metadata">View JSON</button>
          </div>
        </div>
        <div class="file-content">
          <div class="metadata-welcome" id="metadata-welcome">
            <img src="${iconPath}" alt="EXIF Viewer" class="welcome-icon" id="welcome-icon">
            <h2>EXIF Metadata Viewer</h2>
            <p>Select a file from the file explorer to view its metadata</p>
          </div>
          <div class="metadata" id="metadata-content" style="display: none;">
          </div>
        </div>
      </div>
    `;

    document.getElementById('editor-content').appendChild(viewContainer);
    
    // Update icon based on current theme
    this.updateWelcomeIcon();
  }
  
  updateWelcomeIcon() {
    const icon = document.getElementById('welcome-icon');
    if (!icon) return;
    
    // Check current theme from CSS variables or body class
    const isDark = document.documentElement.classList.contains('vscode-dark') || 
                   document.body.classList.contains('vscode-dark') ||
                   getComputedStyle(document.documentElement).getPropertyValue('--vscode-background').trim() === '#1e1e1e';
    
    // Get the base path from existing script tag
    const existingScript = document.querySelector('script[src*="static/js/theme.js"]');
    let iconPath = '';
    if (existingScript) {
      const existingSrc = existingScript.src;
      const baseUrl = existingSrc.substring(0, existingSrc.indexOf('static/js/theme.js'));
      iconPath = baseUrl + 'assets/icons/';
    } else {
      iconPath = 'assets/icons/';
    }
    
    icon.src = iconPath + (isDark ? 'icon-dark.svg' : 'icon-light.svg');
  }

  updateMetadataContent(fileName, content) {
    const fileNameEl = document.getElementById('metadata-file-name');
    const contentEl = document.getElementById('metadata-content');
    const welcomeEl = document.getElementById('metadata-welcome');
    
    if (fileNameEl) {
      fileNameEl.textContent = fileName;
    }
    
    // Hide welcome screen and show content
    if (welcomeEl) {
      welcomeEl.style.display = 'none';
    }
    
    if (contentEl) {
      contentEl.style.display = 'block';
      contentEl.innerHTML = content;
    }
    
    // Make sure metadata tab is active
    if (this.tabs.has('metadata')) {
      this.switchToTab('metadata');
    }
  }

  createNewFileTab(filePath = null) {
    const tabId = `file-${this.tabCounter++}`;
    const title = filePath ? this.getFileName(filePath) : `Untitled-${this.tabCounter}`;
    this.createTab(tabId, title, true);

    // Create file view container
    this.createFileView(tabId, filePath);
  }

  createFileView(tabId, filePath) {
    const viewContainer = document.createElement('div');
    viewContainer.className = 'view-container';
    viewContainer.dataset.view = tabId;
    viewContainer.innerHTML = `
      <div class="file-view">
        <div class="file-header">
          <span class="file-name">${filePath ? this.getFileName(filePath) : 'Untitled'}</span>
          <div class="file-actions">
            <button class="btn btn-sm" id="refresh-${tabId}">Refresh</button>
            <button class="btn btn-sm" id="view-json-${tabId}">View JSON</button>
          </div>
        </div>
        <div class="file-content">
          <div class="metadata" id="metadata-${tabId}">
            ${filePath ? 'Loading metadata...' : 'Select a file to view metadata'}
          </div>
        </div>
      </div>
    `;

    document.getElementById('editor-content').appendChild(viewContainer);

    if (filePath) {
      // Load file metadata using the existing renderer logic
      this.loadFileMetadata(tabId, filePath);
    }
  }

  createSettingsTab() {
    if (this.tabs.has('settings')) {
      this.switchToTab('settings');
      return;
    }

    this.createTab('settings', 'Settings', true);
    
    // Hide initial welcome screen when opening settings
    const welcomeScreen = document.getElementById('welcome-screen');
    if (welcomeScreen) {
      welcomeScreen.style.display = 'none';
    }
    
    // Create settings view
    this.createSettingsView();
  }

  createSettingsView() {
    const viewContainer = document.createElement('div');
    viewContainer.className = 'view-container';
    viewContainer.dataset.view = 'settings';
    viewContainer.innerHTML = `
      <div class="settings-view">
        <div class="settings-container">
          <div class="settings-sidebar">
            <h2>Settings</h2>
            <ul class="settings-nav">
              <li><a href="#general" class="active">General</a></li>
              <li><a href="#exiftool">ExifTool</a></li>
              <li><a href="#filetypes">File Types</a></li>
              <li><a href="#metadata">Metadata Categories</a></li>
              <li><a href="#developer">Developer Tools</a></li>
            </ul>
          </div>
          <div class="settings-content">
            <div class="search-container">
              <input class="search-input" type="text" placeholder="Search settings">
            </div>
            <div id="status" class="status" style="display: none;"></div>
            <div id="settings-content">
              <!-- Settings will be loaded here -->
            </div>
            <div class="button-group">
              <button class="btn btn-primary" id="save-settings-btn">Save</button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('editor-content').appendChild(viewContainer);
    
    // Show the settings view immediately
    this.showView('settings');
    
    // Load settings.js if not already loaded
    if (!window.renderSettings) {
      const script = document.createElement('script');
      // Extract the project root from an existing script tag
      const existingScript = document.querySelector('script[src*="static/js/theme.js"]');
      if (existingScript) {
        const existingSrc = existingScript.src;
        const projectRoot = existingSrc.substring(0, existingSrc.indexOf('static/js/theme.js'));
        script.src = projectRoot + 'static/js/settings.js';
      } else {
        // Fallback to relative path
        script.src = '../../../static/js/settings.js';
      }
      script.onload = () => {
        // Settings script loaded, now initialize settings
        setTimeout(() => {
          if (typeof initSettings === 'function') {
            initSettings();
          }
        }, 100);
      };
      document.head.appendChild(script);
    } else {
      // Settings script already loaded, initialize immediately
      setTimeout(() => {
        if (typeof initSettings === 'function') {
          initSettings();
        }
      }, 100);
    }
  }

  switchToTab(viewId) {
    // Deactivate all tabs
    document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
    
    // Activate selected tab
    const tabData = this.tabs.get(viewId);
    if (tabData) {
      tabData.element.classList.add('active');
      this.activeTab = viewId;
      this.showView(viewId);
    }
  }

  closeTab(viewId) {
    // Don't allow closing the metadata tab
    if (viewId === 'metadata') {
      return;
    }
    
    const tab = this.tabs.get(viewId);
    if (!tab) return;

    // Remove tab element
    tab.element.remove();

    // Remove view container
    const viewElement = document.querySelector(`.view-container[data-view="${viewId}"]`);
    if (viewElement) {
      viewElement.remove();
    }

    // Remove from tabs map
    this.tabs.delete(viewId);

    // Switch to another tab if this was active
    if (this.activeTab === viewId) {
      const remainingTabs = Array.from(this.tabs.keys());
      if (remainingTabs.length > 0) {
        this.switchToTab(remainingTabs[0]);
      } else {
        // If no tabs remain, switch back to metadata tab
        if (this.tabs.has('metadata')) {
          this.switchToTab('metadata');
        } else {
          this.activeTab = null;
          this.showView('welcome');
        }
      }
    }
  }

  showView(viewId) {
    document.querySelectorAll('.view-container').forEach(view => view.classList.remove('active'));
    const viewElement = document.querySelector(`.view-container[data-view="${viewId}"]`);
    if (viewElement) {
      viewElement.classList.add('active');
    }
  }

  loadFileMetadata(tabId, filePath) {
    // Use the existing renderer logic but target the specific tab
    const metadataElement = document.getElementById(`metadata-${tabId}`);
    if (!metadataElement) return;

    const ext = filePath.split('/').pop().toLowerCase().split('.').pop();
    const supportedExtensions = ['jpg', 'jpeg', 'png', 'tiff', 'tif', 'gif', 'bmp', 'raw', 'cr2', 'nef', 'mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm'];

    if (!supportedExtensions.includes(ext)) {
      metadataElement.innerHTML = '<p>This file type is not supported for EXIF metadata viewing.</p>';
      return;
    }

    // Call via IPC
    window.electronAPI.execExiftool(filePath)
      .then(stdout => {
        const metadata = JSON.parse(stdout);
        this.renderMetadata(metadataElement, metadata);
      })
      .catch(e => {
        metadataElement.innerHTML = `<pre>Error: ${e.message}</pre>`;
      });
  }

  renderMetadata(element, metadata) {
    if (!metadata || metadata.length === 0) {
      element.innerHTML = '<p>No metadata found.</p>';
      return;
    }

    let html = '<dl>';
    const data = metadata[0] || metadata;
    
    for (const key in data) {
      if (key !== 'SourceFile') {
        html += `<dt>${key}</dt><dd>${data[key]}</dd>`;
      }
    }
    html += '</dl>';
    
    element.innerHTML = html;
  }

  getFileName(filePath) {
    return filePath.split('/').pop() || filePath.split('\\').pop() || 'Unknown';
  }

  // Public API for external use
  openFile(filePath) {
    this.createNewFileTab(filePath);
  }

  openSettings() {
    this.createSettingsTab();
  }
}

// Global tab manager instance
const tabManager = new TabManager();

// Export for use in other scripts
window.tabManager = tabManager;
