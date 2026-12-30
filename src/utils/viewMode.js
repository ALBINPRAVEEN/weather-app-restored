// Master view-mode switch: "simple" is the clean original dashboard
// (search, current, hourly, highlights, week, units, footer); "all"
// shows every module from every batch. Extras are hidden, never
// deleted, and extra API calls are skipped in Simple for speed.
// Module-level show/hide customization composes under this switch.

export const VIEW_MODES = ["simple", "all"];

// Modules visible in Simple mode. Everything else is All-only.
export const SIMPLE_MODULES = new Set([
  "search", "current", "hourly", "highlights", "week", "units", "footer",
  "refresh", "settings", "viewToggle",
]);

export function resolveViewMode({ deepLinkView, savedView } = {}) {
  if (VIEW_MODES.includes(deepLinkView)) return deepLinkView;
  if (VIEW_MODES.includes(savedView)) return savedView;
  return "simple"; // clean first visit; one tap flips to Everything
}

export function isModuleVisible(viewMode, moduleName) {
  if (viewMode === "all") return true;
  return SIMPLE_MODULES.has(moduleName);
}
