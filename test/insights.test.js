import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInsights, shareSummary } from "../src/utils/insights.js";
import { activityScores } from "../src/utils/scores.js";
import { goldenHours, moonPhase } from "../src/utils/astro.js";
import { summarizeNowcast } from "../src/utils/nowcast.js";
import {
  aqiCategory, daylightProgress, formatVisibility, formatWind, conditionKind,
  twilightPhase, uvCategory, windDirectionLabel,
} from "../src/utils/formatWeather.js";
import {
  isFavorite, sanitizePlaces, toggleFavorite, upsertRecent,
} from "../src/utils/storage.js";

const t = 1798471800;
function hour(offset, overrides = {}) {
  return {
    dt: t + offset * 3600, temp: 10, feels_like: 9, precipProbability: 0,
    precipitation: 0, wind_speed: 3, wind_gusts: 5, uvi: 1,
    weather: [{ icon: "01d", description: "clear sky", code: 0 }],
    ...overrides,
  };
}
const baseWeather = {
  timezone: "America/Toronto",
  current: {
    dt: t, temp: 10, feels_like: 9, humidity: 50, wind_speed: 3, wind_gusts: 5,
    precipitation: 0, uvi: 1, visibility: 20000, sunrise: t - 3600, sunset: t + 3600,
    is_day: 1, weather: [{ icon: "01d", description: "clear sky", code: 0 }],
  },
  hourly: Array.from({ length: 24 }, (_, i) => hour(i)),
  daily: [{ dt: t, temp: { max: 15, min: 5 }, precip_probability_max: 10, uv_max: 2,
    weather: [{ icon: "01d", description: "clear sky", code: 0 }] }],
};

test("insights report dry conditions, swing and wear from real values", () => {
  const insights = buildInsights(baseWeather, { unit: "C", windUnit: "km/h" });
  assert.match(insights.headline, /Dry for the next 24 hours/);
  assert.ok(insights.lines.some(l => /High 15°C, low 5°C — a 10°C swing/.test(l)));
  assert.ok(insights.lines.some(l => /Light jacket/.test(l)));
});

test("insights call out incoming rain, gusts and UV", () => {
  const weather = structuredClone(baseWeather);
  weather.hourly[3] = hour(3, { precipProbability: 80, precipitation: 1,
    weather: [{ icon: "10d", description: "light rain", code: 61 }] });
  weather.hourly[2].wind_gusts = 16;
  weather.daily[0].uv_max = 8;
  const insights = buildInsights(weather, {});
  assert.match(insights.headline, /Rain likely from around/);
  assert.match(insights.headline, /80% chance/);
  assert.ok(insights.lines.some(l => /Gusts up to 58 km\/h/.test(l)));
  assert.ok(insights.lines.some(l => /UV peaks at 8 \(Very high\)/.test(l)));
  assert.ok(insights.lines.some(l => /umbrella/.test(l)));
});

test("share summary contains place, temp and sunset", () => {
  const text = shareSummary(baseWeather, { name: "London", country: "CA" }, {});
  assert.match(text, /London, CA: 10°C/);
  assert.match(text, /High 15° \/ low 5°/);
  assert.match(text, /Open-Meteo/);
});

test("activity scores are bounded and explain their factors", () => {
  const scores = activityScores(baseWeather);
  assert.equal(scores.length, 4);
  for (const score of scores) {
    assert.ok(score.score >= 0 && score.score <= 10);
    assert.ok(score.factors.length >= 2);
  }
  const storm = structuredClone(baseWeather);
  storm.current.weather = [{ icon: "11d", description: "thunderstorm", code: 95 }];
  storm.current.precipitation = 5;
  storm.hourly = storm.hourly.map(h => ({ ...h, precipProbability: 95 }));
  const stormScores = activityScores(storm);
  assert.ok(stormScores.every(s => s.score < scores.find(o => o.name === s.name).score));
});

