import { S } from "./state.js";

const mq = matchMedia("(prefers-color-scheme: dark)");

// "system" resolves to light/dark and follows the OS live; any other id is applied as-is.
export function applySettings(settings) {
  S.settings = settings;
  const id = settings.theme === "system" ? (mq.matches ? "dark" : "light") : settings.theme;
  document.documentElement.dataset.theme = id;
  document.body.dataset.theme = id;
}
mq.addEventListener("change", () => S.settings && S.settings.theme === "system" && applySettings(S.settings));
