import { api } from "./api.js";
import { $, h, toast, baseName, fmtSize, copyText, icon, revealLabel } from "./dom.js";
import { S, activeTab, activeFile, isVirtual, pushHistory, emit, MAX_HISTORY } from "./state.js";
import { renderBulk } from "./bulk.js";
import { markActive } from "./tree.js";
import { showMenu } from "./menu.js";
import { renderSettings, openCoffee } from "./settings.js";
import { save as saveSettings } from "./sheets.js";

const ALL = "__all__", RAW = "__raw__";

async function load(p) {
  try {
    return { path: p, view: await api.read(p), edits: new Map(), cat: ALL, query: "" };
  } catch (e) {
    toast(`${baseName(p)}: ${e}`, "error", 5000);
    return null;
  }
}

// opts.reuse: show the file in the current file tab (explorer clicks) unless that tab has unsaved edits.
export async function openFiles(paths, opts = {}) {
  let first = -1;
  for (const p of paths) {
    let i = S.tabs.findIndex((t) => t.path === p);
    if (i < 0) {
      const t = await load(p);
      if (!t) continue;
      const cur = S.tabs[S.active];
      if (opts.reuse && cur && !isVirtual(cur) && !cur.edits.size) { S.tabs[S.active] = t; i = S.active; }
      else { S.tabs.push(t); i = S.tabs.length - 1; }
    }
    if (first < 0) first = i;
  }
  if (first >= 0) activate(first);
}

/** Show the bulk-edit view for the given files (one shared tab, re-pointed as the selection changes). */
export function openBulkTab(paths) {
  let i = S.tabs.findIndex((t) => t.kind === "bulk");
  if (i < 0) {
    S.tabs.push({ kind: "bulk", path: "xceef://bulk", view: { name: "Bulk edit", path: "" }, edits: new Map(), paths: [], rows: [{ tag: "", value: "" }], results: null });
    i = S.tabs.length - 1;
  }
  const t = S.tabs[i];
  t.paths = [...paths];
  t.results = null;
  t.view.name = `Bulk edit (${paths.length})`;
  activate(i);
}

export function openSettingsTab(section) {
  let i = S.tabs.findIndex((t) => t.kind === "settings");
  if (i < 0) {
    S.tabs.push({ kind: "settings", path: "xceef://settings", view: { name: "Settings", path: "" }, edits: new Map(), section: "appearance" });
    i = S.tabs.length - 1;
  }
  if (section) S.tabs[i].section = section;
  activate(i);
}

export function activate(i) {
  S.active = i;
  renderTabs();
  renderContent();
  const t = activeTab();
  markActive(isVirtual(t) ? undefined : t?.path);
  $(".tb-title").textContent = t ? t.view.name : "Xceef";
  syncButtons();
}

function discardOk(tabs) {
  const dirty = tabs.filter((t) => t.edits.size);
  if (!dirty.length) return true;
  return confirm(dirty.length === 1 ? `Discard unsaved edits to ${dirty[0].view.name}?` : `Discard unsaved edits in ${dirty.length} tabs?`);
}

// Close every tab for which keep(tab, index) is false. Keeps the active tab selected when it survives.
export function closeWhere(drop) {
  const doomed = S.tabs.filter((t, i) => drop(t, i));
  if (!doomed.length || !discardOk(doomed)) return;
  const current = S.tabs[S.active];
  S.tabs = S.tabs.filter((t) => !doomed.includes(t));
  const at = S.tabs.indexOf(current);
  S.active = at >= 0 ? at : Math.min(S.active, S.tabs.length - 1);
  activate(S.active);
}

export function closeTab(i) { closeWhere((_, j) => j === i); }

