import { $, h } from "./dom.js";

// Context menu. items: [label, fn] | falsy (skipped) | "-" separator.
export function showMenu(ev, items) {
  const m = $("#menu");
  m.replaceChildren();
  for (const it of items.filter(Boolean)) {
    if (it === "-") { m.append(h("hr")); continue; }
    m.append(h("button", { role: "menuitem", onclick: () => { hideMenu(); it[1](); } }, it[0]));
  }
  m.classList.remove("hidden");
  const { innerWidth: w, innerHeight: hh } = window;
  m.style.left = `${Math.min(ev.clientX, w - m.offsetWidth - 8)}px`;
  m.style.top = `${Math.min(ev.clientY, hh - m.offsetHeight - 8)}px`;
}
export const hideMenu = () => $("#menu").classList.add("hidden");
addEventListener("click", hideMenu);
addEventListener("blur", hideMenu);
addEventListener("keydown", (e) => e.key === "Escape" && hideMenu());
