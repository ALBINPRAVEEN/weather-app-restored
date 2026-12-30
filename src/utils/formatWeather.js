export function convertTemperature(value, unit = "C") {
  if (!Number.isFinite(value)) return null;
  return unit === "F" ? value * 9 / 5 + 32 : value;
}

export function formatTemperature(value, unit = "C") {
  const converted = convertTemperature(value, unit);
  return converted === null ? "—" : Math.round(converted).toString();
}

export function formatNumber(value, digits = 0) {
  if (!Number.isFinite(value)) return "—";
  const text = value.toFixed(digits);
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
}

// Display preferences set from Settings (12/24h, date style).
let hour12Preference = true;
let dateFormatPreference = "short";
export function setTimeFormat(format) { hour12Preference = format !== "24h"; }
export function setDateFormat(format) {
  dateFormatPreference = ["short", "long", "iso"].includes(format) ? format : "short";
}

export function formatLocalTime(timestamp, timeZone) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("en", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: hour12Preference,
  }).format(timestamp * 1000);
}

export function formatLocalDay(timestamp, timeZone) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("en", {
    timeZone,
    weekday: "long",
  }).format(timestamp * 1000);
}

export function formatLocalDate(timestamp, timeZone) {
  if (!Number.isFinite(timestamp)) return "—";
  if (dateFormatPreference === "iso") {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(timestamp * 1000);
  }
  return new Intl.DateTimeFormat("en", {
    timeZone,
    month: dateFormatPreference === "long" ? "long" : "short",
    day: "numeric",
    ...(dateFormatPreference === "long" ? { year: "numeric" } : {}),
  }).format(timestamp * 1000);
}

export function weatherIcon(name) {
  return `${import.meta.env.BASE_URL}weather_icons/${name}.png`;
}

/** Wind is stored in m/s (Open-Meteo wind_speed_unit=ms); convert for display. */
export const WIND_UNITS = ["km/h", "mph", "m/s"];

export function convertWind(ms, unit = "km/h") {
  if (!Number.isFinite(ms)) return null;
  if (unit === "mph") return ms * 2.23694;
  if (unit === "m/s") return ms;
  return ms * 3.6;
}

export function formatWind(ms, unit = "km/h") {
  const value = convertWind(ms, unit);
  if (value === null) return "—";
  return unit === "m/s" ? value.toFixed(1) : Math.round(value).toString();
}

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

/** Meteorological direction: degrees the wind comes FROM, clockwise from north. */
export function windDirectionLabel(degrees) {
  if (!Number.isFinite(degrees)) return null;
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS[Math.round(normalized / 22.5) % 16];
}

export function uvCategory(uv) {
  if (!Number.isFinite(uv)) return null;
  if (uv < 3) return "Low";
  if (uv < 6) return "Moderate";
  if (uv < 8) return "High";
  if (uv < 11) return "Very high";
  return "Extreme";
}

export function aqiCategory(aqi) {
  if (!Number.isFinite(aqi)) return null;
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy for sensitive groups";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very unhealthy";
  return "Hazardous";
}

export function formatVisibility(meters) {
  if (!Number.isFinite(meters)) return "—";
  if (meters >= 10000) return `${Math.round(meters / 1000)} km`;
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

export function formatPrecipitation(mm) {
  if (!Number.isFinite(mm)) return "—";
  return mm < 0.1 ? "0 mm" : `${mm.toFixed(1)} mm`;
}

/**
 * Condition family for sky, wording and scoring, from the WMO code.
 * Every Open-Meteo code maps to exactly one family; unknown/null codes
 * are "cloud" (neutral), never rain. Freezing precipitation and hail
 * are deliberately distinct from ordinary rain/snow/storm.
 * Returns: clear, cloud, fog, drizzle, rain, freezing, snow, storm, hail.
 */
export function conditionKind(code) {
  if (!Number.isFinite(code)) return "cloud";
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3) return "cloud";
  if (code === 45 || code === 48) return "fog";
  if (code === 51 || code === 53 || code === 55) return "drizzle";
  if (code === 56 || code === 57 || code === 66 || code === 67) return "freezing";
  if (code === 61 || code === 63 || code === 65 ||
      code === 80 || code === 81 || code === 82) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code === 95) return "storm";
  if (code === 96 || code === 99) return "hail";
  return "cloud";
}
export function skyKind(code) { return conditionKind(code); }

/** Short precipitation label for a code, or null when it is dry/fog. */
export function precipKindLabel(code) {
  return {
    drizzle: "Drizzle", rain: "Rain", freezing: "Freezing rain",
    snow: "Snow", storm: "Thunderstorm", hail: "Hail",
  }[conditionKind(code)] || null;
}
export const isWetCode = code =>
  ["drizzle", "rain", "freezing", "snow", "storm", "hail"].includes(conditionKind(code))
  && Number.isFinite(code);
export const isFreezingCode = code => conditionKind(code) === "freezing" || code === 48;
export const isStormCode = code => code === 95 || code === 96 || code === 99;

/** Font Awesome glyph per condition (day/night aware for clear/cloud). */
export function conditionFaIcon(code, isDay = true) {
  switch (conditionKind(code)) {
    case "clear": return isDay ? "fa-sun" : "fa-moon";
    case "fog": return "fa-smog";
    case "drizzle": return "fa-cloud-rain";
    case "rain": return "fa-cloud-showers-heavy";
    case "freezing": return "fa-icicles";
    case "snow": return "fa-snowflake";
    case "storm": return "fa-cloud-bolt";
    case "hail": return "fa-cloud-bolt";
    default: return isDay ? "fa-cloud-sun" : "fa-cloud-moon";
  }
}

/**
 * Polar day/night detection. Open-Meteo reports sunrise == sunset (local
 * midnight) in polar night, a ~24h span in polar day, and nulls in some
 * models — all three must not render as ordinary sunrise/sunset times.
 * Returns "polar-day", "polar-night", or null for a normal day.
 */
export function polarPhase(sunrise, sunset, isDay, daylightDuration) {
  if (Number.isFinite(daylightDuration)) {
    if (daylightDuration >= 86340) return "polar-day";
    if (daylightDuration <= 60) return "polar-night";
  }
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset)) {
    return isDay === 0 ? "polar-night" : isDay === 1 ? "polar-day" : null;
  }
  if (sunset - sunrise >= 86340) return "polar-day";
  if (sunset <= sunrise) return isDay === 1 ? "polar-day" : "polar-night";
  return null;
}

/** "dawn" / "dusk" within ~45 min of sunrise/sunset, otherwise null. */
export function twilightPhase(dt, sunrise, sunset) {
  if (![dt, sunrise, sunset].every(Number.isFinite) || sunset <= sunrise ||
      sunset - sunrise >= 86340) return null;
  const window = 45 * 60;
  if (Math.abs(dt - sunrise) <= window) return "dawn";
  if (Math.abs(dt - sunset) <= window) return "dusk";
  return null;
}

/** Fraction of daylight elapsed (0 at sunrise, 1 at sunset), clamped. */
export function daylightProgress(dt, sunrise, sunset) {
  if (![dt, sunrise, sunset].every(Number.isFinite) || sunset <= sunrise) return null;
  return Math.min(1, Math.max(0, (dt - sunrise) / (sunset - sunrise)));
}

export function clampPercent(value) {
  if (!Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, value));
}
