import { showMenu } from "./menu.js";
import { api } from "./api.js";
import { $, h, toast, baseName } from "./dom.js";
import { S, pushHistory } from "./state.js";
import { activate } from "./viewer.js";
import { applySettings } from "./theme.js";

export function openSheet(build) {
  const host = $("#sheet-host");
  const close = () => { host.classList.add("hidden"); host.replaceChildren(); removeEventListener("keydown", esc); };
  const esc = (e) => e.key === "Escape" && close();
  const sheet = h("div", { class: "sheet glass panel", role: "dialog", "aria-modal": "true" });
  build(sheet, close);
  host.replaceChildren(sheet);
  host.classList.remove("hidden");
  host.onmousedown = (e) => e.target === host && close();
  addEventListener("keydown", esc);
  return close;
}

const foot = (...b) => h("div", { class: "foot glass pill", style: "padding:6px" }, ...b);

export function toggle(label, hint, key) {
  const cb = h("input", { type: "checkbox", class: "switch", checked: !!S.settings[key], "aria-label": label });
  cb.addEventListener("change", () => save({ [key]: cb.checked }));
  return h("label", { class: "srow" }, h("span", {}, label, hint ? h("small", {}, hint) : null), cb);
}

export async function save(patch) {
  try {
    const r = await api.updateSettings(patch);
    applySettings(r.settings);
    S.boot.engine = r.engine;
    return r;
  } catch (e) { toast(`Could not save settings: ${e}`, "error", 5000); }
}

export const engineText = (e) => (e.source === "native" ? "ExifTool not found: files open read-only using the built-in reader. Install ExifTool or set its path to enable editing." : `Using ${e.source} ExifTool ${e.version}.`);

const EXPORT_FORMATS = [["JSON (.json)", "json"], ["CSV (.csv)", "csv"], ["Excel (.xlsx), one sheet per category", "xlsx"], ["Text (.txt)", "txt"]];

async function exportAs(paths, format) {
  try {
    const out = await api.exportMetadata(paths, format);
    if (out) toast(`Exported to ${baseName(out)}`, "ok");
  } catch (e) { toast(`Export failed: ${e}`, "error", 6000); }
}

// Ask for the format (next to the Export button when there is one), then export.
export function exportFiles(paths) {
  if (!paths.length) return;
  const b = document.querySelector("#btn-export")?.getBoundingClientRect();
  const at = b ? { clientX: b.left, clientY: b.bottom + 4 } : { clientX: window.innerWidth / 2 - 100, clientY: 120 };
  showMenu(at, EXPORT_FORMATS.map(([label, f]) => [label, () => exportAs(paths, f)]));
}

export function openAbout() {
  openSheet((sheet, close) => {
    sheet.classList.add("about");
    sheet.append(
      h("img", { src: "/logo.png", alt: "", class: "about-logo" }),
      h("h2", {}, "Xceef"),
      h("p", { class: "lead" }, `Version ${S.boot.version}`),
      h("p", { class: "cmt" }, "See beyond the image."),
      h("p", { class: "cmt" }, engineText(S.boot.engine)),
      h("button", { class: "btn primary about-ok", onclick: close }, "OK"));
  });
}
