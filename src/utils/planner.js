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
export function splitTodayTomorrow(hourly, timezone, nowDt) {
  const dayKey = dt => new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(dt * 1000);
  const hours = Array.isArray(hourly) ? hourly : [];
  if (!hours.length) return { today: [], tomorrow: [] };
  const todayKey = dayKey(Number.isFinite(nowDt) ? nowDt : hours[0].dt);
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
