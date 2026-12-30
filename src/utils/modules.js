// Module layout customization: show/hide + reorder, persisted, with
// presets. The Simple/All view toggle remains the master switch —
// in Simple only SIMPLE_MODULES render regardless of this layout.

export const MODULES = [
  { id: "insights", label: "Today at a glance" },
  { id: "nowcast", label: "Rain nowcast" },
  { id: "hourly", label: "Hourly forecast" },
  { id: "chart", label: "24h chart" },
  { id: "scrubber", label: "Time scrubber" },
  { id: "highlights", label: "Today's highlights" },
  { id: "activity", label: "Activity scores" },
  { id: "week", label: "Week outlook" },
  { id: "radar", label: "Precipitation radar" },
  { id: "planner", label: "Plan ahead" },
  { id: "atmosphere", label: "Atmosphere, earth & space" },
  { id: "models", label: "Forecast models" },
  { id: "calculators", label: "Scores & calculators" },
  { id: "explore", label: "Explore & plan" },
  { id: "worldclock", label: "World clock (favorites)" },
  { id: "compare", label: "Compare saved places" },
];

export const DEFAULT_ORDER = MODULES.map(m => m.id);
const KNOWN = new Set(DEFAULT_ORDER);

export const LAYOUT_PRESETS = {
  everything: { label: "Everything", hidden: [] },
  essentials: {
    label: "Essentials",
    hidden: DEFAULT_ORDER.filter(id =>
      !["insights", "hourly", "highlights", "week"].includes(id)),
  },
  outdoors: {
    label: "Outdoors",
    hidden: DEFAULT_ORDER.filter(id =>
      !["insights", "nowcast", "hourly", "activity", "radar", "planner", "week"].includes(id)),
  },
  datanerd: {
    label: "Data nerd",
    hidden: DEFAULT_ORDER.filter(id =>
      !["chart", "highlights", "atmosphere", "models", "calculators", "week"].includes(id)),
  },
};

/** Sanitize a saved layout: known ids only, deduped, missing appended. */
export function sanitizeLayout(saved) {
  const order = [];
  for (const id of Array.isArray(saved?.order) ? saved.order : []) {
    if (KNOWN.has(id) && !order.includes(id)) order.push(id);
  }
  for (const id of DEFAULT_ORDER) if (!order.includes(id)) order.push(id);
  const hidden = (Array.isArray(saved?.hidden) ? saved.hidden : [])
    .filter(id => KNOWN.has(id));
  return { order, hidden: [...new Set(hidden)] };
}

export function moveModule(layout, id, direction) {
  const { order, hidden } = sanitizeLayout(layout);
  const index = order.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= order.length) return { order, hidden };
  [order[index], order[target]] = [order[target], order[index]];
  return { order, hidden };
}

export function toggleModule(layout, id) {
  const { order, hidden } = sanitizeLayout(layout);
  return {
    order,
    hidden: hidden.includes(id) ? hidden.filter(h => h !== id) : [...hidden, id],
  };
}

export function applyPreset(name) {
  const preset = LAYOUT_PRESETS[name];
  if (!preset) return sanitizeLayout(null);
  return { order: [...DEFAULT_ORDER], hidden: [...preset.hidden] };
}
