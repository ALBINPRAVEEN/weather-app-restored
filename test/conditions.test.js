import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { WEATHER_CODES, weatherCondition, normalizeWeather } from "../src/services/weatherApi.js";
import {
  conditionFaIcon, conditionKind, formatNumber, formatTemperature,
  polarPhase, precipKindLabel,
} from "../src/utils/formatWeather.js";
import { buildInsights, shareSummary } from "../src/utils/insights.js";
import { summarizeNowcast } from "../src/utils/nowcast.js";
import { activityScores } from "../src/utils/scores.js";
import { extraScores, exposureGuidance, roadRisks } from "../src/utils/derived.js";
import { humidex, precipitationTotals, windChill } from "../src/utils/comfort.js";
import { hourScore } from "../src/utils/planner.js";

// code: [description, iconBase, conditionKind]
const EXPECTED = {
  0: ["clear sky", "01", "clear"], 1: ["mainly clear", "02", "clear"],
  2: ["partly cloudy", "03", "cloud"], 3: ["overcast", "04", "cloud"],
  45: ["fog", "50", "fog"], 48: ["freezing fog", "50", "fog"],
  51: ["light drizzle", "09", "drizzle"], 53: ["drizzle", "09", "drizzle"],
  55: ["dense drizzle", "09", "drizzle"],
  56: ["light freezing drizzle", "09", "freezing"],
  57: ["freezing drizzle", "09", "freezing"],
  61: ["light rain", "10", "rain"], 63: ["moderate rain", "10", "rain"],
  65: ["heavy rain", "10", "rain"],
  66: ["light freezing rain", "10", "freezing"],
  67: ["freezing rain", "10", "freezing"],
  71: ["light snowfall", "13", "snow"], 73: ["snowfall", "13", "snow"],
  75: ["heavy snowfall", "13", "snow"], 77: ["snow grains", "13", "snow"],
  80: ["light rain showers", "09", "rain"], 81: ["rain showers", "09", "rain"],
  82: ["heavy rain showers", "09", "rain"],
  85: ["light snow showers", "13", "snow"],
  86: ["heavy snow showers", "13", "snow"],
  95: ["thunderstorm", "11", "storm"],
  96: ["thunderstorm with hail", "11", "hail"],
  99: ["thunderstorm with heavy hail", "11", "hail"],
};
const iconsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "weather_icons");

test("every WMO code: description, day+night icon asset exists, sky kind", () => {
  assert.deepEqual([...WEATHER_CODES].sort((a, b) => a - b),
    Object.keys(EXPECTED).map(Number).sort((a, b) => a - b));
  for (const [codeText, [description, base, kind]] of Object.entries(EXPECTED)) {
    const code = Number(codeText);
    for (const day of [true, false]) {
      const condition = weatherCondition(code, day);
      assert.equal(condition.description, description, `code ${code}`);
      assert.equal(condition.icon, base + (day ? "d" : "n"), `code ${code} day=${day}`);
      assert.equal(condition.code, code);
      assert.ok(existsSync(join(iconsDir, `${condition.icon}.png`)),
        `missing icon asset ${condition.icon}.png`);
    }
    assert.equal(conditionKind(code), kind, `sky for ${code}`);
    assert.equal(conditionKind(code), kind);
    assert.ok(conditionFaIcon(code, true).startsWith("fa-"));
    assert.ok(conditionFaIcon(code, false).startsWith("fa-"));
  }
  // Highlight icons referenced by the UI also exist.
  for (const name of ["humidity", "pressure", "sunrise", "sunset", "uv",
    "clouds", "wind-day", "wind-night"]) {
    assert.ok(existsSync(join(iconsDir, `${name}.png`)), `missing ${name}.png`);
  }
});

test("unknown/null codes are neutral, never rain, with a real icon", () => {
  for (const code of [null, undefined, NaN, 4, 100, -1, "rain"]) {
    const condition = weatherCondition(code, true);
    assert.equal(condition.description, "conditions unavailable");
    assert.ok(existsSync(join(iconsDir, `${condition.icon}.png`)));
    assert.equal(conditionKind(code), "cloud");
    assert.equal(precipKindLabel(code), null);
  }
});

