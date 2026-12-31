// Planning helpers: best outdoor window, stargazing, photography light.
// All scores are coarse 0–10 guides derived transparently from the real
// hourly forecast, with the factors shown — never presented as precise.
import { moonPhase } from "./astro.js";

const clamp10 = v => Math.max(0, Math.min(10, v));

/** Outdoor comfort score for one forecast hour (0–10, higher is better). */
export function hourScore(hour) {
  if (!hour || !Number.isFinite(hour.temp)) return null;
  const feels = Number.isFinite(hour.feels_like) ? hour.feels_like : hour.temp;
  const idealDistance = feels < 14 ? 14 - feels : feels > 24 ? feels - 24 : 0;
  const precip = Number.isFinite(hour.precipProbability) ? hour.precipProbability : 0;
  const windKmh = Number.isFinite(hour.wind_speed) ? hour.wind_speed * 3.6 : 0;
  const uv = Number.isFinite(hour.uvi) ? hour.uvi : 0;
  const code = hour.weather?.[0]?.code;
  let score = 10
    - Math.min(5, idealDistance / 3.5)
    - precip / 14
    - Math.max(0, windKmh - 18) / 9
    - (uv >= 8 ? 1.5 : uv >= 6 ? 0.75 : 0)
    - (code === 96 || code === 99 ? 8
      : code === 95 ? 6
      : [48, 56, 57, 66, 67].includes(code) ? 5
      : code === 45 ? 2 : 0);
  if (Number.isFinite(hour.precipitation) && hour.precipitation >= 0.2) score -= 2;
  return Math.round(clamp10(score) * 10) / 10;
}

function windowReasons(hours) {
  const reasons = [];
  const temps = hours.map(h => h.temp).filter(Number.isFinite);
  if (temps.length) reasons.push(`${Math.round(Math.min(...temps))}–${Math.round(Math.max(...temps))}°C`);
  const maxChance = Math.max(...hours.map(h => h.precipProbability ?? 0));
  reasons.push(maxChance < 20 ? "dry" : `${Math.round(maxChance)}% precipitation chance`);
  const maxWind = Math.max(...hours.map(h => (h.wind_speed ?? 0) * 3.6));
  reasons.push(maxWind < 15 ? "light wind" : `wind to ${Math.round(maxWind)} km/h`);
  const maxUv = Math.max(...hours.map(h => h.uvi ?? 0));
  if (maxUv >= 6) reasons.push(`UV ${Math.round(maxUv)}`);
  return reasons;
}

/**
 * Best consecutive 2-hour outdoor window within a slice of hourly data.
 * `hours` should already be the candidate range (e.g. rest of today).
 */
export function bestWindow(hours) {
  const list = (Array.isArray(hours) ? hours : [])
    .filter(h => Number.isFinite(h?.temp));
  if (list.length < 2) return null;
  let best = null;
  for (let i = 0; i < list.length - 1; i += 1) {
    const pair = [list[i], list[i + 1]];
    const score = (hourScore(pair[0]) + hourScore(pair[1])) / 2;
    if (!best || score > best.score) {
      best = { start: pair[0].dt, end: pair[1].dt + 3600, score: Math.round(score * 10) / 10,
        reasons: windowReasons(pair) };
    }
  }
  return best;
}

/** Split hourly into "rest of today" and "tomorrow" by local date key. */
export function splitTodayTomorrow(hourly, timezone) {
  const dayKey = dt => new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(dt * 1000);
  const hours = Array.isArray(hourly) ? hourly : [];
  if (!hours.length) return { today: [], tomorrow: [] };
  const todayKey = dayKey(hours[0].dt);
  const today = hours.filter(h => dayKey(h.dt) === todayKey);
  const rest = hours.filter(h => dayKey(h.dt) !== todayKey);
  const tomorrowKey = rest.length ? dayKey(rest[0].dt) : null;
  const tomorrow = tomorrowKey ? rest.filter(h => dayKey(h.dt) === tomorrowKey) : [];
  return { today, tomorrow };
}

/**
 * Stargazing tonight: night hours (is_day = 0) in the next 18h scored on
 * cloud cover, moon illumination, humidity and visibility.
 */
