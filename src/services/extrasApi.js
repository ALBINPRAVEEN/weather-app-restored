// Extra keyless APIs (marine, models, aurora, rivers). Every fetcher is non-fatal in the caller:
// a failure or empty coverage hides its card, never breaks the weather.
// All endpoints verified live for London, ON (marine also Halifax /
// Vancouver, where London correctly returns nulls and the card hides).

import { ensembleBand } from "../utils/derived.js";

const MARINE_ENDPOINT = "https://marine-api.open-meteo.com/v1/marine";
const ELEVATION_ENDPOINT = "https://api.open-meteo.com/v1/elevation";
const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const ENSEMBLE_ENDPOINT = "https://ensemble-api.open-meteo.com/v1/ensemble";
const FLOOD_ENDPOINT = "https://flood-api.open-meteo.com/v1/flood";
const KP_ENDPOINT = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
const KP_FORECAST_ENDPOINT =
  "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";

const numeric = value => Number.isFinite(value) ? value : null;

async function getJSON(url, signal) {
  const timeout = AbortSignal.timeout ? AbortSignal.timeout(12000) : null;
  const requestSignal = signal && timeout && AbortSignal.any
    ? AbortSignal.any([signal, timeout]) : (signal || timeout || undefined);
  const response = await fetch(url, { signal: requestSignal });
  if (!response.ok) throw new Error(`Service unavailable (${response.status})`);
  let data;
  try { data = await response.json(); } catch { throw new Error("Service returned an unreadable response"); }
  if (!data || typeof data !== "object" || data.error) throw new Error("Service error");
  return data;
}

const params = obj => new URLSearchParams(obj).toString();

export function normalizeMarine(data) {
  const c = data?.current;
  if (!c) return null;
  const marine = {
    waveHeight: numeric(c.wave_height),
    waveDirection: numeric(c.wave_direction),
    wavePeriod: numeric(c.wave_period),
    swellHeight: numeric(c.swell_wave_height),
    swellDirection: numeric(c.swell_wave_direction),
    swellPeriod: numeric(c.swell_wave_period),
    seaSurfaceTemp: numeric(c.sea_surface_temperature),
    currentVelocity: numeric(c.ocean_current_velocity),
    currentDirection: numeric(c.ocean_current_direction),
    seaLevel: numeric(c.sea_level_height_msl),
  };
  // Inland places return all nulls — card hides, nothing faked.
  return Object.values(marine).some(v => v !== null) ? marine : null;
}

export async function getMarine(lon, lat, signal) {
  const data = await getJSON(`${MARINE_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature,ocean_current_velocity,ocean_current_direction,sea_level_height_msl",
    timezone: "auto", timeformat: "unixtime",
  })}`, signal);
  return normalizeMarine(data);
}

export async function getElevation(lon, lat, signal) {
  const data = await getJSON(`${ELEVATION_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
  })}`, signal);
  return numeric(data?.elevation?.[0]);
}

const COMPARISON_MODELS = [
  { id: "best_match", name: "Best match" },
  { id: "gem_seamless", name: "GEM (Canada)" },
  { id: "gfs_seamless", name: "GFS (US)" },
  { id: "ecmwf_ifs025", name: "ECMWF (Europe)" },
  { id: "icon_seamless", name: "ICON (Germany)" },
];

export function normalizeModels(data, nowDt) {
  const hourly = data?.hourly;
  if (!hourly?.time?.length) return null;
  const start = Math.max(0, hourly.time.findIndex(t => t >= nowDt));
  const models = COMPARISON_MODELS.map(({ id, name }) => ({
    id, name,
    times: hourly.time.slice(start, start + 48),
    temps: (hourly[`temperature_2m_${id}`] || []).slice(start, start + 48)
      .map(numeric),
    precip: (hourly[`precipitation_${id}`] || []).slice(start, start + 48)
      .map(numeric),
  })).filter(m => m.temps.some(v => v !== null));
  return models.length >= 2 ? models : null;
}

export async function getModelComparison(lon, lat, nowDt, signal) {
  const data = await getJSON(`${FORECAST_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    hourly: "temperature_2m,precipitation",
    models: COMPARISON_MODELS.map(m => m.id).join(","),
    forecast_days: "3", timezone: "auto", timeformat: "unixtime",
  })}`, signal);
  return normalizeModels(data, nowDt);
}

export async function getEnsemble(lon, lat, nowDt, signal) {
  const data = await getJSON(`${ENSEMBLE_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    hourly: "temperature_2m", models: "gfs_seamless",
    forecast_days: "3", timezone: "auto", timeformat: "unixtime",
  })}`, signal);
  const band = ensembleBand(data?.hourly);
  if (!band) return null;
  const start = Math.max(0, band.findIndex(b => b.dt >= nowDt));
  return band.slice(start, start + 48);
}

export function normalizeKp(observed, forecast) {
  const last = Array.isArray(observed) ? observed[observed.length - 1] : null;
  const currentKp = numeric(last?.Kp ?? last?.kp);
  const nowMs = Date.now();
  const next24 = (Array.isArray(forecast) ? forecast : [])
    .filter(row => row && (row.observed === "predicted" || row.observed === "estimated") &&
      (!row.time_tag || Date.parse(row.time_tag + "Z") >= nowMs - 3 * 3600e3))
    .slice(0, 8)
    .map(row => numeric(row.kp)).filter(v => v !== null);
  if (currentKp === null && !next24.length) return null;
  return {
    currentKp,
    forecastMaxKp: next24.length ? Math.max(...next24) : null,
    updatedAt: last?.time_tag || null,
  };
}

export async function getKpIndex(signal) {
  const [observed, forecast] = await Promise.all([
    getJSON(KP_ENDPOINT, signal).catch(() => null),
    getJSON(KP_FORECAST_ENDPOINT, signal).catch(() => null),
  ]);
  return normalizeKp(observed, forecast);
}

export async function getRiverDischarge(lon, lat, signal) {
  const data = await getJSON(`${FLOOD_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    daily: "river_discharge", forecast_days: "7",
  })}`, signal);
  const days = (data?.daily?.time || []).map((date, i) => ({
    date, discharge: numeric(data.daily.river_discharge?.[i]),
  })).filter(d => d.discharge !== null);
  return days.length ? days : null;
}
