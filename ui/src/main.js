import "./styles/themes.css";
import "./styles/glass.css";
import "./styles/app.css";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, listen } from "./api.js";
import { $, toast, icon } from "./dom.js";
import { S, on } from "./state.js";
import { applySettings } from "./theme.js";
import { initTree, addRoot } from "./tree.js";
import { openFiles, openBulkTab, renderContent, saveActive, undo, redo, copyMetadata, syncButtons, hasUnsaved } from "./viewer.js";
import { exportFiles, openAbout } from "./sheets.js";
import { openSettings } from "./settings.js";
import { checkForUpdates } from "./update.js";
import { activeFile } from "./state.js";
import { openCoffee } from "./settings.js";

const exportTargets = () => (S.selected.size > 1 ? [...S.selected] : activeFile() ? [activeFile().path] : []);

async function openResolved(paths) {
  if (!paths.length) return;
  const r = await api.resolvePaths(paths);
  if (!r.files.length && !r.folders.length) return toast("No supported media in what you opened", "error");
  r.folders.forEach(addRoot);
  const files = [...r.files];
  // a dropped folder: open its media too (capped so a huge library does not spawn thousands of tabs)
  for (const f of r.folders) files.push(...(await api.scanMedia(f)).slice(0, files.length ? 20 : 20));
  if (files.length > 20) toast(`Opening the first 20 of ${files.length} files`, "info", 4000);
  await openFiles(files.slice(0, 20));
}

async function openFileDialog() { await openResolved(await api.pickFiles()); }
async function openFolderDialog() { const p = await api.pickFolder(); if (p) { addRoot(p); } }
async function takePending() { await openResolved(await api.takePending()); }

const actions = {
  "open-file": openFileDialog,
  "open-folder": openFolderDialog,
  save: saveActive,
  export: () => exportFiles(exportTargets()),
  restore: () => $(".vhead .btn.solid[title^='Restore']")?.click(),
  settings: () => openSettings(),
  coffee: openCoffee,
  undo, redo,
  "copy-metadata": copyMetadata,
  "batch-edit": () => (S.selected.size > 1 ? openBulkTab([...S.selected]) : toast("Select two or more files in the tree (Cmd/Ctrl or Shift + click)", "info", 4000)),
  refresh: () => $("#btn-refresh-tree").click(),
  "toggle-sidebar": () => $("#sidebar").classList.toggle("collapsed"),
  devtools: () => api.toggleDevtools(),
  "check-updates": () => checkForUpdates(true),
  about: openAbout,
};

function runMenu(id) {
  if (id.startsWith("theme:")) {
    const theme = id.slice(6);
    api.updateSettings({ theme }).then((r) => applySettings(r.settings)).catch((e) => toast(String(e), "error"));
    return;
  }
  actions[id]?.();
}

function wireButtons() {
  const map = { "btn-open": "open-file", "btn-folder": "open-folder", "btn-save": "save", "btn-undo": "undo", "btn-redo": "redo", "btn-export": "export", "btn-settings": "settings", "btn-sidebar": "toggle-sidebar" };
  // Delegated: Save/Undo/Redo/Export live in the viewer header, which is re-rendered.
  addEventListener("click", (e) => {
    const b = e.target.closest?.("button[id]");
    if (b && map[b.id]) actions[map[b.id]]();
  });
}

function wireKeys() {
  addEventListener("keydown", (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
    const k = e.key.toLowerCase();
    let a = null;
    if (k === "o") a = e.shiftKey ? "open-folder" : "open-file";
    else if (k === "s") a = "save";
    else if (k === "e") a = "export";
    else if (k === ",") a = "settings";
    else if (k === "c" && e.shiftKey) a = "copy-metadata";
    else if (k === "z" && !typing) a = e.shiftKey ? "redo" : "undo";
    else if (k === "y" && !typing) a = "redo";
    if (a) { e.preventDefault(); actions[a](); }
  });
  // Browser shortcuts like reload/zoom are not useful in a desktop shell; keep the webview inert to stray drops.
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => e.preventDefault());
}

async function wireDragDrop() {
  const overlay = $("#drop-overlay");
  await getCurrentWebview().onDragDropEvent(async (ev) => {
    const t = ev.payload.type;
    if (t === "enter" || t === "over") overlay.classList.remove("hidden");
    else if (t === "leave") overlay.classList.add("hidden");
    else if (t === "drop") {
      overlay.classList.add("hidden");
      try { await openResolved(ev.payload.paths); } catch (e) { toast(String(e), "error"); }
    }
  });
}

async function boot() {
  const boot = await api.bootstrap();
  S.boot = boot;
  document.body.classList.add(boot.platform);
  if (boot.native_glass) document.body.classList.add("native-glass");
  applySettings(boot.settings);
  initTree();
  $("#btn-sidebar").replaceChildren(icon("sidebar"));
  $("#btn-open").replaceChildren(icon("file"));
  $("#btn-folder").replaceChildren(icon("folder"));
  $("#btn-settings").replaceChildren(icon("gear"), " Settings");
  wireButtons();
  wireKeys();
  on("history", syncButtons);
  on("batch", openBulkTab);
  on("export", exportFiles);
  await listen("menu", (e) => runMenu(e.payload));
  await listen("open-paths", () => takePending());
  await wireDragDrop();
  renderContent();
  syncButtons();
  await takePending();
  if (boot.settings.checkUpdatesOnLaunch) setTimeout(() => checkForUpdates(false), 4000);
  addEventListener("beforeunload", (e) => { if (hasUnsaved()) e.preventDefault(); });
}

boot().catch((e) => { document.body.textContent = `Xceef failed to start: ${e}`; });
