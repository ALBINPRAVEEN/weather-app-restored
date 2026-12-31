// Precipitation radar tile math (Web Mercator slippy tiles).
// Base map: Esri World Gray Canvas (light/dark + reference labels).
// NOT the OSM volunteer tile servers: OSM's volunteer tile servers block app
// use (403 "Access blocked" tiles, seen live 2026-12-31), and CARTO
// basemaps now require an API key. Esri Canvas is keyless with
// mandatory attribution, rendered in the UI. Note Esri tile order is
// {z}/{y}/{x} (row before column), the reverse of OSM.
// Radar overlay: RainViewer public API.

export function lonLatToTileFraction(lon, lat, zoom) {
  const scale = 2 ** zoom;
  const x = ((lon + 180) / 360) * scale;
  const latRad = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale;
  return { x, y };
}

export const BASEMAP_ATTRIBUTION =
  "Tiles © Esri — Source: Esri, HERE, Garmin, © OpenStreetMap contributors";

/** Esri World Gray Canvas base tile (or its reference-labels overlay). */
export function baseTileUrl(z, x, y, { dark = false, labels = false } = {}) {
  const max = 2 ** z;
  const wrappedX = ((x % max) + max) % max;
  if (y < 0 || y >= max) return null;
  const service = `Canvas/World_${dark ? "Dark" : "Light"}_Gray_${labels ? "Reference" : "Base"}`;
  return `https://server.arcgisonline.com/ArcGIS/rest/services/${service}/MapServer/tile/${z}/${y}/${wrappedX}`;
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

/**
 * Tile grid that FULLY covers a container of width×height px, centered
 * on lon/lat. The old fixed 5×5 grid (1280px) left a blank strip on
 * wide cards. Returns tiles with pixel left/top; tileSize is the
 * DISPLAY size (256, or scaled up when a source's max zoom is below
 * the map zoom). Y is clamped to valid rows (poles have no tiles).
 */
export function tileGrid({ width, height, lon, lat, zoom, tileSize = 256 }) {
  const w = Math.max(1, width || 0);
  const h = Math.max(1, height || 0);
  const frac = lonLatToTileFraction(lon, lat, zoom);
  const max = 2 ** zoom;
  const txMin = Math.floor(frac.x - w / 2 / tileSize);
  const txMax = Math.floor(frac.x + w / 2 / tileSize);
  const tyMin = Math.max(0, Math.floor(frac.y - h / 2 / tileSize));
  const tyMax = Math.min(max - 1, Math.floor(frac.y + h / 2 / tileSize));
  const tiles = [];
  for (let ty = tyMin; ty <= tyMax; ty += 1) {
    for (let tx = txMin; tx <= txMax; tx += 1) {
      tiles.push({
        tx, ty,
        left: w / 2 + (tx - frac.x) * tileSize,
        top: h / 2 + (ty - frac.y) * tileSize,
        size: tileSize,
      });
    }
  }
  return tiles;
}

// --- Satellite: NASA GIBS (keyless). RainViewer's satellite infrared
// feed returns zero frames, so it cannot be the satellite source.
// Americas: GOES-East GeoColor, hourly frames (10-min cadence source,
// max zoom 7). Everywhere else: VIIRS NOAA-20 true color, daily
// frames (max zoom 9), labeled with the imagery date — never "live".
export const SATELLITE_ATTRIBUTION = "Satellite © NASA GIBS";

export function satelliteSourceFor(lon, nowMs = Date.now()) {
  if (Number.isFinite(lon) && lon >= -170 && lon <= -25) {
    const endHour = Math.floor(nowMs / 3600000) * 3600 - 3600; // 1h latency buffer
    const frames = Array.from({ length: 13 }, (_, i) => {
      const time = endHour - (12 - i) * 3600;
      return { time, stamp: new Date(time * 1000).toISOString().replace(/\.\d{3}Z$/, "Z") };
    });
    return {
      kind: "goes", layer: "GOES-East_ABI_GeoColor",
      tileMatrixSet: "GoogleMapsCompatible_Level7", maxZoom: 7,
      format: "png", frames,
      label: "GOES-East GeoColor (hourly)",
    };
  }
  const todayUtc = Math.floor(nowMs / 86400000) * 86400;
  const frames = Array.from({ length: 7 }, (_, i) => {
    const time = todayUtc - (7 - i) * 86400; // ends yesterday UTC (complete day)
    return { time, stamp: new Date(time * 1000).toISOString().slice(0, 10) };
  });
  return {
    kind: "viirs", layer: "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
    tileMatrixSet: "GoogleMapsCompatible_Level9", maxZoom: 9,
    format: "jpg", frames,
    label: "VIIRS NOAA-20 true color (daily)",
  };
}

/** NASA GIBS WMTS tile URL. Note GIBS order is {z}/{y}/{x}. */
export function gibsSatelliteTileUrl(source, frame, z, x, y) {
  if (!source || !frame?.stamp || z > source.maxZoom) return null;
  const max = 2 ** z;
  const wrappedX = ((x % max) + max) % max;
  if (y < 0 || y >= max) return null;
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${source.layer}` +
    `/default/${frame.stamp}/${source.tileMatrixSet}/${z}/${y}/${wrappedX}.${source.format}`;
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
