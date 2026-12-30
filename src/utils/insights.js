import { conditionKind, formatLocalTime, formatTemperature, formatWind, isWetCode, polarPhase, precipKindLabel, uvCategory } from "./formatWeather.js";

// "Today at a glance": plain-language lines derived ONLY from the real
// Open-Meteo forecast already on screen. These are forecast insights,
// never official alerts — the UI labels them that way.

const hourCode = hour => hour?.weather?.[0]?.code;
const isWet = hour =>
  isWetCode(hourCode(hour)) ||
  (Number.isFinite(hour.precipProbability) && hour.precipProbability >= 50) ||
  (Number.isFinite(hour.precipitation) && hour.precipitation >= 0.2);
// Exact label for the hour's condition (Hail / Freezing rain / Snow /
// Thunderstorm / Drizzle / Rain) — never collapsed to generic "Rain".
const wetLabel = hour => precipKindLabel(hourCode(hour)) ||
  (Number.isFinite(hour?.snowfall) && hour.snowfall > 0 ? "Snow" : "Rain");

export function buildInsights(weather, { unit = "C", windUnit = "km/h" } = {}) {
  if (!weather?.current || !weather.hourly?.length) return null;
  const { current, hourly, daily, timezone } = weather;
  const next24 = hourly.slice(0, 24);
  const lines = [];

  // Hazardous current condition first — it must headline, not hide
  // behind a generic precipitation line.
  const currentKind = conditionKind(current.weather?.[0]?.code);
  if (currentKind === "hail") {
    lines.push("Thunderstorm with hail right now — stay indoors, away from windows, until it passes.");
  } else if (currentKind === "storm") {
    lines.push("Thunderstorm right now — stay indoors and away from open water and tall trees until it passes.");
  } else if (currentKind === "freezing" || current.weather?.[0]?.code === 48) {
    lines.push("Freezing precipitation — expect ice on roads, pavements and windscreens; travel carefully.");
  } else if (currentKind === "fog") {
    lines.push(Number.isFinite(current.visibility) && current.visibility < 1000
      ? "Fog with poor visibility — slow down, use fog lights, leave extra space."
      : "Foggy conditions — take care driving and cycling.");
  }

  // Next precipitation start / clearing.
  const currentlyWet = isWet(next24[0]) ||
    (Number.isFinite(current.precipitation) && current.precipitation >= 0.2);
  if (currentlyWet) {
    const clearIndex = next24.findIndex((h, i) => i > 0 && !isWet(h) &&
      (i + 1 >= next24.length || !isWet(next24[i + 1])));
    lines.push(clearIndex > 0
      ? `${wetLabel(next24[0])} should ease around ${formatLocalTime(next24[clearIndex].dt, timezone)}.`
      : `${wetLabel(next24[0])} looks set to continue through the next 24 hours.`);
  } else {
    const wetIndex = next24.findIndex(isWet);
    if (wetIndex >= 0) {
      const hour = next24[wetIndex];
      const chance = Number.isFinite(hour.precipProbability)
        ? ` (${Math.round(hour.precipProbability)}% chance)` : "";
      lines.push(`${wetLabel(hour)} likely from around ${formatLocalTime(hour.dt, timezone)}${chance}.`);
    } else {
      const maxChance = Math.max(...next24.map(h => h.precipProbability ?? 0));
      lines.push(maxChance >= 20
        ? `Mostly dry for the next 24 hours, with up to a ${Math.round(maxChance)}% chance of precipitation.`
        : "Dry for the next 24 hours — no meaningful precipitation expected.");
    }
  }

  // Temperature swing today.
  const today = daily?.[0];
  if (today && Number.isFinite(today.temp?.max) && Number.isFinite(today.temp?.min)) {
    const swing = today.temp.max - today.temp.min;
    const swingText = unit === "F" ? `${Math.round(swing * 9 / 5)}°F` : `${Math.round(swing)}°C`;
    lines.push(`High ${formatTemperature(today.temp.max, unit)}°${unit}, low ${formatTemperature(today.temp.min, unit)}°${unit} — a ${swingText} swing today.`);
  }

  // Gusts in the next 24h.
  const maxGust = Math.max(...next24.map(h => h.wind_gusts ?? -Infinity),
    current.wind_gusts ?? -Infinity);
  if (Number.isFinite(maxGust) && maxGust >= 11) { // ~40 km/h
    lines.push(`Gusts up to ${formatWind(maxGust, windUnit)} ${windUnit} in the next 24 hours — hold onto hats and bins.`);
  }

  // UV today.
  const uvMax = Number.isFinite(today?.uv_max) ? today.uv_max : current.uvi;
  if (Number.isFinite(uvMax) && uvMax >= 6) {
    lines.push(`UV peaks at ${uvMax.toFixed(0)} (${uvCategory(uvMax)}) today — sunscreen is worth it.`);
  }

  // Practical wear / commute line from feels-like + precipitation.
  const feels = Number.isFinite(current.feels_like) ? current.feels_like : current.temp;
  const wetSoon = next24.slice(0, 6).some(isWet);
  let wear;
  if (feels <= -10) wear = "Bundle up properly — heavy coat, hat and gloves weather.";
  else if (feels <= 0) wear = "Warm coat, hat and gloves for the commute.";
  else if (feels <= 8) wear = "A proper jacket today; layers underneath help.";
  else if (feels <= 16) wear = "Light jacket or sweater should do it.";
  else if (feels <= 24) wear = "T-shirt weather for most people.";
  else wear = "Hot out there — light clothing and water.";
  if (wetSoon) {
    const kind = conditionKind(hourCode(next24.find(isWet) || next24[0]));
    wear += kind === "snow" ? " Waterproof boots are a good call."
      : kind === "freezing" ? " Watch for ice underfoot — grippy footwear."
      : kind === "hail" || kind === "storm" ? " Plan to be indoors while it passes."
      : kind === "drizzle" ? " A light rain shell is enough."
      : " Take an umbrella or rain shell.";
  }
  lines.push(wear);

  return { headline: lines[0], lines: lines.slice(1) };
}

