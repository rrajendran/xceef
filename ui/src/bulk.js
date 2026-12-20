// Bulk-edit view: shown in a tab when several files are selected in the explorer. The same tags are written to every file.
import { api } from "./api.js";
import { h, toast, baseName } from "./dom.js";
import { S, pushHistory } from "./state.js";
import { activate, writableTags, baseTag } from "./viewer.js";

const isList = (k) => /^(keywords|subject|hierarchicalsubject)$/i.test(baseTag(k));

/** Combine the metadata of all files: a key keeps its value only when every file has it with the same value. */
function merge(views) {
  const order = [];
  const cats = new Map(); // category -> Map<key, {value, mixed, editable, list, count}>
  views.forEach((v) => {
    for (const g of v.groups) {
      if (!cats.has(g.category)) { cats.set(g.category, new Map()); order.push(g.category); }
      const m = cats.get(g.category);
      for (const f of g.fields) {
        const e = m.get(f.key);
        if (!e) m.set(f.key, { key: f.key, value: f.value, mixed: false, editable: f.editable, list: f.list, count: 1 });
        else { e.count++; e.editable = e.editable && f.editable; if (e.value !== f.value) e.mixed = true; }
      }
    }
  });
  return order.map((c) => ({ category: c, fields: [...cats.get(c).values()].sort((a, b) => a.key.localeCompare(b.key)) }));
}

async function loadMerged(t) {
  const key = t.paths.join("\n");
  if (t.loadedFor === key) return;
  t.loadedFor = key; t.merged = null; t.initial = new Map(); t.changed = new Map();
  const views = (await Promise.all(t.paths.map((p) => api.read(p).catch(() => null)))).filter(Boolean);
  t.total = views.length;
  t.merged = merge(views);
  for (const g of t.merged) for (const f of g.fields) t.initial.set(f.key, f);
}

