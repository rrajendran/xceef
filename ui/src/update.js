import { api, listen } from "./api.js";
import { $, h, toast } from "./dom.js";
import { S } from "./state.js";

let busy = false;
export async function checkForUpdates(manual) {
  if (busy) return;
  busy = true;
  try {
    const u = await api.checkUpdate();
    if (!u) { if (manual) toast("Xceef is up to date", "ok"); return; }
    const b = $("#update-banner");
    b.classList.remove("hidden");
    const bar = h("progress", { class: "hidden", max: 100, value: 0 });
    const go = h("button", { class: "btn primary", onclick: async () => {
      go.disabled = true; bar.classList.remove("hidden");
      try { await api.installUpdate(); } catch (e) { toast(`Update failed: ${e}`, "error", 6000); go.disabled = false; }
    } }, "Install & restart");
    b.replaceChildren(h("span", {}, `Xceef ${u.version} is available (you have ${u.current}).`), bar, go, h("button", { class: "btn", onclick: () => b.classList.add("hidden") }, "Later"));
    listen("update-progress", (e) => { const { downloaded, total } = e.payload; if (total) bar.value = Math.round((downloaded / total) * 100); });
  } catch (e) {
    if (manual) toast(`Update check failed: ${e}`, "error", 5000);
    else console.warn("update check failed", e);
  } finally { busy = false; }
}