function tabMenu(ev, i) {
  ev.preventDefault();
  const t = S.tabs[i];
  const file = !isVirtual(t);
  showMenu(ev, [
    ["Close", () => closeTab(i)],
    S.tabs.length > 1 && ["Close Others", () => closeWhere((_, j) => j !== i)],
    i < S.tabs.length - 1 && ["Close to the Right", () => closeWhere((_, j) => j > i)],
    i > 0 && ["Close to the Left", () => closeWhere((_, j) => j < i)],
    ["Close All", () => closeWhere(() => true)],
    file && "-",
    file && ["Reload from Disk", () => reloadTab(t)],
    file && ["Copy Path", async () => (await copyText(t.path)) && toast("Path copied", "ok", 1200)],
    file && ["Copy File Name", async () => (await copyText(t.view.name)) && toast("Name copied", "ok", 1200)],
    file && [revealLabel(S.boot.platform), () => api.reveal(t.path).catch((e) => toast(String(e), "error"))],
  ]);
}

async function reloadTab(t) {
  if (t.edits.size && !confirm(`Discard unsaved edits to ${t.view.name} and reload?`)) return;
  try { await reload(t); activate(S.tabs.indexOf(t)); } catch (e) { toast(`Reload failed: ${e}`, "error", 5000); }
}

function renderTabs() {
  const box = $("#tabs");
  box.replaceChildren(
    ...S.tabs.map((t, i) =>
      h("div", { class: `tab ${i === S.active ? "active" : ""}`, role: "tab", title: isVirtual(t) ? t.view.name : t.path, onclick: () => activate(i), onauxclick: (e) => e.button === 1 && closeTab(i), oncontextmenu: (e) => tabMenu(e, i) },
        t.edits.size ? h("span", { class: "dot" }) : null,
        h("span", { class: "nm" }, t.view.name),
        h("button", { class: "x", "aria-label": "Close tab", onclick: (e) => { e.stopPropagation(); closeTab(i); } }, "×"))),
  );
}

export function syncButtons() {
  const t = activeFile();
  const set = (id, off) => { const b = $(id); if (b) b.disabled = off; };
  set("#btn-save", !t || !t.edits.size);
  set("#btn-undo", !S.undo.length);
  set("#btn-redo", !S.redo.length);
  set("#btn-export", !t && activeTab()?.kind !== "bulk");
}

function welcome() {
  const key = (k, d) => h("div", {}, h("kbd", {}, k), " ", d);
  const mod = S.boot.platform === "macos" ? "⌘" : "Ctrl+";
  return h("div", { class: "welcome" },
    h("img", { src: "/logo.png", alt: "" }),
    h("h1", {}, "Xceef"),
    h("div", { class: "sub" }, "See beyond the image"),
    h("div", { class: "cards" },
      h("div", { class: "card" }, h("b", {}, "Drop to open"), h("span", {}, "Drag photos, videos or whole folders onto the window.")),
      h("div", { class: "card" }, h("b", {}, "Edit safely"), h("span", {}, "Every file is backed up before the first save, and each save can be undone.")),
      h("div", { class: "card" }, h("b", {}, "Batch & export"), h("span", {}, "Apply edits to many files and export to JSON, CSV, Excel or text."))),
    h("div", { class: "keys" }, key(`${mod}O`, "Open file"), key(`${mod}⇧O`, "Open folder"), key(`${mod}S`, "Save"), key(`${mod}Z`, "Undo"), key(`${mod}⇧C`, "Copy metadata"), key(`${mod}E`, "Export"), key(`${mod},`, "Settings")),
    h("button", { class: "btn coffee", onclick: openCoffee }, icon("coffee"), " Buy me a coffee"));
}

