import test from "node:test";
import assert from "node:assert/strict";
import {
  bestDepartureShift, commuteBreakdown, hazardFlags, haversineKm,
  nearestHourIndex, packingHint, rankedWindows, tzDifferenceLabel,
  tzOffsetMinutes,
} from "../src/utils/planner.js";
import { summarizeArchiveDay, summarizeArchiveMonth } from "../src/services/extrasApi.js";
import { languageKeys } from "../src/utils/i18n.js";

const hour = (dt, over = {}) => ({
  dt, temp: 20, feels_like: 20, precipProbability: 0, precipitation: 0,
  wind_speed: 2, wind_gusts: 4, humidity: 50, uvi: 2, visibility: 20000,
  weather: [{ code: 0, description: "clear sky", icon: "01d" }], ...over,
});

test("haversine distance London ON to Toronto and invalid input", () => {
  const km = haversineKm({ lat: 42.98, lon: -81.25 }, { lat: 43.65, lon: -79.38 });
  assert.ok(km > 160 && km < 180, `got ${km}`);
  assert.equal(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 0 }), 0);
  assert.equal(haversineKm(null, { lat: 1, lon: 1 }), null);
  // Date line crossing stays short, not near-circumference.
  assert.ok(haversineKm({ lat: -17, lon: 178 }, { lat: -17, lon: -178 }) < 500);
});

test("timezone offset and difference math incl DST zones", () => {
  const jan = Date.UTC(2026, 0, 1) / 1000;
  assert.equal(tzOffsetMinutes("America/Toronto", jan), -300);
  assert.equal(tzOffsetMinutes("Asia/Kolkata", jan), 330);
  assert.equal(tzDifferenceLabel("America/Toronto", "America/Toronto", jan), "same timezone");
  assert.equal(tzDifferenceLabel("America/Toronto", "Asia/Kolkata", jan), "10.5h ahead");
  assert.equal(tzDifferenceLabel("Australia/Sydney", "America/Toronto", jan), "16h behind");
  assert.equal(tzOffsetMinutes("Not/AZone", jan), null);
});

test("nearest hour index and arrival beyond range clamps to last", () => {
  const hourly = [hour(0), hour(3600), hour(7200)];
  assert.equal(nearestHourIndex(hourly, 5000), 1);
  assert.equal(nearestHourIndex(hourly, 999999), 2);
  assert.equal(nearestHourIndex([], 0), -1);
});

test("ranked windows give non-overlapping runner-ups", () => {
  const hours = Array.from({ length: 12 }, (_, i) =>
    hour(i * 3600, i >= 8 ? { precipProbability: 90, precipitation: 4 } : {}));
  const windows = rankedWindows(hours, 3);
  assert.equal(windows.length, 3);
  assert.ok(windows[0].score >= windows[1].score);
  for (let i = 0; i < windows.length; i += 1) {
    for (let j = i + 1; j < windows.length; j += 1) {
      assert.ok(Math.abs(windows[i].start - windows[j].start) >= 7200);
    }
  }
  assert.deepEqual(rankedWindows(null), []);
});

test("commute breakdown scores and reasons per hour", () => {
  const rows = commuteBreakdown([hour(0), hour(3600, { temp: null })]);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].score > 9);
  assert.ok(rows[0].reasons.length >= 2);
});

test("hazard flags and packing hint per condition", () => {
  assert.deepEqual(hazardFlags(hour(0)), []);
  assert.ok(hazardFlags(hour(0, { weather: [{ code: 99 }] })).includes("hail"));
  assert.ok(hazardFlags(hour(0, { weather: [{ code: 66 }] }))
    .some(f => f.includes("ice")));
  assert.ok(hazardFlags(hour(0, { wind_gusts: 25 })).some(f => f.includes("gusts")));
  assert.match(packingHint(hour(0, { temp: -15, feels_like: -20 })), /Heavy winter/);
  assert.match(packingHint(hour(0, { precipProbability: 80 })), /rain jacket/);
  assert.equal(packingHint(null), null);
});

test("best departure shift suggests later when chosen hour storms", () => {
  const storm = { weather: [{ code: 95 }], precipProbability: 90, precipitation: 5 };
  const fromHourly = Array.from({ length: 12 }, (_, i) => hour(i * 3600, i === 0 ? storm : {}));
  const destHourly = Array.from({ length: 16 }, (_, i) => hour(i * 3600));
  const shift = bestDepartureShift({
    fromHourly, destHourly, departureDt: 0, travelSeconds: 3 * 3600, nowDt: 0,
  });
  assert.ok(shift && shift.shiftHours > 0 && shift.score > shift.chosenScore);
  const calm = bestDepartureShift({
    fromHourly: destHourly, destHourly, departureDt: 0,
    travelSeconds: 3600, nowDt: 0,
  });
  assert.equal(calm, null);
});

test("archive day summary detailed with nulls safe", () => {
  const day = summarizeArchiveDay({
    timezone: "America/Toronto",
    hourly: {
      time: [0, 3600], temperature_2m: [-2, 3], weather_code: [71, 71],
      wind_speed_10m: [10, 20], wind_gusts_10m: [30, 44],
    },
    daily: {
      temperature_2m_max: [4], temperature_2m_min: [-3], temperature_2m_mean: [0.5],
      precipitation_sum: [6.2], rain_sum: [1], snowfall_sum: [5],
      wind_speed_10m_max: [22], wind_gusts_10m_max: [44],
      weather_code: [73], sunrise: [100], sunset: [200],
    },
  }, "2025-12-31");
  assert.equal(day.max, 4);
  assert.equal(day.snowfallSum, 5);
  assert.equal(day.code, 73);
  assert.equal(day.gustsMax, 44);
  assert.equal(summarizeArchiveDay(null, "x"), null);
  assert.equal(summarizeArchiveDay({ hourly: { time: [] } }, "x"), null);
});

test("archive month summary rainy/snowy/warmest/coldest/wettest", () => {
  const month = summarizeArchiveMonth({
    daily: {
      time: ["2025-12-01", "2025-12-02", "2025-12-03"],
      temperature_2m_max: [2, 9, -1], temperature_2m_min: [-4, 1, -12],
      temperature_2m_mean: [-1, 5, -6], precipitation_sum: [0, 12.5, 3],
      rain_sum: [0, 12.5, 0], snowfall_sum: [0, 0, 3],
      wind_speed_10m_max: [10, 20, 30],
    },
  }, 2025, 12);
  assert.equal(month.warmest, 9);
  assert.equal(month.warmestDate, "2025-12-02");
  assert.equal(month.coldest, -12);
  assert.equal(month.wetDays, 2);
  assert.equal(month.rainyDays, 1);
  assert.equal(month.snowyDays, 1);
  assert.equal(month.wettestDay.date, "2025-12-02");
  assert.equal(summarizeArchiveMonth(null, 2025, 12), null);
});

test("i18n key parity across EN/FR/ML incl explore labels", () => {
  const keys = languageKeys();
  assert.deepEqual(keys.fr, keys.en);
  assert.deepEqual(keys.ml, keys.en);
  assert.ok(keys.en.includes("tripPlanner") && keys.en.includes("from"));
});
