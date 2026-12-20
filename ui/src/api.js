// Thin wrappers over the Rust commands. Every argument is passed by name; nothing here touches the file system.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export const api = {
  bootstrap: () => invoke("bootstrap"),
  updateSettings: (patch) => invoke("update_settings", { patch }),
  writableTags: () => invoke("list_writable_tags"),
  resetSettings: () => invoke("reset_settings"),
  listDir: (path) => invoke("list_dir", { path }),
  scanMedia: (path) => invoke("scan_media", { path }),
  resolvePaths: (paths) => invoke("resolve_paths", { paths }),
  read: (path) => invoke("read_metadata", { path }),
  write: (path, changes) => invoke("write_metadata", { path, changes }),
  batchWrite: (paths, changes) => invoke("batch_write", { paths, changes }),
  restoreBackup: (path) => invoke("restore_backup", { path }),
  exportMetadata: (paths, format) => invoke("export_metadata", { paths, format }),
  pickFiles: () => invoke("pick_files"),
  pickFolder: () => invoke("pick_folder"),
  takePending: () => invoke("take_pending_paths"),
  reveal: (path) => invoke("reveal_path", { path }),
  openUrl: (url) => invoke("open_url", { url }),
  toggleDevtools: () => invoke("toggle_devtools"),
  checkUpdate: () => invoke("check_update"),
  installUpdate: () => invoke("install_update"),
};

export { listen };
