// Tiny DOM helpers. Text is always set via textContent / properties, never innerHTML, so file metadata cannot inject markup.
export const $ = (sel, root = document) => root.querySelector(sel);

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

export function toast(message, kind = "info", ms = 3200) {
  const t = h("div", { class: `toast glass pill ${kind}`, role: "status" }, message);
  $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), ms);
  setTimeout(() => t.remove(), ms + 400);
}

export const baseName = (p) => p.split(/[\\/]/).pop() || p;
export const dirName = (p) => p.replace(/[\\/][^\\/]*$/, "") || p;

export function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 2 : 1)} ${u[i]}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for webviews that require a user gesture for the async clipboard.
    const ta = h("textarea", { value: text, style: "position:fixed;opacity:0" });
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

// Static, hard-coded SVG markup only (never built from file or user data).
const ICONS = {
  sidebar: '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="3.2"/><path d="M8 3.8v12.4"/><path class="pane" d="M4.4 6.4v7.2" stroke-width="1.4"/></svg>',
  chevron: '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 2.4 7.8 6l-3.6 3.6"/></svg>',
  gear: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/></svg>',
  file: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2.5h6l4 4v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z"/><path d="M11 2.5v4h4"/></svg>',
  folder: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5a1 1 0 0 1 1-1h4l1.6 1.8h7.4a1 1 0 0 1 1 1v7.7a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z"/></svg>',
  coffee: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5h10v4a4.5 4.5 0 0 1-4.5 4.5h-1A4.5 4.5 0 0 1 3.5 11.5z"/><path d="M13.5 8.5h1.2a2.1 2.1 0 0 1 0 4.2h-1.5"/><path d="M6.5 2.8c-.8.9.8 1.5 0 2.5M9.8 2.8c-.8.9.8 1.5 0 2.5"/></svg>',
};
export function icon(name, cls = "") {
  const s = document.createElement("span");
  s.className = `svg ${cls}`.trim();
  s.innerHTML = ICONS[name] || "";
  s.setAttribute("aria-hidden", "true");
  return s;
}
export const revealLabel = (platform) => (platform === "macos" ? "Reveal in Finder" : platform === "windows" ? "Show in Explorer" : "Show in File Manager");