export function stargazing(weather) {
  const hours = (weather?.hourly || []).slice(0, 18)
    .filter(h => h.is_day === 0 && Number.isFinite(h.cloud_cover));
  if (!hours.length) return null;
  const moon = moonPhase(weather.current?.dt);
  const illumination = moon ? moon.illumination / 100 : 0.5;
  const scored = hours.map(hour => {
    const humidityPenalty = Number.isFinite(hour.humidity)
      ? Math.max(0, hour.humidity - 70) / 20 : 0;
    const visibilityPenalty = Number.isFinite(hour.visibility) && hour.visibility < 10000
      ? (10000 - hour.visibility) / 5000 : 0;
    const score = clamp10(10 - hour.cloud_cover / 11 - illumination * 2.5
      - humidityPenalty - visibilityPenalty);
    return { dt: hour.dt, cloud: hour.cloud_cover, score: Math.round(score * 10) / 10 };
  });
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
  const average = scored.reduce((sum, h) => sum + h.score, 0) / scored.length;
  const score = Math.round(average);
  return {
    score,
    label: score >= 8 ? "Excellent" : score >= 6 ? "Good" : score >= 4 ? "Fair"
      : score >= 2 ? "Poor" : "Clouded out",
    bestHour: best.dt,
    bestCloud: Math.round(best.cloud),
    moonIllumination: moon?.illumination ?? null,
    moonName: moon?.name ?? null,
  };
}

/**
 * Photography light: golden hour (hour after sunrise / before sunset)
 * and blue hour (the ~30 min just outside those), labeled approximate.
 */
export function photographyLight(sunrise, sunset) {
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset) ||
      sunset <= sunrise || sunset - sunrise >= 86340) return null;
  return {
    blueMorning: { start: sunrise - 1800, end: sunrise },
    goldenMorning: { start: sunrise, end: sunrise + 3600 },
    goldenEvening: { start: sunset - 3600, end: sunset },
    blueEvening: { start: sunset, end: sunset + 1800 },
  };
}

/** Straight-line (great-circle) distance between two places, in km. */
export function haversineKm(a, b) {
  if (![a?.lat, a?.lon, b?.lat, b?.lon].every(Number.isFinite)) return null;
  const rad = deg => deg * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** UTC offset of an IANA timezone at a moment, in minutes. */
export function tzOffsetMinutes(timeZone, dtSeconds) {
  if (!timeZone || !Number.isFinite(dtSeconds)) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(dtSeconds * 1000);
    const get = type => Number(parts.find(p => p.type === type)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"),
      get("hour") % 24, get("minute"), get("second")) / 1000;
    return Math.round((asUtc - dtSeconds) / 60);
  } catch { return null; }
}

/** Human timezone difference: destination relative to origin. */
export function tzDifferenceLabel(fromTz, toTz, dtSeconds) {
  const from = tzOffsetMinutes(fromTz, dtSeconds);
  const to = tzOffsetMinutes(toTz, dtSeconds);
  if (from === null || to === null) return null;
  const diff = to - from;
  if (diff === 0) return "same timezone";
  const hours = Math.abs(diff) / 60;
  const text = Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
  return `${text} ${diff > 0 ? "ahead" : "behind"}`;
}

/** Index of the hourly entry nearest a target timestamp (or -1). */
export function nearestHourIndex(hourly, targetDt) {
  if (!Array.isArray(hourly) || !hourly.length || !Number.isFinite(targetDt)) return -1;
  let best = 0;
  hourly.forEach((hour, i) => {
    if (Math.abs(hour.dt - targetDt) < Math.abs(hourly[best].dt - targetDt)) best = i;
  });
  return best;
}

/**
 * Ranked non-overlapping 2-hour windows (best first, runner-ups at
 * least 2 hours apart so they are real alternatives).
 */