export function renderContent() {
  const c = $("#content");
  const t = activeTab();
  if (!t) { c.replaceChildren(welcome()); return; }
  if (t.kind === "settings") { renderSettings(c, t); return; }
  if (t.kind === "bulk") { renderBulk(c, t); return; }
  const v = t.view;
  const groups = v.groups;
  const q = t.query.trim().toLowerCase();
  const matches = (f) => !q || f.key.toLowerCase().includes(q) || String(f.value).toLowerCase().includes(q);
  const count = (g) => g.fields.filter(matches).length;

  const head = h("div", { class: "vhead" },
    h("h2", { title: v.path }, v.name),
    h("span", { class: "badge" }, `${v.kind} · ${fmtSize(v.size)}`),
    h("span", { class: `badge ${v.writable ? "ok" : "warn"}` }, v.writable ? "editable" : "read-only (no ExifTool)"),
    v.has_backup ? h("span", { class: "badge ok" }, "backup kept") : null,
    h("span", { class: "grow" }),
    h("span", { class: "vtools" },
      h("button", { class: "btn primary", id: "btn-save", title: "Save (Cmd/Ctrl+S)" }, "Save"),
      h("button", { class: "btn", id: "btn-undo", title: "Undo last save" }, "Undo"),
      h("button", { class: "btn", id: "btn-redo", title: "Redo" }, "Redo"),
      h("button", { class: "btn", id: "btn-export", title: "Export (Cmd/Ctrl+E)" }, "Export")),
    h("input", { class: "search", type: "search", placeholder: "Filter fields", value: t.query, "aria-label": "Filter fields", oninput: (e) => { t.query = e.target.value; renderContent(); $(".search").focus(); const l = $(".search").value.length; $(".search").setSelectionRange(l, l); } }),
    v.has_backup ? h("button", { class: "btn solid", title: "Restore the original file from its backup", onclick: () => restore(t) }, "Restore original") : null,
    h("button", { class: "btn solid", onclick: () => api.reveal(v.path).catch((e) => toast(String(e), "error")) }, "Reveal"));

  const cats = h("div", { class: "cats", role: "tablist" },
    catBtn(t, ALL, "All", groups.reduce((n, g) => n + count(g), 0)),
    ...groups.map((g) => catBtn(t, g.category, g.category, count(g))),
    catBtn(t, RAW, "Raw JSON", Object.keys(v.raw).length));

  let body;
  if (t.cat === RAW) {
    body = h("pre", { class: "json" }, JSON.stringify(v.raw, null, 2));
  } else {
    const known = new Set(groups.flatMap((g) => g.fields.map((f) => f.key)));
    const fresh = [...t.edits].filter(([k, e]) => e.cat && !known.has(baseTag(k)));
    const order = groups.map((g) => g.category);
    for (const [, e] of fresh) if (!order.includes(e.cat)) order.push(e.cat);
    const rows = [];
    for (const cat of order) {
      if (t.cat !== ALL && cat !== t.cat) continue;
      const fs = (groups.find((g) => g.category === cat)?.fields ?? []).filter(matches);
      const pend = fresh.filter(([k, e]) => e.cat === cat && (!q || k.toLowerCase().includes(q)));
      if (!fs.length && !pend.length) continue;
      if (t.cat === ALL) rows.push(h("h3", { class: "cmt", style: "margin:14px 0 4px" }, cat));
      fs.forEach((f) => rows.push(fieldRow(t, f)));
      pend.forEach(([k, e]) => rows.push(newRow(t, k, e)));
    }
    if (!rows.length) rows.push(h("div", { class: "empty" }, q ? "No fields match the filter." : "No metadata found in this file."));
    if (v.writable) rows.push(addRow(t, groups));
    body = h("div", { class: "fields" }, rows);
  }
  c.replaceChildren(h("div", { class: "viewer" }, head, h("div", { class: "vbody" }, cats, body)));
  syncButtons();
}

function catBtn(t, id, label, n) {
  return h("button", { class: `cat ${t.cat === id ? "active" : ""}`, role: "tab", onclick: () => { t.cat = id; renderContent(); } }, h("span", {}, label), h("small", {}, n));
}

