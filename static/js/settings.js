let configData = {};
let currentSection = "general";
let listenersInitialized = false;

// Function to initialize settings when the tab is opened
function initSettings() {
  // Apply default dark theme immediately to prevent grey sidebar
  window.applyTheme("dark");

  // Set up theme change listener immediately
  window.electronAPI.onSetTheme((event, theme) => {
    window.applyTheme(theme);
    // Update configData to reflect the current theme
    configData.theme = theme;
    // Update the theme dropdown selection
    const themeSelect = document.getElementById("theme");
    if (themeSelect) {
      themeSelect.value = theme;
    }
  });

  // Set up close button listener immediately
  const closeBtn = document.getElementById("close-btn");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      // Close settings tab (which will close the window in settings mode)
      if (window.tabManager) {
        window.tabManager.closeTab('settings');
      } else {
        // Fallback to old behavior
        window.electronAPI.closeSettings();
      }
    });
  }

  // Load current config
  window.electronAPI
    .settingsGetConfig()
    .then(async (config) => {
      configData = config || {};
      // Ensure default settings exist
      if (!configData.theme) configData.theme = "system";
      if (configData.showHiddenFiles === undefined) configData.showHiddenFiles = true;
      if (configData.autoCheckUpdates === undefined) configData.autoCheckUpdates = true;
      if (!configData.inspectElement) configData.inspectElement = false;
      if (!configData.showDevTools) configData.showDevTools = false;
      
      // Load specific settings
      try {
        configData.imageExtensions = await window.electronAPI.settingsGetImageExtensions();
        configData.videoExtensions = await window.electronAPI.settingsGetVideoExtensions();
        configData.audioExtensions = await window.electronAPI.settingsGetAudioExtensions();
        configData.categories = await window.electronAPI.settingsGetCategories();
        configData.categoryOrder = await window.electronAPI.settingsGetCategoryOrder();
        configData.inspectElement = await window.electronAPI.settingsGetInspectElement();
        configData.showDevTools = await window.electronAPI.settingsGetShowDevTools();
        configData.showHiddenFiles = await window.electronAPI.settingsGetShowHiddenFiles();
        configData.showHiddenFiles = await window.electronAPI.settingsGetShowHiddenFiles();
      } catch (e) {
        // Use defaults if loading fails
        configData.imageExtensions = [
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
        configData.videoExtensions = [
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
        configData.audioExtensions = [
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
        configData.categories = {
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
        configData.categoryOrder = [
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
        configData.inspectElement = false;
        configData.showDevTools = false;
        configData.showHiddenFiles = true;
      }
      
      // Apply the correct theme from database
      window.applyTheme(configData.theme);
      renderSettings();
      setupEventListeners();
    })
    .catch((error) => {
      console.error("Error loading config:", error);
      // Set default config
      configData = {
        theme: "system",
        showHiddenFiles: true,
      };
      renderSettings();
      setupEventListeners();
    });
}

// Only initialize if we're in a settings context (elements exist)
if (document.getElementById("settings-content")) {
  initSettings();
}

function renderSettings() {
  const content = document.getElementById("settings-content");

  // Group settings by category
  const categories = {
    general: ["theme", "showHiddenFiles", "autoCheckUpdates"],
    exiftool: ["exiftoolPath"],
    filetypes: ["imageExtensions", "videoExtensions", "audioExtensions"],
    metadata: ["categories", "categoryOrder"],
    developer: ["inspectElement", "showDevTools"]
  };

  let html = "";

  Object.keys(categories).forEach((section) => {
    if (section === currentSection) {
      html += `<div class="setting-group" id="${section}">`;
      html += `<h3>${section.charAt(0).toUpperCase() + section.slice(1)}</h3>`;

      categories[section].forEach((key) => {
        const value = configData[key] || "";
        const descriptions = {
          theme: "Choose the application theme",
          // autoSave removed
          showHiddenFiles: "Show hidden files and folders in the file explorer",
          autoCheckUpdates: "Automatically check for updates on startup",
          exiftoolPath: "Path to the exiftool executable",
          imageExtensions: "Comma-separated list of image file extensions (e.g., jpg, png, gif)",
          videoExtensions: "Comma-separated list of video file extensions (e.g., mp4, avi, mov)",
          audioExtensions: "Comma-separated list of audio file extensions (e.g., mp3, wav, flac)",
          categories: "JSON object defining metadata categories and their associated tags",
          categoryOrder: "JSON array defining the order of metadata categories",
          inspectElement: "Enable right-click context menu to inspect elements",
          showDevTools: "Show developer tools option in the View menu"
        };

        const labels = {
          theme: "Theme",
          showHiddenFiles: "Show Hidden Files",
          autoCheckUpdates: "Auto-Check for Updates",
          exiftoolPath: "ExifTool Path",
          imageExtensions: "Image File Extensions",
          videoExtensions: "Video File Extensions",
          audioExtensions: "Audio File Extensions",
          categories: "Metadata Categories",
          categoryOrder: "Category Order",
          inspectElement: "Inspect Element",
          showDevTools: "Show Developer Tools"
        };

        let controlHtml = "";

        if (key === "theme") {
          controlHtml = `
                                <select class="setting-select" id="${key}">
                                    <option value="dark" ${
                                      value === "dark" ? "selected" : ""
                                    }>Dark</option>
                                    <option value="light" ${
                                      value === "light" ? "selected" : ""
                                    }>Light</option>
                                    <option value="system" ${
                                      value === "system" ? "selected" : ""
                                    }>System</option>
                                </select>
                            `;
        } else if (key === "showHiddenFiles" || key === "autoCheckUpdates") {
          const isActive = value === "true" || value === true;
          controlHtml = `
                                <div class="toggle-container">
                                    <div class="toggle-switch ${
                                      isActive ? "active" : ""
                                    }" id="${key}-toggle" data-key="${key}">
                                        <div class="toggle-slider"></div>
                                    </div>
                                    <span style="font-size: 12px; color: var(--vscode-foreground);">${
                                      isActive ? "On" : "Off"
                                    }</span>
                                </div>
                            `;
        } else if (key === "exiftoolPath") {
          controlHtml = `
                                <div class="exiftool-control">
                                    <input type="text" class="setting-input exiftool-input" id="${key}" value="${value}">
                                    <button class="check-path-btn" id="check-path-btn">Check</button>
                                </div>
                            `;
        } else if (key === "imageExtensions" || key === "videoExtensions" || key === "audioExtensions") {
          const extensions = Array.isArray(value) ? value.join(', ') : value;
          controlHtml = `<textarea class="setting-textarea" id="${key}" rows="3">${extensions}</textarea>`;
        } else if (key === "categories") {
          const categoriesJson = typeof value === 'object' ? JSON.stringify(value, null, 2) : value;
          controlHtml = `<textarea class="setting-textarea" id="${key}" rows="10">${categoriesJson}</textarea>`;
        } else if (key === "categoryOrder") {
          const orderJson = Array.isArray(value) ? JSON.stringify(value, null, 2) : value;
          controlHtml = `<textarea class="setting-textarea" id="${key}" rows="5">${orderJson}</textarea>`;
        } else if (key === "inspectElement" || key === "showDevTools") {
          const isActive = value === "true" || value === true;
          controlHtml = `
                                <div class="toggle-container">
                                    <div class="toggle-switch ${
                                      isActive ? "active" : ""
                                    }" id="${key}-toggle" data-key="${key}">
                                        <div class="toggle-slider"></div>
                                    </div>
                                    <span style="font-size: 12px; color: var(--vscode-foreground);">${
                                      isActive ? "On" : "Off"
                                    }</span>
                                </div>
                            `;
        } else {
          controlHtml = `<input type="text" class="setting-input" id="${key}" value="${value}">`;
        }

        html += `
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-title">${labels[key] || key}</div>
                                    <div class="setting-description">${
                                      descriptions[key] || "Custom setting"
                                    }</div>
                                </div>
                                <div class="setting-control">
                                    ${controlHtml}
                                </div>
                            </div>
                        `;
        
        // Add manual check button after autoCheckUpdates
        if (key === "autoCheckUpdates") {
          html += `
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-title">Check for Updates</div>
                                    <div class="setting-description">Manually check for available updates</div>
                                </div>
                                <div class="setting-control">
                                    <button class="btn btn-secondary" id="check-updates-btn">Check Now</button>
                                </div>
                            </div>
                        `;
        }
      });

      html += "</div>";
    }
  });

  content.innerHTML = html;
}

function setupEventListeners() {
  // Only set up listeners once
  if (listenersInitialized) {
    return;
  }
  listenersInitialized = true;

  // Sidebar navigation - use event delegation for dynamically added elements
  document.addEventListener("click", (e) => {
    const link = e.target.closest(".sidebar a, .settings-nav a");
    if (link && !e.target.closest(".toggle-switch")) {
      e.preventDefault();
      e.stopPropagation();
      const href = link.getAttribute("href");
      if (href && href.startsWith("#")) {
        currentSection = href.substring(1);

        // Update active link
        document
          .querySelectorAll(".sidebar a, .settings-nav a")
          .forEach((a) => a.classList.remove("active"));
        link.classList.add("active");

        renderSettings();
      }
    }
  });

  // Toggle switch functionality
  document.addEventListener("click", (e) => {
    if (e.target.closest(".toggle-switch")) {
      const toggle = e.target.closest(".toggle-switch");
      const key = toggle.dataset.key;

      toggle.classList.toggle("active");
      const statusText = toggle.parentElement.querySelector("span");
      statusText.textContent = toggle.classList.contains("active")
        ? "On"
        : "Off";

      // Update configData
      configData[key] = toggle.classList.contains("active");

      // Notify main process for developer tool settings
      if (key === 'showDevTools') {
        window.electronAPI.settingsSetShowDevTools(configData[key]);
        window.electronAPI.updateDevToolsMenu(configData[key]);
      } else if (key === 'inspectElement') {
        window.electronAPI.settingsSetInspectElement(configData[key]);
      } else if (key === 'showHiddenFiles') {
        // Persist immediately and refresh the tree so change takes effect instantly
        window.electronAPI.settingsSetShowHiddenFiles(configData[key]);
        if (typeof window.electronAPI.refreshTree !== 'undefined') {
          window.electronAPI.refreshTree();
        }
      }
    }
  });

  // Search functionality
  document.querySelector(".search-input").addEventListener("input", (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const items = document.querySelectorAll(".setting-item");

    items.forEach((item) => {
      const title = item
        .querySelector(".setting-title")
        .textContent.toLowerCase();
      const description = item
        .querySelector(".setting-description")
        .textContent.toLowerCase();

      if (title.includes(searchTerm) || description.includes(searchTerm)) {
        item.style.display = "flex";
      } else {
        item.style.display = "none";
      }
    });
  });

  // Theme change functionality
  document.addEventListener("change", async (e) => {
    if (e.target.id === "theme") {
      const selectedTheme = e.target.value;
      configData.theme = selectedTheme; // Update configData
      window.applyTheme(selectedTheme);
      // Save theme to database
      await window.electronAPI.settingsSetConfig('theme', selectedTheme);
      // Also notify main window if it exists
      if (
        window.electronAPI &&
        typeof window.electronAPI.notifyThemeChange === "function"
      ) {
        window.electronAPI.notifyThemeChange(selectedTheme);
      }
    }
  });

  // Check path button functionality
  document.addEventListener("click", async (e) => {
    if (e.target.id === "check-path-btn") {
      const input = document.getElementById("exiftoolPath");
      let path = input.value.trim();

      if (!path) {
        // Auto-resolve based on platform
        try {
          const resolvedPath =
            await window.electronAPI.settingsAutoResolveExiftoolPath();
          if (resolvedPath) {
            input.value = resolvedPath;
            configData.exiftoolPath = resolvedPath;
            showStatus("Exiftool path auto-resolved!", "success");
          } else {
            showStatus(
              "Could not auto-resolve exiftool path. Please specify manually.",
              "error"
            );
          }
        } catch (error) {
          showStatus("Error auto-resolving path: " + error.message, "error");
        }
      } else {
        // Validate user-specified path
        try {
          const isValid = await window.electronAPI.settingsCheckExiftoolPath(
            path
          );
          if (isValid) {
            showStatus("Exiftool path is valid!", "success");
          } else {
            showStatus("Exiftool path is invalid", "error");
          }
        } catch (error) {
          showStatus("Error checking path: " + error.message, "error");
        }
      }
    }
  });

  // Check for updates button
  document.addEventListener("click", async (e) => {
    if (e.target.id === "check-updates-btn") {
      const button = e.target;
      const originalText = button.textContent;
      
      try {
        button.disabled = true;
        button.textContent = "Checking...";
        
        await window.electronAPI.checkForUpdates();
        
        button.textContent = originalText;
        button.disabled = false;
      } catch (error) {
        button.textContent = originalText;
        button.disabled = false;
        showStatus("Error checking for updates: " + error.message, "error");
      }
    }
  });

  document.getElementById("save-btn")?.addEventListener("click", async () => {
    try {
      // Update configData with current input values (including exiftool input)
      document.querySelectorAll('input[type="text"]').forEach((input) => {
        if (input.id) {
          configData[input.id] = input.value;
        }
      });

      // Update configData with select values
      document.querySelectorAll("select").forEach((select) => {
        if (select.id) {
          configData[select.id] = select.value;
        }
      });

      // Update configData with textarea values
      document.querySelectorAll("textarea").forEach((textarea) => {
        if (textarea.id) {
          const value = textarea.value.trim();
          if (textarea.id === "imageExtensions" || textarea.id === "videoExtensions" || textarea.id === "audioExtensions") {
            configData[textarea.id] = value.split(',').map(ext => ext.trim()).filter(ext => ext);
          } else if (textarea.id === "categories" || textarea.id === "categoryOrder") {
            try {
              configData[textarea.id] = JSON.parse(value);
            } catch (e) {
              showStatus("Invalid JSON in " + textarea.id, "error");
              return;
            }
          } else {
            configData[textarea.id] = value;
          }
        }
      });

      // Toggle values are already updated in configData via click events

      // Save all config items
      for (const [key, value] of Object.entries(configData)) {
        await window.electronAPI.settingsSetConfig(key, value);
      }

      // Also save the specific settings
      if (configData.imageExtensions) {
        await window.electronAPI.settingsSetImageExtensions(configData.imageExtensions);
      }
      if (configData.videoExtensions) {
        await window.electronAPI.settingsSetVideoExtensions(configData.videoExtensions);
      }
      if (configData.audioExtensions) {
        await window.electronAPI.settingsSetAudioExtensions(configData.audioExtensions);
      }
      if (configData.categories) {
        await window.electronAPI.settingsSetCategories(configData.categories);
      }
      if (configData.categoryOrder) {
        await window.electronAPI.settingsSetCategoryOrder(configData.categoryOrder);
      }
      await window.electronAPI.settingsSetInspectElement(configData.inspectElement);
      await window.electronAPI.settingsSetShowDevTools(configData.showDevTools);
      await window.electronAPI.settingsSetShowHiddenFiles(configData.showHiddenFiles);

      // If showHiddenFiles setting changed, notify the main window to refresh the tree
      if (typeof window.electronAPI.refreshTree !== 'undefined') {
        window.electronAPI.refreshTree();
      }

      showStatus("Settings saved successfully!", "success");
    } catch (error) {
      showStatus("Error saving settings: " + error.message, "error");
    }
  });

  // Also listen for save-settings-btn (used in tabbed interface)
  document.getElementById("save-settings-btn")?.addEventListener("click", async () => {
    try {
      // Update configData with current input values (including exiftool input)
      document.querySelectorAll('input[type="text"]').forEach((input) => {
        if (input.id) {
          configData[input.id] = input.value;
        }
      });

      // Update configData with select values
      document.querySelectorAll("select").forEach((select) => {
        if (select.id) {
          configData[select.id] = select.value;
        }
      });

      // Update configData with textarea values
      document.querySelectorAll("textarea").forEach((textarea) => {
        if (textarea.id) {
          const value = textarea.value.trim();
          if (textarea.id === "imageExtensions" || textarea.id === "videoExtensions" || textarea.id === "audioExtensions") {
            configData[textarea.id] = value.split(',').map(ext => ext.trim()).filter(ext => ext);
          } else if (textarea.id === "categories" || textarea.id === "categoryOrder") {
            try {
              configData[textarea.id] = JSON.parse(value);
            } catch (e) {
              showStatus("Invalid JSON in " + textarea.id, "error");
              return;
            }
          } else {
            configData[textarea.id] = value;
          }
        }
      });

      // Toggle values are already updated in configData via click events

      // Save all config items
      for (const [key, value] of Object.entries(configData)) {
        await window.electronAPI.settingsSetConfig(key, value);
      }

      // Also save the specific settings
      if (configData.imageExtensions) {
        await window.electronAPI.settingsSetImageExtensions(configData.imageExtensions);
      }
      if (configData.videoExtensions) {
        await window.electronAPI.settingsSetVideoExtensions(configData.videoExtensions);
      }
      if (configData.audioExtensions) {
        await window.electronAPI.settingsSetAudioExtensions(configData.audioExtensions);
      }
      if (configData.categories) {
        await window.electronAPI.settingsSetCategories(configData.categories);
      }
      if (configData.categoryOrder) {
        await window.electronAPI.settingsSetCategoryOrder(configData.categoryOrder);
      }
      await window.electronAPI.settingsSetInspectElement(configData.inspectElement);
      await window.electronAPI.settingsSetShowDevTools(configData.showDevTools);
      await window.electronAPI.settingsSetShowHiddenFiles(configData.showHiddenFiles);

      // If showHiddenFiles setting changed, notify the main window to refresh the tree
      if (typeof window.electronAPI.refreshTree !== 'undefined') {
        window.electronAPI.refreshTree();
      }

      showStatus("Settings saved successfully!", "success");
    } catch (error) {
      showStatus("Error saving settings: " + error.message, "error");
    }
  });
}

function showStatus(message, type) {
  const statusDiv = document.getElementById("status");
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  statusDiv.style.display = "block";

  // Auto-hide after 5 seconds
  setTimeout(() => {
    statusDiv.style.display = "none";
  }, 5000);
}