export function shareSummary(weather, location, { unit = "C", windUnit = "km/h" } = {}) {
  if (!weather?.current || !location) return "";
  const { current, daily, timezone } = weather;
  const place = [location.name, location.country].filter(Boolean).join(", ");
  const feelsText = Number.isFinite(current.feels_like)
    ? ` (feels ${formatTemperature(current.feels_like, unit)}°${unit})` : "";
  const parts = [
    `${place}: ${formatTemperature(current.temp, unit)}°${unit}${feelsText}, ${current.weather[0].description}.`,
  ];
  const today = daily?.[0];
  if (today && Number.isFinite(today.temp?.max)) {
    parts.push(`High ${formatTemperature(today.temp.max, unit)}° / low ${formatTemperature(today.temp.min, unit)}°.`);
  }
  if (Number.isFinite(today?.precip_probability_max)) {
    parts.push(`Precipitation chance up to ${Math.round(today.precip_probability_max)}% today.`);
  }
  if (Number.isFinite(current.wind_speed)) {
    parts.push(`Wind ${formatWind(current.wind_speed, windUnit)} ${windUnit}.`);
  }
  const polar = polarPhase(current.sunrise, current.sunset, current.is_day,
    daily?.[0]?.daylight_duration);
  parts.push(polar === "polar-day"
    ? "Polar day — the sun stays up today. Forecast via Open-Meteo."
    : polar === "polar-night"
      ? "Polar night — no sunrise today. Forecast via Open-Meteo."
      : Number.isFinite(current.sunset)
        ? `Sunset ${formatLocalTime(current.sunset, timezone)}. Forecast via Open-Meteo.`
        : "Forecast via Open-Meteo.");
  return parts.join(" ");
}
