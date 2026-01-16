// Theme management utilities
function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'system') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    theme = prefersDark ? 'dark' : 'light';
  }
  if (theme === 'light') {
    root.style.setProperty('--vscode-background', '#ffffff');
    root.style.setProperty('--vscode-foreground', '#000000');
    root.style.setProperty('--vscode-sidebar-background', '#f3f3f3');
    root.style.setProperty('--vscode-panel-background', '#ffffff');
    root.style.setProperty('--vscode-input-background', '#ffffff');
    root.style.setProperty('--vscode-input-border', '#cccccc');
    root.style.setProperty('--vscode-button-background', '#007acc');
    root.style.setProperty('--vscode-button-foreground', '#ffffff');
    root.style.setProperty('--vscode-list-hover-background', '#e8e8e8');
    root.style.setProperty('--vscode-button-hover-background', '#1177bb');
    root.style.setProperty('--vscode-resizer-background', '#cccccc');
    root.style.setProperty('--vscode-border-color', '#cccccc');
    root.style.setProperty('--vscode-accent-color', '#007acc');
  } else {
    root.style.setProperty('--vscode-background', '#1e1e1e');
    root.style.setProperty('--vscode-foreground', '#cccccc');
    root.style.setProperty('--vscode-sidebar-background', '#252526');
    root.style.setProperty('--vscode-panel-background', '#1e1e1e');
    root.style.setProperty('--vscode-input-background', '#3c3c3c');
    root.style.setProperty('--vscode-input-border', '#3e3e42');
    root.style.setProperty('--vscode-button-background', '#0e639c');
    root.style.setProperty('--vscode-button-foreground', '#ffffff');
    root.style.setProperty('--vscode-list-hover-background', '#2a2d2e');
    root.style.setProperty('--vscode-button-hover-background', '#1177bb');
    root.style.setProperty('--vscode-resizer-background', '#3e3e42');
    root.style.setProperty('--vscode-border-color', '#3e3e42');
    root.style.setProperty('--vscode-accent-color', '#007acc');
  }
  
  // Update welcome icon if it exists
  if (window.tabManager && typeof window.tabManager.updateWelcomeIcon === 'function') {
    window.tabManager.updateWelcomeIcon();
  }
  
  // Update welcome screen icon if it exists
  const welcomeScreenIcon = document.getElementById('welcome-screen-icon');
  if (welcomeScreenIcon) {
    const existingScript = document.querySelector('script[src*="static/js/theme.js"]');
    let iconPath = '';
    if (existingScript) {
      const existingSrc = existingScript.src;
      const baseUrl = existingSrc.substring(0, existingSrc.indexOf('static/js/theme.js'));
      iconPath = baseUrl + 'assets/icons/';
    } else {
      iconPath = 'assets/icons/';
    }
    const isDark = theme === 'dark';
    welcomeScreenIcon.src = iconPath + (isDark ? 'icon-dark.svg' : 'icon-light.svg');
  }
}

// Export for use in other modules
window.applyTheme = applyTheme;