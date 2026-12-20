import { api } from "./api.js";
import { $, h, toast, baseName, icon, copyText, revealLabel } from "./dom.js";
import { S, emit } from "./state.js";
import { openFiles, openBulkTab } from "./viewer.js";
import { showMenu } from "./menu.js";

const ICON = { image: "🖼", video: "🎞", audio: "♪", unknown: "·" };
let lastClicked = null;

export function addRoot(path) {
  if (!S.roots.includes(path)) S.roots.push(path);
  renderTree();
}

export function renderTree() {
  const tree = $("#tree");
  tree.replaceChildren();
  if (!S.roots.length) tree.append(h("div", { class: "tree-msg" }, "Open a folder to browse it here."));
  for (const r of S.roots) tree.append(folderNode(r, baseName(r) || r, true));
}

function folderNode(path, name, root = false) {
  const kids = h("div", { class: "children hidden" });
  const twirl = h("span", { class: "twirl" }, icon("chevron"));
  const row = h("div", { class: "node", role: "treeitem", dataset: { path } }, twirl, h("span", { class: "ico" }, "📁"), h("span", { class: "nm", title: path }, name));
  let loaded = false;
  const toggle = async (force) => {
    const open = force ?? kids.classList.contains("hidden");
    kids.classList.toggle("hidden", !open);
    twirl.classList.toggle("open", open);
    if (open && !loaded) {
      loaded = true;
      await fill(kids, path);
    }
  };
  row.addEventListener("click", () => toggle());
  row.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const isOpen = !kids.classList.contains("hidden");
    showMenu(e, [
      [isOpen ? "Collapse" : "Expand", () => toggle()],
      ["Open All Media in Folder", async () => { const f = await api.scanMedia(path); f.length ? openFiles(f.slice(0, 20)) : toast("No supported media here", "info"); }],
      ["Refresh", async () => { loaded = false; if (!kids.classList.contains("hidden")) { loaded = true; await fill(kids, path); } }],
      "-",
      ["Copy Path", async () => (await copyText(path)) && toast("Path copied", "ok", 1200)],
      [revealLabel(S.boot.platform), () => api.reveal(path).catch((x) => toast(String(x), "error"))],
      root && "-",
      root && ["Remove from Sidebar", () => { S.roots = S.roots.filter((r) => r !== path); renderTree(); }],
    ]);
  });
  const wrap = h("div", {}, row, kids);
  if (root) toggle(true);
  return wrap;
}

async function fill(box, path) {
  box.replaceChildren(h("div", { class: "tree-msg" }, "Loading…"));
  try {
    const entries = await api.listDir(path);
    box.replaceChildren();
    if (!entries.length) box.append(h("div", { class: "tree-msg" }, "No supported files"));
    for (const e of entries) box.append(e.is_dir ? folderNode(e.path, e.name) : fileNode(e));
  } catch (err) {
    box.replaceChildren(h("div", { class: "tree-msg" }, `Cannot read folder: ${err}`));
  }
}

function fileNode(e) {
  const row = h("div", { class: "node", role: "treeitem", dataset: { path: e.path } }, h("span", { class: "twirl" }), h("span", { class: "ico" }, ICON[e.kind] || "·"), h("span", { class: "nm", title: e.path }, e.name));
  row.addEventListener("click", (ev) => {
    const rows = [...document.querySelectorAll("#tree .node[data-path]")].filter((n) => !n.querySelector(".twirl.open") && n.querySelector(".ico").textContent !== "📁");
    if (ev.shiftKey && lastClicked) {
      const a = rows.indexOf(lastClicked), b = rows.indexOf(row);
      rows.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((r) => S.selected.add(r.dataset.path));
    } else if (ev.metaKey || ev.ctrlKey) {
      S.selected.has(e.path) ? S.selected.delete(e.path) : S.selected.add(e.path);
    } else {
      S.selected = new Set([e.path]);
      openFiles([e.path], { reuse: true });
    }
    lastClicked = row;
    paintSelection();
    if (S.selected.size > 1) openBulkTab([...S.selected]);
    emit("selection");
  });
  row.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    if (!S.selected.has(e.path)) { S.selected = new Set([e.path]); paintSelection(); }
    const many = [...S.selected];
    showMenu(ev, [
      ["Open", () => openFiles(many, { reuse: true })],
      ["Open in New Tab", () => openFiles(many)],
      many.length > 1 && [`Bulk Edit ${many.length} Files…`, () => openBulkTab(many)],
      [many.length > 1 ? `Export ${many.length} Files…` : "Export Metadata…", () => emit("export", many)],
      "-",
      ["Copy Path", async () => (await copyText(many.join("\n"))) && toast(many.length > 1 ? "Paths copied" : "Path copied", "ok", 1200)],
      ["Copy File Name", async () => (await copyText(many.map(baseName).join("\n"))) && toast("Name copied", "ok", 1200)],
      [revealLabel(S.boot.platform), () => api.reveal(e.path).catch((x) => toast(String(x), "error"))],
    ]);
  });
  return row;
}

export function paintSelection() {
  document.querySelectorAll("#tree .node[data-path]").forEach((n) => n.classList.toggle("selected", S.selected.has(n.dataset.path)));
}

export function markActive(path) {
  document.querySelectorAll("#tree .node.active").forEach((n) => n.classList.remove("active"));
  document.querySelectorAll("#tree .node[data-path]").forEach((n) => n.dataset.path === path && n.classList.add("active"));
}

export function initTree() {
  $("#btn-refresh-tree").addEventListener("click", renderTree);
  // drag-resize the sidebar
  const sb = $("#sidebar");
  $("#resize").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const move = (ev) => (sb.style.width = `${Math.min(window.innerWidth * 0.6, Math.max(160, ev.clientX - sb.getBoundingClientRect().left))}px`);
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  });
  renderTree();
}
