// Small localStorage helpers. Everything is best-effort: private mode,
// quota errors or corrupt JSON must never break the weather itself.

const PREFIX = "weather-alive:";

export function loadJSON(key, fallback) {
  try {
    const raw = globalThis.localStorage?.getItem(PREFIX + key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    globalThis.localStorage?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage unavailable/full — preferences simply won't persist.
  }
}

/**
 * One-time cleanup of data saved by the removed Explore & plan feature
 * (trip plan + climate-month cache). Best-effort, never throws.
 */
export function cleanupRemovedExploreData() {
  try {
    const store = globalThis.localStorage;
    if (!store) return;
    const doomed = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && (key === PREFIX + "trip-plan" ||
          key.startsWith(PREFIX + "climate:") ||
          key.startsWith(PREFIX + "climate2:"))) doomed.push(key);
    }
    doomed.forEach(key => store.removeItem(key));
  } catch {
    // Storage unavailable — leftover keys are harmless and ignored.
  }
}

/** Stable identity for a place, tolerant of tiny coordinate differences. */
export function placeKey(place) {
  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return "";
  return `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
}

export function isValidPlace(place) {
  return Boolean(place && typeof place.name === "string" && place.name.trim() &&
    Number.isFinite(place.lat) && Math.abs(place.lat) <= 90 &&
    Number.isFinite(place.lon) && Math.abs(place.lon) <= 180);
}

export function sanitizePlaces(list, limit = 8) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const clean = [];
  for (const place of list) {
    if (!isValidPlace(place)) continue;
    const key = placeKey(place);
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({
      name: place.name,
      country: place.country || "",
      region: place.region || "",
      countryName: place.countryName || "",
      lat: place.lat,
      lon: place.lon,
    });
    if (clean.length >= limit) break;
  }
  return clean;
}

/** Most-recent-first list with the place moved to the front, capped. */
export function upsertRecent(recents, place, limit = 6) {
  if (!isValidPlace(place)) return sanitizePlaces(recents, limit);
  return sanitizePlaces([place, ...sanitizePlaces(recents, limit)], limit);
}

/** Returns a new favorites list with the place added or removed. */
export function toggleFavorite(favorites, place, limit = 12) {
  const clean = sanitizePlaces(favorites, limit);
  if (!isValidPlace(place)) return clean;
  const key = placeKey(place);
  return clean.some(p => placeKey(p) === key)
    ? clean.filter(p => placeKey(p) !== key)
    : sanitizePlaces([place, ...clean], limit);
}

export function isFavorite(favorites, place) {
  const key = placeKey(place);
  return Boolean(key) && sanitizePlaces(favorites).some(p => placeKey(p) === key);
}