export function renderBulk(container, t) {
  const n = t.paths.length;
  const redraw = () => renderBulk(container, t);
  if (t.loadedFor !== t.paths.join("\n")) {
    loadMerged(t).then(() => { if (S.tabs[S.active] === t) redraw(); });
    container.replaceChildren(h("div", { class: "empty" }, `Reading metadata of ${n} files…`));
    return;
  }
  if (!t.merged) { container.replaceChildren(h("div", { class: "empty" }, `Reading metadata of ${n} files…`)); return; }

  const dl = h("datalist", { id: "bulk-tag-suggest" });
  const suggest = async (q) => {
    q = q.trim().toLowerCase().split(":").pop();
    if (q.length < 2) return dl.replaceChildren();
    try {
      const list = await writableTags();
      const hits = list.filter((x) => x.toLowerCase().startsWith(q)).concat(list.filter((x) => !x.toLowerCase().startsWith(q) && x.toLowerCase().includes(q))).slice(0, 60);
      dl.replaceChildren(...hits.map((x) => h("option", { value: x })));
    } catch { /* suggestions are optional */ }
  };

  const rows = t.rows.map((r, i) => {
    const tag = h("input", { class: "in mono", value: r.tag, placeholder: "Tag name, e.g. Copyright, Artist, Keywords", "aria-label": "Tag", list: "bulk-tag-suggest", autocomplete: "off" });
    const val = h("input", { class: "in", value: r.value, placeholder: "New value (leave empty to delete the tag)", "aria-label": "Value" });
    tag.addEventListener("input", () => { r.tag = tag.value; suggest(tag.value); syncApply(); });
    val.addEventListener("input", () => { r.value = val.value; });
    return h("div", { class: "addrow nosec bulkrow" }, tag, val,
      h("button", { class: "mini", title: "Remove this row", "aria-label": "Remove row", onclick: () => { t.rows.splice(i, 1); if (!t.rows.length) t.rows.push({ tag: "", value: "" }); redraw(); } }, "×"));
  });

  const result = h("div", { class: `list ${t.results ? "" : "hidden"}` },
    ...(t.results ?? []).map((r) => h("div", { class: r.ok ? "" : "bad" }, `${r.ok ? "✓" : "✗"} ${baseName(r.path)}${r.error ? ` — ${r.error}` : ""}`)));

  const q = (t.query ?? "").trim().toLowerCase();
  const fieldRows = [];
  for (const g of t.merged) {
    const fs = g.fields.filter((f) => !q || f.key.toLowerCase().includes(q) || (!f.mixed && f.value.toLowerCase().includes(q)));
    if (!fs.length) continue;
    fieldRows.push(h("h3", { class: "cmt", style: "margin:14px 0 4px" }, g.category));
    for (const f of fs) {
      const cur = t.changed.has(f.key) ? t.changed.get(f.key) : (f.mixed ? "" : f.value);
      const note = f.mixed ? "different values" : f.count < t.total ? `only in ${f.count} of ${t.total}` : "";
      const input = h("input", { class: "in", value: cur, readOnly: !f.editable, placeholder: f.mixed ? "(different values)" : f.count < t.total ? `(only in ${f.count} of ${t.total} files)` : "", "aria-label": f.key });
      const row = h("div", { class: `row ${t.changed.has(f.key) ? "dirty" : ""}` }, h("label", { title: note ? `${f.key} — ${note}` : f.key }, f.key), input,
        h("span", { class: "cmt", style: "min-width:0" }, ""));
      input.addEventListener("input", () => {
        const base = f.mixed || f.count < t.total ? "" : f.value;
        if (input.value === base) t.changed.delete(f.key); else t.changed.set(f.key, input.value);
        row.classList.toggle("dirty", t.changed.has(f.key));
        syncApply();
      });
      fieldRows.push(row);
    }
  }
  if (!fieldRows.length) fieldRows.push(h("div", { class: "empty" }, q ? "No fields match the filter." : "No metadata found."));
  const filter = h("input", { class: "search", type: "search", placeholder: "Filter fields", "aria-label": "Filter fields", value: t.query ?? "", oninput: (e) => { t.query = e.target.value; redraw(); const el = container.querySelector(".search"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });

  const apply = h("button", { class: "btn primary", onclick: run }, `Apply to ${n} files`);
  function syncApply() { apply.disabled = !t.changed.size && !t.rows.some((r) => r.tag.trim()); }
  syncApply();

  async function run() {
    const filled = t.rows.filter((r) => r.tag.trim());
    if (!filled.length && !t.changed.size) return toast("Nothing to change", "info", 2000);
    let list;
    try { list = await writableTags(); } catch { list = null; }
    const changes = [];
    for (const [key, value] of t.changed) {
      const f = t.initial.get(key);
      changes.push({ tag: key, value: value === "" ? null : value, list: !!f?.list });
    }
    for (const r of filled) {
      let name = r.tag.trim();
      if (list) {
        const hit = list.find((x) => x.toLowerCase() === baseTag(name).toLowerCase());
        if (!hit) {
          const near = list.filter((x) => x.toLowerCase().includes(baseTag(name).toLowerCase())).slice(0, 5);
          return toast(`“${name}” is not a tag ExifTool can write.${near.length ? ` Did you mean ${near.join(", ")}?` : ""}`, "error", 7000);
        }
        name = name.includes(":") ? `${name.slice(0, name.lastIndexOf(":") + 1)}${hit}` : hit;
      }
      changes.push({ tag: name, value: r.value === "" ? null : r.value, list: isList(name) });
    }
    const what = changes.map((c) => (c.value === null ? `delete ${c.tag}` : `${c.tag} = ${c.value}`)).join("\n");
    if (!confirm(`Write to ${n} files? Each file is backed up first and the whole batch can be undone.\n\n${what}`)) return;
    apply.disabled = true;
    try {
      const res = await api.batchWrite(t.paths, changes);
      t.results = res;
      const ok = res.filter((r) => r.ok);
      if (ok.length) {
        pushHistory({ items: ok.map((r) => ({ path: r.path, before: r.outcome.previous, after: changes })) });
        for (const r of ok) {
          const ft = S.tabs.find((x) => x.path === r.path);
          if (ft) { ft.view = await api.read(r.path); ft.edits.clear(); }
        }
      }
      toast(`${ok.length}/${res.length} files updated`, ok.length === res.length ? "ok" : "error");
    } catch (e) { toast(String(e), "error", 6000); }
    t.loadedFor = null; t.rows = [{ tag: "", value: "" }];
    activate(S.tabs.indexOf(t));
  }

  const files = h("div", { class: "bulkfiles" }, ...t.paths.map((p) => h("span", { class: "chip", title: p }, baseName(p))));

  container.replaceChildren(h("div", { class: "viewer bulk" },
    h("div", { class: "vhead" }, h("h2", {}, `Bulk edit · ${n} files`), h("span", { class: "grow" }),
      h("button", { class: "btn solid", onclick: () => { t.rows = [{ tag: "", value: "" }]; t.changed.clear(); t.results = null; redraw(); } }, "Reset"), apply),
    h("div", { class: "vbody", style: "display:block;overflow:auto;padding:16px 20px" },
      h("p", { class: "lead" }, "The same tags are written to every selected file. Originals are backed up as “.Xceef.backup” first, and the batch can be undone with Undo."),
      h("h3", { class: "cmt" }, "Selected files"), files,
      h("div", { style: "display:flex;gap:12px;align-items:center;margin-top:18px" }, h("h3", { class: "cmt", style: "margin:0" }, "Combined metadata"), h("span", { class: "grow" }), filter),
      h("p", { class: "cmt" }, "Fields with the same value in every file show that value. Fields that differ (or are missing in some files) are empty: type a value to set it on all files, or leave it alone to keep each file's own."),
      ...fieldRows,
      h("h3", { class: "cmt", style: "margin-top:18px" }, "Add new tags to all files"), dl, ...rows,
      h("button", { class: "btn solid", style: "margin-top:8px", onclick: () => { t.rows.push({ tag: "", value: "" }); redraw(); } }, "Add tag"),
      result)));
}
