// World clock rows: current place first, then favorites, then a
// preset set of world cities — so the section is never an empty
// dead state. Times use real IANA timezones via Intl; no faking.

export const WORLD_CLOCK_PRESETS = [
  { name: "Toronto", country: "Canada", lat: 43.6532, lon: -79.3832, timezone: "America/Toronto" },
  { name: "New York", country: "United States", lat: 40.7128, lon: -74.006, timezone: "America/New_York" },
  { name: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278, timezone: "Europe/London" },
  { name: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, timezone: "Asia/Dubai" },
  { name: "Kochi", country: "India", lat: 9.9312, lon: 76.2673, timezone: "Asia/Kolkata" },
  { name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198, timezone: "Asia/Singapore" },
  { name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, timezone: "Asia/Tokyo" },
  { name: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093, timezone: "Australia/Sydney" },
];

const norm = value => String(value || "").trim().toLowerCase();

/** Same place? Match by name+country, or near-identical coordinates. */
export function samePlace(a, b) {
  if (!a || !b) return false;
  if (norm(a.name) && norm(a.name) === norm(b.name) &&
      norm(a.country) === norm(b.country)) return true;
  return Number.isFinite(a.lat) && Number.isFinite(b.lat) &&
    Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lon - b.lon) < 0.05;
}

/**
 * Ordered, deduped rows: current, favorites, user-added cities,
 * presets (minus user-hidden ones).
 * Each row: { place, timezone|null, kind }.
 * Favorites/current/custom may lack a timezone until weather loads;
 * the component fills it from the fetched forecast.
 */
export function buildWorldClockRows({ current = null, favorites = [],
  custom = [], presets = WORLD_CLOCK_PRESETS, hidden = [], limit = 16 } = {}) {
  const rows = [];
  const add = (place, kind) => {
    if (!place || rows.length >= limit) return;
    if (rows.some(row => samePlace(row.place, place))) return;
    rows.push({ place, timezone: place.timezone || null, kind });
  };
  add(current, "current");
  (favorites || []).forEach(place => add(place, "favorite"));
  (custom || []).forEach(place => add(place, "custom"));
  (presets || [])
    .filter(place => !(hidden || []).some(h => samePlace(h, place)))
    .forEach(place => add(place, "preset"));
  return rows;
}

/** Validate a persisted user-added city list (keeps timezone). */
export function sanitizeClockCities(list, limit = 12) {
  if (!Array.isArray(list)) return [];
  const clean = [];
  for (const place of list) {
    if (!place || typeof place.name !== "string" || !place.name.trim() ||
        !Number.isFinite(place.lat) || Math.abs(place.lat) > 90 ||
        !Number.isFinite(place.lon) || Math.abs(place.lon) > 180) continue;
    if (clean.some(p => samePlace(p, place))) continue;
    clean.push({
      name: place.name, country: place.country || "",
      countryName: place.countryName || "", region: place.region || "",
      lat: place.lat, lon: place.lon,
      ...(typeof place.timezone === "string" && place.timezone
        ? { timezone: place.timezone } : {}),
    });
    if (clean.length >= limit) break;
  }
  return clean;
}

/** Add a city (deduped, capped). Returns a new list. */
export function addClockCity(list, place, limit = 12) {
  return sanitizeClockCities([...sanitizeClockCities(list, limit), place], limit);
}

/** Remove a city by identity. Returns a new list. */
export function removeClockCity(list, place) {
  return sanitizeClockCities(list).filter(p => !samePlace(p, place));
}

/** Live local time in an IANA zone, honoring the 12/24h setting. */
export function formatWorldTime(nowMs, timezone, timeFormat = "12h") {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat("en", {
      timeZone: timezone, hour: "numeric", minute: "2-digit",
      hour12: timeFormat !== "24h",
    }).format(nowMs);
  } catch { return null; }
}

/** Short weekday/date in zone, e.g. "Thu, Jan 1" — shows day offset. */
export function formatWorldDate(nowMs, timezone) {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat("en", {
      timeZone: timezone, weekday: "short", month: "short", day: "numeric",
    }).format(nowMs);
  } catch { return null; }
}
