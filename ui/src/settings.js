import { api } from "./api.js";
import { h, toast, icon } from "./dom.js";
import { S, isVirtual } from "./state.js";
import { applySettings } from "./theme.js";
import { checkForUpdates } from "./update.js";
import { toggle, save, engineText, openAbout } from "./sheets.js";
import { openSettingsTab } from "./viewer.js";

export const COFFEE_URL = "https://buymeacoffee.com/ramesh.rajendran";
export const openCoffee = () => api.openUrl(COFFEE_URL).catch((e) => toast(String(e), "error"));

export const SECTIONS = [
  ["appearance", "Appearance"],
  ["general", "General"],
  ["exiftool", "ExifTool"],
  ["filetypes", "File types"],
  ["categories", "Categories"],
  ["updates", "Updates"],
  ["support", "Support"],
];

export function openSettings(section) { openSettingsTab(section); }

const pane = {
  appearance() {
    const box = h("div", { class: "themes" });
    const card = (id, label, swatch) => {
      const b = h("button", { class: "theme", "aria-pressed": S.settings.theme === id, onclick: async () => { await save({ theme: id }); paint(); } },
        h("span", { class: "sw", style: swatch ? "" : "background:linear-gradient(90deg,#e6edfd 50%,#10131f 50%)" }), h("span", { class: "lb" }, label));
      if (swatch) { const sw = b.querySelector(".sw"); sw.setAttribute("data-theme", swatch); sw.style.background = "linear-gradient(135deg,var(--bg1),var(--bg2) 55%,var(--bg3))"; }
      return b;
    };
    const paint = () => box.replaceChildren(card("system", "Match System", null), ...S.boot.themes.map((t) => card(t.id, t.label, t.id)));
    paint();
    return [h("p", { class: "lead" }, "Pick a theme, or follow the system appearance."), box];
  },
  general() {
    const mac = S.boot.platform === "macos";
    return [
      toggle(mac ? "Menu-bar mode" : "Tray mode", mac ? "Closing the window keeps Xceef running in the menu bar and hides the Dock icon." : "Closing the window keeps Xceef running in the system tray.", "trayMode"),
      toggle("Show hidden files", "In the file tree and folder scans.", "showHiddenFiles"),
      toggle("Check for updates on launch", "Contacts GitHub Releases; sends no personal data.", "checkUpdatesOnLaunch"),
      toggle("Developer tools", "Enable the web inspector and View ▸ Toggle Developer Tools.", "devTools"),
      h("div", { style: "margin-top:14px" }, h("button", { class: "btn danger", onclick: async () => {
        if (!confirm("Reset all settings to defaults?")) return;
        const r = await api.resetSettings(); applySettings(r.settings); S.boot.engine = r.engine; rerender(); toast("Settings reset", "ok");
      } }, "Reset to defaults")),
    ];
  },
  exiftool() {
    const pathIn = h("input", { class: "in mono", value: S.settings.exiftoolPath, placeholder: "Leave empty to use the bundled ExifTool", "aria-label": "ExifTool path" });
    const line = h("p", { class: "cmt" }, engineText(S.boot.engine));
    pathIn.addEventListener("change", async () => { const r = await save({ exiftoolPath: pathIn.value.trim() }); if (r) line.textContent = engineText(r.engine); });
    return [h("p", { class: "lead" }, "ExifTool reads and writes metadata. Xceef bundles one; point to your own to override."), pathIn, line];
  },
  filetypes() {
    const row = (key, label) => {
      const t = h("input", { class: "in mono", value: S.settings[key].join(", "), "aria-label": label });
      t.addEventListener("change", () => save({ [key]: t.value.split(/[,\s]+/).map((x) => x.replace(/^\./, "").toLowerCase()).filter(Boolean) }));
      return h("div", { style: "margin:8px 0" }, h("div", { class: "cmt" }, label), t);
    };
    return [row("imageExtensions", "Images"), row("videoExtensions", "Videos"), row("audioExtensions", "Audio")];
  },
  categories() {
    const cats = S.settings.categories.map((c) => ({ name: c.name, fields: [...c.fields] }));
    const box = h("div");
    const paint = () => box.replaceChildren(...cats.map((c, i) => {
      const name = h("input", { class: "in", value: c.name, "aria-label": "Category name" });
      const fields = h("textarea", { class: "in mono", value: c.fields.join(", "), "aria-label": `${c.name} fields` });
      name.oninput = () => (c.name = name.value);
      fields.oninput = () => (c.fields = fields.value.split(/[,\n]+/).map((x) => x.trim()).filter(Boolean));
      return h("div", { class: "catedit" }, name, h("div", {},
        h("button", { class: "mini", title: "Move up", onclick: () => { if (i) { [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]]; paint(); } } }, "↑"),
        h("button", { class: "mini", title: "Remove", onclick: () => { cats.splice(i, 1); paint(); } }, "×")), fields);
    }));
    paint();
    return [h("p", { class: "lead" }, "Choose which tags appear in which category. Unlisted tags go to “Misc / Warnings”."), box,
      h("div", {}, h("button", { class: "btn solid", onclick: () => { cats.push({ name: "New category", fields: [] }); paint(); } }, "Add category"), " ",
        h("button", { class: "btn primary", onclick: async () => {
          await save({ categories: cats.filter((c) => c.name.trim()) });
          for (const t of S.tabs) if (!isVirtual(t)) t.view = await api.read(t.path);
          toast("Categories saved", "ok");
        } }, "Save categories"))];
  },
  updates() {
    return [h("div", { class: "srow" }, h("span", {}, `Xceef ${S.boot.version}`, h("small", {}, "Updates are signed and installed from GitHub Releases.")),
      h("button", { class: "btn solid", onclick: () => checkForUpdates(true) }, "Check now")),
      h("div", { class: "srow" }, h("span", {}, "About Xceef", h("small", {}, "Version and engine details.")), h("button", { class: "btn solid", onclick: openAbout }, "About"))];
  },
  support() {
    return [h("p", { class: "lead" }, "Xceef is free. If it saves you time, you can support its development."),
      h("button", { class: "btn coffee", onclick: openCoffee }, icon("coffee"), " Buy me a coffee")];
  },
};

let host = null;
function rerender() { if (host) renderSettings(host, S.tabs.find((t) => t.kind === "settings")); }

export function renderSettings(container, t) {
  host = container;
  const sec = pane[t.section] ? t.section : "appearance";
  const label = SECTIONS.find(([id]) => id === sec)[1];
  const menu = h("nav", { class: "smenu", role: "tablist", "aria-label": "Settings sections" },
    ...SECTIONS.map(([id, l]) => h("button", { class: `smi ${id === sec ? "active" : ""}`, role: "tab", "aria-selected": id === sec, onclick: () => { t.section = id; renderSettings(container, t); } }, l)));
  container.replaceChildren(h("div", { class: "settings" }, menu, h("div", { class: "spane" }, h("h2", {}, label), ...pane[sec]())));
}