function fieldRow(t, f) {
  const edit = t.edits.get(f.key);
  const cur = edit ? edit.value ?? "" : f.value;
  const can = f.editable && t.view.writable;
  const multi = String(cur).length > 70 || String(cur).includes("\n");
  const input = h(multi ? "textarea" : "input", { class: `in ${multi ? "mono" : ""}`, value: cur, readOnly: !can, rows: multi ? Math.min(6, String(cur).split("\n").length + 1) : undefined, "aria-label": f.key });
  input.addEventListener("input", () => {
    if (input.value === f.value) t.edits.delete(f.key);
    else t.edits.set(f.key, { value: input.value === "" ? null : input.value, list: f.list, original: f.value });
    row.classList.toggle("dirty", t.edits.has(f.key));
    renderTabs();
    syncButtons();
  });
  const row = h("div", { class: `row ${edit ? "dirty" : ""}` }, h("label", { title: f.key }, f.key), input,
    h("button", { class: "mini", title: "Copy value", "aria-label": `Copy ${f.key}`, onclick: async () => (await copyText(input.value)) && toast("Copied", "ok", 1200) }, "⧉"));
  return row;
}

export const baseTag = (k) => k.split(":").pop();

let TAGS = null;
export async function writableTags() {
  if (!TAGS) TAGS = await api.writableTags();
  return TAGS;
}

function newRow(t, k, e) {
  const input = h("input", { class: "in", value: e.value ?? "", "aria-label": k });
  input.addEventListener("input", () => { e.value = input.value === "" ? null : input.value; syncButtons(); });
  return h("div", { class: "row dirty" }, h("label", { title: `${k} (new)` }, k), input,
    h("button", { class: "mini", title: "Discard this new tag", "aria-label": `Discard ${k}`, onclick: () => { t.edits.delete(k); renderTabs(); renderContent(); } }, "×"));
}

function addRow(t, groups) {
  const tag = h("input", { class: "in mono", placeholder: "Tag name, e.g. Artist, Copyright, Keywords", "aria-label": "New tag", list: "tag-suggest", autocomplete: "off" });
  const dl = h("datalist", { id: "tag-suggest" });
  const val = h("input", { class: "in", placeholder: "Value", "aria-label": "New value" });
  const cats = [...new Set([...S.settings.categories.map((c) => c.name), ...groups.map((g) => g.category)])];
  const sec = h("select", { class: "in sec", "aria-label": "Section for the new tag" }, ...cats.map((c) => h("option", { value: c }, c)));
  sec.value = cats.includes(t.cat) ? t.cat : (cats.find((c) => /misc/i.test(c)) ?? cats[0]);
  tag.addEventListener("input", async () => {
    const q = tag.value.trim().toLowerCase().split(":").pop();
    if (q.length < 2) { dl.replaceChildren(); return; }
    try {
      const list = await writableTags();
      const hits = list.filter((x) => x.toLowerCase().startsWith(q)).concat(list.filter((x) => !x.toLowerCase().startsWith(q) && x.toLowerCase().includes(q))).slice(0, 60);
      dl.replaceChildren(...hits.map((x) => h("option", { value: x })));
    } catch { /* suggestions are optional */ }
  });
  const add = async () => {
    const k = tag.value.trim();
    if (!k) return;
    let name = k;
    try {
      const list = await writableTags();
      const want = baseTag(k).toLowerCase();
      const hit = list.find((x) => x.toLowerCase() === want);
      if (!hit) {
        const near = list.filter((x) => x.toLowerCase().includes(want)).slice(0, 5);
        toast(`“${k}” is not a tag ExifTool can write.${near.length ? ` Did you mean ${near.join(", ")}?` : " Start typing to see valid tags such as Artist, Copyright, Keywords, ImageDescription."}`, "error", 7000);
        return;
      }
      name = k.includes(":") ? `${k.slice(0, k.lastIndexOf(":") + 1)}${hit}` : hit;
    } catch { /* tag list unavailable: let ExifTool decide */ }
    t.edits.set(name, { value: val.value === "" ? null : val.value, list: /^(keywords|subject|hierarchicalsubject)$/i.test(baseTag(name)), original: "", cat: sec.value });
    renderTabs(); renderContent(); syncButtons();
  };
  val.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const all = t.cat === ALL;
  return h("div", { class: `addrow ${all ? "" : "nosec"}` }, tag, dl, val, all ? sec : null, h("button", { class: "btn solid", onclick: add }, "Add"));
}

