// Shared mutable app state plus a tiny event bus, so modules stay decoupled.
export const S = {
  boot: null, // bootstrap payload
  settings: null,
  tabs: [], // {path, view, edits: Map<tag,{value,list,original}>, cat, query, raw}
  active: -1,
  undo: [], // {items:[{path,before,after}]}
  redo: [],
  selected: new Set(), // tree multi-selection (file paths)
  roots: [], // folders shown in the tree
};
export const MAX_HISTORY = 50;
const bus = new EventTarget();
export const on = (n, f) => bus.addEventListener(n, (e) => f(e.detail));
export const emit = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));
export const activeTab = () => S.tabs[S.active];
// The active tab only if it shows a media file (the Settings tab has no file behind it).
export const isVirtual = (t) => t?.kind === "settings" || t?.kind === "bulk";
export const activeFile = () => (isVirtual(S.tabs[S.active]) ? undefined : S.tabs[S.active]);
export function pushHistory(entry) {
  S.undo.push(entry);
  if (S.undo.length > MAX_HISTORY) S.undo.shift();
  S.redo = [];
  emit("history");
}