const t = 1798600000;
function weatherWith(code, overrides = {}) {
  const hour = i => ({
    dt: t + i * 3600, temp: 5, feels_like: 3, precipProbability: 80,
    precipitation: 1, snowfall: code >= 71 && code <= 86 ? 0.5 : 0,
    wind_speed: 5, wind_gusts: 10, uvi: 1, humidity: 90, visibility: 800,
    weather: [weatherCondition(code, true)],
  });
  return {
    timezone: "America/Toronto",
    current: {
      dt: t, temp: 5, feels_like: 3, humidity: 90, wind_speed: 5,
      wind_gusts: 10, precipitation: 1, clouds: 100, pressure: 1000,
      dew_point: 4, visibility: 800, uvi: 1, is_day: 1,
      sunrise: t - 3600, sunset: t + 36000,
      weather: [weatherCondition(code, true)],
      ...overrides,
    },
    hourly: Array.from({ length: 48 }, (_, i) => hour(i)),
    daily: [{
      dt: t, temp: { max: 8, min: 1 }, uv_max: 2,
      precip_probability_max: 80, daylight_duration: 32400,
      weather: [weatherCondition(code, true)],
    }],
  };
}

test("insights/nowcast/scores name hail, freezing, storm, fog, drizzle exactly", () => {
  const cases = [
    [99, /hail/i], [96, /hail/i], [95, /thunderstorm/i],
    [67, /freezing/i], [56, /freezing/i], [48, /freezing|ice/i],
    [45, /fog/i], [73, /snow/i], [53, /drizzle/i], [63, /rain/i],
  ];
  for (const [code, pattern] of cases) {
    const insights = buildInsights(weatherWith(code), {});
    assert.match([insights.headline, ...insights.lines].join(" "), pattern,
      `insights for code ${code}`);
    const scores = [...activityScores(weatherWith(code)), ...extraScores(weatherWith(code))];
    for (const score of scores) {
      assert.ok(score.score >= 0 && score.score <= 10, `${score.name} ${code}`);
      assert.ok(!/NaN|undefined/.test(score.factors.join(" ")));
    }
    assert.ok(hourScore(weatherWith(code).hourly[0]) <= 10);
  }
  // Hazardous conditions score worse than the same hour clear.
  const clear = activityScores(weatherWith(0)).find(s => s.name === "Outdoors").score;
  for (const code of [95, 99, 67]) {
    assert.ok(activityScores(weatherWith(code)).find(s => s.name === "Outdoors").score < clear);
  }
  assert.equal(roadRisks(weatherWith(67).current, weatherWith(67).hourly).blackIce, "High");
  assert.equal(roadRisks(weatherWith(45).current, []).fog, "High");
  assert.match(exposureGuidance(weatherWith(99).current).join(" "), /Hail/);
});

test("nowcast labels every precipitation kind from weather codes", () => {
  const slot = (i, code, precipitation = 0.4) => ({
    dt: t + i * 900, precipitation, rain: precipitation, snowfall: 0,
    weather: [weatherCondition(code, true)],
  });
  assert.equal(summarizeNowcast([slot(0, 99)], "UTC").kind, "Hail");
  assert.equal(summarizeNowcast([slot(0, 67)], "UTC").kind, "Freezing rain");
  assert.equal(summarizeNowcast([slot(0, 95)], "UTC").kind, "Thunderstorm");
  assert.equal(summarizeNowcast([slot(0, 73)], "UTC").kind, "Snow");
  assert.equal(summarizeNowcast([slot(0, 53)], "UTC").kind, "Drizzle");
  assert.equal(summarizeNowcast([slot(0, 63)], "UTC").kind, "Rain");
  assert.match(summarizeNowcast([slot(0, 0, 0)], "UTC").summary, /No rain expected/);
  assert.equal(summarizeNowcast([{ dt: t, precipitation: null, snowfall: null }], "UTC"), null);
});