export function rankedWindows(hours, limit = 3) {
  const list = (Array.isArray(hours) ? hours : []).filter(h => Number.isFinite(h?.temp));
  const candidates = [];
  for (let i = 0; i < list.length - 1; i += 1) {
    const pair = [list[i], list[i + 1]];
    candidates.push({
      start: pair[0].dt, end: pair[1].dt + 3600,
      score: Math.round(((hourScore(pair[0]) + hourScore(pair[1])) / 2) * 10) / 10,
      reasons: windowReasons(pair),
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const candidate of candidates) {
    if (picked.every(p => Math.abs(p.start - candidate.start) >= 7200)) {
      picked.push(candidate);
      if (picked.length >= limit) break;
    }
  }
  return picked;
}

/** Per-hour commute scores with short reasons, for the mini-bars. */
export function commuteBreakdown(hours) {
  return (Array.isArray(hours) ? hours : [])
    .filter(h => Number.isFinite(h?.temp))
    .map(hour => ({
      dt: hour.dt,
      score: hourScore(hour),
      reasons: windowReasons([hour]),
      code: hour.weather?.[0]?.code ?? null,
    }));
}

/** Hazard flags for one forecast hour (empty when benign). */
export function hazardFlags(hour) {
  if (!hour) return [];
  const flags = [];
  const code = hour.weather?.[0]?.code;
  if (code === 96 || code === 99) flags.push("hail");
  else if (code === 95) flags.push("thunderstorm");
  if ([56, 57, 66, 67, 48].includes(code)) flags.push("ice / freezing precipitation");
  if ([71, 73, 75, 77, 85, 86].includes(code)) flags.push("snow");
  if ([65, 82].includes(code) ||
      (Number.isFinite(hour.precipitation) && hour.precipitation >= 7.5)) {
    flags.push("heavy rain");
  }
  if (code === 45 || code === 48 ||
      (Number.isFinite(hour.visibility) && hour.visibility < 1000)) flags.push("fog / low visibility");
  const gustsKmh = Number.isFinite(hour.wind_gusts) ? hour.wind_gusts * 3.6 : 0;
  if (gustsKmh >= 70) flags.push(`damaging gusts ${Math.round(gustsKmh)} km/h`);
  else if (gustsKmh >= 50) flags.push(`strong gusts ${Math.round(gustsKmh)} km/h`);
  const feels = Number.isFinite(hour.feels_like) ? hour.feels_like : hour.temp;
  if (Number.isFinite(feels) && feels <= -20) flags.push("dangerous wind chill");
  if (Number.isFinite(feels) && feels >= 38) flags.push("dangerous heat");
  if (Number.isFinite(hour.uvi) && hour.uvi >= 8) flags.push("very high UV");
  return flags;
}

/** Outfit/packing hint from arrival feels-like + precipitation kind. */
export function packingHint(hour) {
  if (!hour || !Number.isFinite(hour.temp)) return null;
  const feels = Number.isFinite(hour.feels_like) ? hour.feels_like : hour.temp;
  let base;
  if (feels <= -10) base = "Heavy winter coat, hat, gloves and insulated boots";
  else if (feels <= 0) base = "Warm coat, hat and gloves";
  else if (feels <= 8) base = "Proper jacket with layers underneath";
  else if (feels <= 16) base = "Light jacket or sweater";
  else if (feels <= 24) base = "T-shirt weather for most people";
  else base = "Light clothing, sunscreen and water";
  const code = hour.weather?.[0]?.code;
  const chance = Number.isFinite(hour.precipProbability) ? hour.precipProbability : 0;
  if ([71, 73, 75, 77, 85, 86].includes(code)) base += "; waterproof boots for snow";
  else if ([56, 57, 66, 67, 48].includes(code)) base += "; grippy footwear — ice likely";
  else if (chance >= 50) base += "; pack a rain jacket or umbrella";
  else if (chance >= 30) base += "; a compact umbrella is worth it";
  if (Number.isFinite(hour.uvi) && hour.uvi >= 6) base += "; sunscreen for UV " + Math.round(hour.uvi);
  return base + ".";
}

/**
 * Best flexible departure: try shifting departure by whole hours
 * (-3h..+6h, never into the past) and score departure+arrival hours.
 * Returns null when the chosen time is already best.
 */
export function bestDepartureShift({ fromHourly, destHourly, departureDt, travelSeconds, nowDt }) {
  if (!fromHourly?.length || !destHourly?.length) return null;
  const scoreAt = shiftHours => {
    const dep = nearestHourIndex(fromHourly, departureDt + shiftHours * 3600);
    const arr = nearestHourIndex(destHourly, departureDt + shiftHours * 3600 + travelSeconds);
    if (dep < 0 || arr < 0) return null;
    const depScore = hourScore(fromHourly[dep]);
    const arrScore = hourScore(destHourly[arr]);
    if (depScore === null || arrScore === null) return null;
    return Math.round(((depScore + arrScore) / 2) * 10) / 10;
  };
  const chosen = scoreAt(0);
  if (chosen === null) return null;
  let best = null;
  for (let shift = -3; shift <= 6; shift += 1) {
    if (shift === 0) continue;
    if (Number.isFinite(nowDt) && departureDt + shift * 3600 < nowDt - 1800) continue;
    const score = scoreAt(shift);
    if (score !== null && score > chosen && (!best || score > best.score)) {
      best = { shiftHours: shift, score, chosenScore: chosen };
    }
  }
  return best;
}
