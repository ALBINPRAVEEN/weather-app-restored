// Batch-3 extra keyless APIs. Every fetcher is non-fatal in the caller:
// a failure or empty coverage hides its card, never breaks the weather.
// All endpoints verified live for London, ON (marine also Halifax /
// Vancouver, where London correctly returns nulls and the card hides).

import { ensembleBand } from "../utils/derived.js";

const MARINE_ENDPOINT = "https://marine-api.open-meteo.com/v1/marine";
const ELEVATION_ENDPOINT = "https://api.open-meteo.com/v1/elevation";
const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const ENSEMBLE_ENDPOINT = "https://ensemble-api.open-meteo.com/v1/ensemble";
const FLOOD_ENDPOINT = "https://flood-api.open-meteo.com/v1/flood";
const ARCHIVE_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive";
const KP_ENDPOINT = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
const KP_FORECAST_ENDPOINT =
  "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";

const numeric = value => Number.isFinite(value) ? value : null;

async function getJSON(url, signal) {
  const timeout = AbortSignal.timeout(12000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(url, { signal: requestSignal });
  if (!response.ok) throw new Error(`Service unavailable (${response.status})`);
  const data = await response.json();
  if (data?.error) throw new Error(data.reason || "Service error");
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

export const COMPARISON_MODELS = [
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
  const next24 = (Array.isArray(forecast) ? forecast : [])
    .filter(row => row.observed === "predicted" || row.observed === "estimated")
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

/** Summarize one archive day payload (pure, testable). */
export function summarizeArchiveDay(data, date) {
  if (!data?.hourly?.time?.length) return null;
  const daily = data.daily || {};
  const hourlyTemps = (data.hourly.temperature_2m || []).map(numeric);
  const validTemps = hourlyTemps.filter(Number.isFinite);
  const codes = (data.hourly.weather_code || []).filter(Number.isFinite);
  // Most severe / most frequent condition code of the day.
  const codeCounts = {};
  codes.forEach(c => { codeCounts[c] = (codeCounts[c] || 0) + 1; });
  const dominantCode = codes.length
    ? Number(Object.entries(codeCounts).sort((a, b) => b[1] - a[1])[0][0]) : null;
  const maxOf = values => {
    const valid = (values || []).filter(Number.isFinite);
    return valid.length ? Math.max(...valid) : null;
  };
  return {
    date,
    max: numeric(daily.temperature_2m_max?.[0]) ??
      (validTemps.length ? Math.max(...validTemps) : null),
    min: numeric(daily.temperature_2m_min?.[0]) ??
      (validTemps.length ? Math.min(...validTemps) : null),
    mean: numeric(daily.temperature_2m_mean?.[0]) ??
      (validTemps.length
        ? Math.round(validTemps.reduce((a, b) => a + b, 0) / validTemps.length * 10) / 10
        : null),
    precipSum: numeric(daily.precipitation_sum?.[0]),
    rainSum: numeric(daily.rain_sum?.[0]),
    snowfallSum: numeric(daily.snowfall_sum?.[0]),
    windMax: numeric(daily.wind_speed_10m_max?.[0]) ?? maxOf(data.hourly.wind_speed_10m),
    gustsMax: numeric(daily.wind_gusts_10m_max?.[0]) ?? maxOf(data.hourly.wind_gusts_10m),
    code: numeric(daily.weather_code?.[0]) ?? dominantCode,
    sunrise: numeric(daily.sunrise?.[0]),
    sunset: numeric(daily.sunset?.[0]),
    timezone: data.timezone || null,
    hourlyTemps,
    hourlyCodes: (data.hourly.weather_code || []).map(numeric),
  };
}

/** One past day from the archive: detailed summary + hourly temps. */
export async function getArchiveDay(lon, lat, date, signal) {
  const data = await getJSON(`${ARCHIVE_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    start_date: date, end_date: date,
    hourly: "temperature_2m,apparent_temperature,precipitation,rain,snowfall,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,rain_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset",
    timezone: "auto", timeformat: "unixtime",
  })}`, signal);
  return summarizeArchiveDay(data, date);
}

/** Summarize one archive month payload (pure, testable). */
export function summarizeArchiveMonth(data, year, month) {
  const daily = data?.daily;
  if (!daily?.time?.length) return null;
  const mean = values => {
    const valid = (values || []).filter(Number.isFinite);
    return valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length * 10) / 10 : null;
  };
  const sum = values => {
    const valid = (values || []).filter(Number.isFinite);
    return valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) * 10) / 10 : null;
  };
  const extremeDay = (values, pick) => {
    let best = null;
    (values || []).forEach((value, i) => {
      if (!Number.isFinite(value)) return;
      if (!best || (pick === "max" ? value > best.value : value < best.value)) {
        best = { value, date: daily.time[i] };
      }
    });
    return best;
  };
  const precip = daily.precipitation_sum || [];
  const rain = daily.rain_sum || [];
  const snow = daily.snowfall_sum || [];
  const warmest = extremeDay(daily.temperature_2m_max, "max");
  const coldest = extremeDay(daily.temperature_2m_min, "min");
  const wettest = extremeDay(precip, "max");
  return {
    year, month, days: daily.time.length,
    meanTemp: mean(daily.temperature_2m_mean),
    meanHigh: mean(daily.temperature_2m_max),
    meanLow: mean(daily.temperature_2m_min),
    warmest: warmest?.value ?? null, warmestDate: warmest?.date ?? null,
    coldest: coldest?.value ?? null, coldestDate: coldest?.date ?? null,
    totalPrecip: sum(precip),
    totalRain: sum(rain),
    totalSnowfall: sum(snow),
    wetDays: precip.filter(v => Number.isFinite(v) && v >= 1).length,
    rainyDays: rain.filter(v => Number.isFinite(v) && v >= 1).length,
    snowyDays: snow.filter(v => Number.isFinite(v) && v > 0).length,
    wettestDay: wettest && wettest.value > 0 ? wettest : null,
    meanWindMax: mean(daily.wind_speed_10m_max),
  };
}

/** One calendar month from the archive, summarized (bounded: 1 request). */
export async function getArchiveMonth(lon, lat, year, month, signal) {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const data = await getJSON(`${ARCHIVE_ENDPOINT}?${params({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    start_date: `${year}-${mm}-01`, end_date: `${year}-${mm}-${lastDay}`,
    daily: "weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,rain_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max",
    timezone: "auto",
  })}`, signal);
  return summarizeArchiveMonth(data, year, month);
}