function toChanges(t) {
  return [...t.edits].map(([tag, e]) => ({ tag, value: e.value, list: !!e.list }));
}

async function reload(t) {
  const view = await api.read(t.path);
  t.view = view; t.edits.clear();
}

export async function saveActive() {
  const t = activeFile();
  if (!t || !t.edits.size) return;
  const after = toChanges(t);
  const known = new Set(t.view.groups.flatMap((g) => g.fields.map((f) => f.key)));
  const placed = [...t.edits].filter(([k, e]) => e.cat && e.value !== null && !known.has(baseTag(k))).map(([k, e]) => [baseTag(k), e.cat]);
  try {
    const out = await api.write(t.path, after);
    await rememberSections(placed);
    pushHistory({ items: [{ path: t.path, before: out.previous, after }] });
    await reload(t);
    activate(S.active);
    toast(out.warnings.length ? `Saved with warnings: ${out.warnings[0]}` : "Saved (backup kept)", out.warnings.length ? "info" : "ok");
  } catch (e) {
    toast(`Save failed: ${e}`, "error", 6000);
  }
}

/** Keep a new tag in the section it was added to, so it shows there the next time the file is opened. */
async function rememberSections(placed) {
  if (!placed.length) return;
  const cats = S.settings.categories.map((c) => ({ name: c.name, fields: [...c.fields] }));
  for (const [tag, cat] of placed) {
    if (cats.some((c) => c.fields.includes(tag))) continue;
    const c = cats.find((x) => x.name === cat) ?? (cats.push({ name: cat, fields: [] }), cats[cats.length - 1]);
    c.fields.push(tag);
  }
  await saveSettings({ categories: cats });
}

async function apply(entry, key) {
  for (const it of entry.items) {
    await api.write(it.path, it[key]);
    const t = S.tabs.find((x) => x.path === it.path);
    if (t) await reload(t);
  }
}

export async function undo() {
  const e = S.undo.pop();
  if (!e) return;
  try {
    await apply(e, "before");
    S.redo.push(e); if (S.redo.length > MAX_HISTORY) S.redo.shift();
    toast("Undone", "ok", 1400);
  } catch (err) { S.undo.push(e); toast(`Undo failed: ${err}`, "error", 5000); }
  emit("history"); activate(S.active);
}

export async function redo() {
  const e = S.redo.pop();
  if (!e) return;
  try {
    await apply(e, "after");
    S.undo.push(e);
    toast("Redone", "ok", 1400);
  } catch (err) { S.redo.push(e); toast(`Redo failed: ${err}`, "error", 5000); }
  emit("history"); activate(S.active);
}

async function restore(t) {
  if (!confirm(`Replace ${t.view.name} with its original backup? Your edits to this file will be lost.`)) return;
  try {
    await api.restoreBackup(t.path);
    S.undo = S.undo.filter((e) => !e.items.some((i) => i.path === t.path));
    S.redo = S.redo.filter((e) => !e.items.some((i) => i.path === t.path));
    await reload(t);
    activate(S.active);
    toast("Original restored", "ok");
  } catch (e) { toast(`Restore failed: ${e}`, "error", 6000); }
}

export async function copyMetadata() {
  const t = activeFile();
  if (!t) return;
  if (await copyText(JSON.stringify(t.view.raw, null, 2))) toast("Metadata copied as JSON", "ok");
}

export function hasUnsaved() { return S.tabs.some((t) => t.edits.size); }
