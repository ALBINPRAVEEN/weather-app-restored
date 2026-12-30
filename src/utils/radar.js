// Precipitation radar tile math (Web Mercator slippy tiles).
// Base map: OpenStreetMap tiles. Radar overlay: RainViewer public API.
// Both are keyless; attribution is rendered in the UI as required.

export function lonLatToTileFraction(lon, lat, zoom) {
  const scale = 2 ** zoom;
  const x = ((lon + 180) / 360) * scale;
  const latRad = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale;
  return { x, y };
}

export function osmTileUrl(z, x, y) {
  const max = 2 ** z;
  const wrappedX = ((x % max) + max) % max;
  if (y < 0 || y >= max) return null;
  return `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
}

/** RainViewer frame path -> tile URL (color scheme 2, smooth + snow). */
export function radarTileUrl(host, framePath, z, x, y) {
  if (!host || !framePath) return null;
  const max = 2 ** z;
  const wrappedX = ((x % max) + max) % max;
  if (y < 0 || y >= max) return null;
  return `${host}${framePath}/256/${z}/${wrappedX}/${y}/2/1_1.png`;
}

/** RainViewer satellite infrared tile URL. */
export function satelliteTileUrl(host, framePath, z, x, y) {
  if (!host || !framePath) return null;
  const max = 2 ** z;
  const wrappedX = ((x % max) + max) % max;
  if (y < 0 || y >= max) return null;
  return `${host}${framePath}/256/${z}/${wrappedX}/${y}/0/0_0.png`;
}

/** Normalize the RainViewer weather-maps.json response. */
export function normalizeRadarFrames(data) {
  const host = typeof data?.host === "string" && data.host.startsWith("https://")
    ? data.host : null;
  const frames = [...(data?.radar?.past || []), ...(data?.radar?.nowcast || [])]
    .filter(f => Number.isFinite(f?.time) && typeof f?.path === "string")
    .map(f => ({ time: f.time, path: f.path, forecast: false }));
  const nowcastCount = (data?.radar?.nowcast || [])
    .filter(f => Number.isFinite(f?.time) && typeof f?.path === "string").length;
  frames.forEach((frame, i) => {
    frame.forecast = i >= frames.length - nowcastCount && nowcastCount > 0;
  });
  const satellite = (data?.satellite?.infrared || [])
    .filter(f => Number.isFinite(f?.time) && typeof f?.path === "string")
    .map(f => ({ time: f.time, path: f.path, forecast: false }));
  return host && frames.length ? { host, frames, satellite } : null;
}