test("extremes render sanely: -40, +45, humidity, UV, gusts, AQI inputs", () => {
  assert.equal(formatTemperature(-40, "C"), "-40");
  assert.equal(formatTemperature(-40, "F"), "-40");
  assert.equal(formatTemperature(45, "F"), "113");
  assert.equal(formatTemperature(-0.2), "0");
  assert.equal(formatNumber(-0.04, 1), "0.0");
  assert.ok(humidex(45, 30).value > 55);
  assert.match(humidex(45, 30).category, /Dangerous/);
  assert.ok(windChill(-40, 15).value < -55);
  assert.match(windChill(-40, 15).category, /Extreme/);
  assert.equal(humidex(10, 9), null);
  assert.equal(windChill(20, 15), null);
  const extreme = weatherWith(99, {
    temp: 45, feels_like: 52, humidity: 100, uvi: 16,
    wind_speed: 40, wind_gusts: 70, precipitation: 80, visibility: 0,
    pressure: 870, dew_point: 30,
  });
  const insights = buildInsights(extreme, {});
  assert.ok(!/NaN|undefined/.test([insights.headline, ...insights.lines].join(" ")));
  const totals = precipitationTotals(extreme.hourly);
  assert.ok(Number.isFinite(totals.precip24));
});

test("polar day/night and null sun times never render as midnight sunsets", () => {
  assert.equal(polarPhase(t, t, 0, 0), "polar-night"); // Open-Meteo polar night
  assert.equal(polarPhase(t, t + 86400, 1, 86400), "polar-day");
  assert.equal(polarPhase(null, null, 0), "polar-night");
  assert.equal(polarPhase(null, null, 1), "polar-day");
  assert.equal(polarPhase(t, t + 32400, 1, 32400), null);
  const polarNight = weatherWith(0, { sunrise: t, sunset: t, is_day: 0 });
  polarNight.daily[0].daylight_duration = 0;
  assert.match(shareSummary(polarNight, { name: "Longyearbyen", country: "NO" }, {}),
    /Polar night/);
  const polarDay = weatherWith(0, { sunrise: t, sunset: t + 86400, is_day: 1 });
  polarDay.daily[0].daylight_duration = 86400;
  assert.match(shareSummary(polarDay, { name: "McMurdo", country: "AQ" }, {}),
    /Polar day/);
  assert.ok(!/Sunset —/.test(shareSummary(polarNight, { name: "X" }, {})));
});

test("normalizeWeather survives all-null optional fields and polar sun", () => {
  const data = {
    timezone: "Arctic/Longyearbyen",
    current: {
      time: t, temperature_2m: -13, apparent_temperature: null,
      relative_humidity_2m: null, wind_speed_10m: null,
      wind_direction_10m: null, wind_gusts_10m: null, precipitation: null,
      weather_code: 71, cloud_cover: null, surface_pressure: null, is_day: 0,
    },
    hourly: {
      time: [t - 3600, t, t + 3600],
      temperature_2m: [-14, -13, -12],
      weather_code: [71, 71, null], is_day: [0, 0, 0],
    },
    daily: {
      time: [t - 43200], weather_code: [71],
      temperature_2m_max: [null], temperature_2m_min: [null],
      sunrise: [t - 43200], sunset: [t - 43200], daylight_duration: [0],
    },
    minutely_15: {
      time: [t, t + 900], precipitation: [0.2, null],
      rain: [0, null], snowfall: [0.2, null], weather_code: [71, 71],
    },
  };
  const weather = normalizeWeather(data);
  assert.equal(weather.current.weather[0].icon, "13n");
  assert.equal(weather.current.feels_like, null);
  assert.equal(weather.daily[0].weather[0].icon, "13n"); // polar night daily icon
  assert.equal(weather.minutely[0].weather[0].icon, "13n");
  assert.ok(!JSON.stringify(weather).includes("NaN"));
  const summary = shareSummary(weather, { name: "Longyearbyen", country: "NO" }, {});
  assert.ok(!/NaN|undefined|feels —|Sunset —/.test(summary), summary);
});
