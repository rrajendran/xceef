/**
 * Update Notification UI Handler
 * Displays in-app notifications for update status
 */

class UpdateNotification {
  constructor() {
    this.notificationContainer = null;
    this.progressBar = null;
    this.setupUI();
    this.setupListeners();
  }

  setupUI() {
    // Create notification container if it doesn't exist
    if (!document.getElementById('update-notification')) {
      const container = document.createElement('div');
      container.id = 'update-notification';
      container.className = 'update-notification hidden';
      container.innerHTML = `
        <div class="update-content">
          <div class="update-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
          </div>
          <div class="update-message">
            <div class="update-title">Checking for updates...</div>
            <div class="update-description"></div>
            <div class="update-progress hidden">
              <div class="progress-bar-container">
                <div class="progress-bar" style="width: 0%"></div>
              </div>
              <div class="progress-text">0%</div>
            </div>
          </div>
          <button class="update-close" aria-label="Close">×</button>
        </div>
      `;
      document.body.appendChild(container);

      this.notificationContainer = container;
      this.progressBar = container.querySelector('.progress-bar');

      // Setup close button
      const closeBtn = container.querySelector('.update-close');
      closeBtn.addEventListener('click', () => {
        this.hide();
      });
    } else {
      this.notificationContainer = document.getElementById('update-notification');
      this.progressBar = this.notificationContainer.querySelector('.progress-bar');
    }
  }

  setupListeners() {
    // Listen for update status from main process
    if (window.electronAPI && window.electronAPI.onUpdateStatus) {
      window.electronAPI.onUpdateStatus((event, status) => {
        if (typeof status === 'string') {
          this.showStatus(status);
        } else if (status.action === 'download-progress') {
          this.showProgress(status.percent, status.transferred, status.total);
        }
      });
    }
  }

  showStatus(message) {
    const title = this.notificationContainer.querySelector('.update-title');
    const description = this.notificationContainer.querySelector('.update-description');
    const progressDiv = this.notificationContainer.querySelector('.update-progress');

    title.textContent = message;
    description.textContent = '';
    progressDiv.classList.add('hidden');

    this.show();

    // Auto-hide after 5 seconds for non-important messages
    if (message.includes('up to date') || message.includes('not available')) {
      setTimeout(() => this.hide(), 5000);
    }
  }

  showProgress(percent, transferred, total) {
    const title = this.notificationContainer.querySelector('.update-title');
    const description = this.notificationContainer.querySelector('.update-description');
    const progressDiv = this.notificationContainer.querySelector('.update-progress');
    const progressText = this.notificationContainer.querySelector('.progress-text');

    title.textContent = 'Downloading update...';
    description.textContent = this.formatBytes(transferred) + ' / ' + this.formatBytes(total);
    progressDiv.classList.remove('hidden');
    progressText.textContent = Math.floor(percent) + '%';

    if (this.progressBar) {
      this.progressBar.style.width = percent + '%';
    }

    this.show();
  }

  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }

  show() {
    if (this.notificationContainer) {
      this.notificationContainer.classList.remove('hidden');
      // Trigger reflow for animation
      void this.notificationContainer.offsetWidth;
      this.notificationContainer.classList.add('show');
    }
  }

  hide() {
    if (this.notificationContainer) {
      this.notificationContainer.classList.remove('show');
      setTimeout(() => {
        this.notificationContainer.classList.add('hidden');
      }, 300); // Match CSS transition duration
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new UpdateNotification();
  });
} else {
  new UpdateNotification();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = UpdateNotification;
}