test("moon phase is sane around known new and full moons", () => {
  const newMoon = moonPhase(Date.UTC(2000, 0, 6, 18, 14) / 1000);
  assert.equal(newMoon.name, "New moon");
  assert.ok(newMoon.illumination <= 2);
  const fullMoon = moonPhase(Date.UTC(2000, 0, 21, 4, 40) / 1000);
  assert.equal(fullMoon.name, "Full moon");
  assert.ok(fullMoon.illumination >= 95);
  assert.equal(moonPhase(null), null);
});

test("golden hours bracket sunrise and sunset", () => {
  const golden = goldenHours(1000, 50000);
  assert.deepEqual(golden.morning, { start: 1000, end: 4600 });
  assert.deepEqual(golden.evening, { start: 46400, end: 50000 });
  assert.equal(goldenHours(1000, 1000), null); // polar night
  assert.equal(goldenHours(0, 90000), null); // polar day
  assert.equal(goldenHours(null, 5), null);
});

test("nowcast summary covers dry, starting and ongoing precipitation", () => {
  const slot = (i, precipitation, snowfall = 0) =>
    ({ dt: t + i * 900, precipitation, rain: precipitation, snowfall });
  assert.equal(summarizeNowcast([], "America/Toronto"), null);
  assert.match(summarizeNowcast([slot(0, 0), slot(1, 0)], "America/Toronto").summary,
    /No rain expected/);
  const starting = summarizeNowcast([slot(0, 0), slot(1, 0), slot(2, 0.4)], "America/Toronto");
  assert.match(starting.summary, /Rain starting around/);
  assert.equal(starting.startsAt, t + 1800);
  const easing = summarizeNowcast([slot(0, 0.5), slot(1, 0.3), slot(2, 0)], "America/Toronto");
  assert.match(easing.summary, /Rain now, easing around/);
  const snow = summarizeNowcast([slot(0, 0), slot(1, 0.3, 0.2)], "America/Toronto");
  assert.match(snow.summary, /Snow starting/);
});

test("format helpers: wind, compass, categories, sky, twilight", () => {
  assert.equal(formatWind(10, "km/h"), "36");
  assert.equal(formatWind(10, "mph"), "22");
  assert.equal(formatWind(4.87, "m/s"), "4.9");
  assert.equal(formatWind(null), "—");
  assert.equal(windDirectionLabel(0), "N");
  assert.equal(windDirectionLabel(270), "W");
  assert.equal(windDirectionLabel(359), "N");
  assert.equal(uvCategory(2), "Low");
  assert.equal(uvCategory(7), "High");
  assert.equal(aqiCategory(42), "Good");
  assert.equal(aqiCategory(160), "Unhealthy");
  assert.equal(formatVisibility(12000), "12 km");
  assert.equal(formatVisibility(800), "800 m");
  assert.equal(conditionKind(0), "clear");
  assert.equal(conditionKind(61), "rain");
  assert.equal(conditionKind(73), "snow");
  assert.equal(conditionKind(95), "storm");
  assert.equal(conditionKind(45), "fog");
  assert.equal(twilightPhase(1000, 1200, 50000), "dawn");
  assert.equal(twilightPhase(49000, 1200, 50000), "dusk");
  assert.equal(twilightPhase(20000, 1200, 50000), null);
  assert.equal(daylightProgress(500, 0, 1000), 0.5);
  assert.equal(daylightProgress(2000, 0, 1000), 1);
});

test("saved places: recents dedupe, favorites toggle, junk is dropped", () => {
  const london = { name: "London", country: "CA", lat: 42.98, lon: -81.25 };
  const toronto = { name: "Toronto", country: "CA", lat: 43.7, lon: -79.4 };
  let recents = upsertRecent([], london);
  recents = upsertRecent(recents, toronto);
  recents = upsertRecent(recents, london);
  assert.deepEqual(recents.map(p => p.name), ["London", "Toronto"]);

  let favorites = toggleFavorite([], london);
  assert.ok(isFavorite(favorites, london));
  favorites = toggleFavorite(favorites, london);
  assert.equal(favorites.length, 0);

  assert.deepEqual(sanitizePlaces([{ name: "Bad", lat: 999, lon: 0 }, null, "x"]), []);
  assert.equal(upsertRecent([], { name: "Bad", lat: NaN, lon: 0 }).length, 0);
});
