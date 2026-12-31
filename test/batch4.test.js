import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeLayout, moveModule, toggleModule, applyPreset, DEFAULT_ORDER,
} from "../src/utils/modules.js";
import {
  forecastCSV, forecastJSON, calendarICS, sanitizeImportedSettings,
  greeting, convertPressure, convertPrecip, convertVisibility,
} from "../src/utils/exporters.js";
import { formatLocalTime, formatLocalDate, setTimeFormat, setDateFormat }
  from "../src/utils/formatWeather.js";

test("layout sanitize/move/toggle/presets", () => {
  const clean = sanitizeLayout({ order: ["week", "bogus", "week", "hourly"], hidden: ["radar", "nope"] });
  assert.equal(clean.order[0], "week");
  assert.equal(clean.order.length, DEFAULT_ORDER.length);
  assert.deepEqual(clean.hidden, ["radar"]);
  assert.deepEqual(sanitizeLayout(null).order, DEFAULT_ORDER);
  assert.deepEqual(sanitizeLayout("junk").hidden, []);
  // Saved layouts from before Explore & plan was removed must not break:
  const legacy = sanitizeLayout({ order: ["explore", "week", "hourly"], hidden: ["explore"] });
  assert.ok(!legacy.order.includes("explore"));
  assert.deepEqual(legacy.hidden, []);
  assert.equal(legacy.order.length, DEFAULT_ORDER.length);

  const moved = moveModule(clean, "week", 1);
  assert.equal(moved.order[1], "week");
  assert.deepEqual(moveModule(clean, "week", -1).order, clean.order); // already first
  const toggled = toggleModule(clean, "radar");
  assert.deepEqual(toggled.hidden, []);
  assert.ok(toggleModule(toggled, "radar").hidden.includes("radar"));

  assert.deepEqual(applyPreset("everything").hidden, []);
  const essentials = applyPreset("essentials");
  assert.ok(!essentials.hidden.includes("hourly"));
  assert.ok(essentials.hidden.includes("radar"));
  assert.deepEqual(applyPreset("bogus").hidden, []);
});

const weatherFixture = {
  timezone: "America/Toronto",
  current: { temp: 5 },
  hourly: [{ dt: 1798606800, temp: 5, feels_like: 2, precipProbability: 40,
    precipitation: 0.4, wind_speed: 3, wind_gusts: 7, humidity: 70, uvi: 1,
    pressure: 1015, weather: [{ description: 'light "rain"' }] }],
  daily: [],
};

test("forecast CSV/JSON export", () => {
  const csv = forecastCSV(weatherFixture);
  const [header, row] = csv.split("\n");
  assert.match(header, /^timestamp_iso,temp_c/);
  assert.match(row, /2026-12-30T05:00:00\.000Z,5,2,40,0\.4/);
  assert.match(row, /"light ""rain"""/);
  assert.equal(forecastCSV(null).split("\n").length, 1);
  const json = JSON.parse(forecastJSON(weatherFixture, { name: "London" }));
  assert.equal(json.location.name, "London");
  assert.equal(json.hourly[0].temp, 5);
});

test("calendar ICS export escapes and formats", () => {
  const ics = calendarICS([
    { title: "Golden hour; London, ON", start: 1798606800, end: 1798610400,
      description: "Line1\nLine2" },
    { title: "Bad", start: null, end: 1 },
  ], 1798606800000);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /SUMMARY:Golden hour\\; London\\, ON/);
  assert.match(ics, /DTSTART:20261230T050000Z/);
  assert.match(ics, /DESCRIPTION:Line1\\nLine2/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
});

test("settings import sanitization rejects junk, keeps valid", () => {
  assert.equal(sanitizeImportedSettings(null), null);
  assert.equal(sanitizeImportedSettings([1, 2]), null);
  assert.equal(sanitizeImportedSettings({ theme: "neon", accent: "red" }), null);
  const ok = sanitizeImportedSettings({
    theme: "amoled", accent: "#ff0000", lang: "ml", viewMode: "all",
    highContrast: true, glass: 50, timeFormat: "24h",
    layout: { order: ["week"], hidden: [] }, evil: "drop me",
  });
  assert.equal(ok.theme, "amoled");
  assert.equal(ok.accent, "#ff0000");
  assert.equal(ok.evil, undefined);
});

test("greeting and per-metric unit conversions", () => {
  assert.match(greeting(9, "clear sky"), /^Good morning/);
  assert.match(greeting(20), /^Good evening/);
  assert.match(greeting(2), /^Up late/);
  assert.equal(convertPressure(1013.25, "inHg"), 29.92);
  assert.equal(convertPressure(1013.25), 1013);
  assert.equal(convertPressure(null), null);
  assert.equal(convertPrecip(25.4, "in"), 1);
  assert.equal(convertPrecip(2.54), 2.5);
  assert.equal(convertVisibility(16093, "mi"), 10);
  assert.equal(convertVisibility(5000), 5);
});

test("12/24h and date format preferences", () => {
  const dt = Date.parse("2026-12-30T20:05:00Z") / 1000; // 3:05 PM Toronto
  setTimeFormat("12h");
  assert.match(formatLocalTime(dt, "America/Toronto"), /3:05 PM/);
  setTimeFormat("24h");
  assert.match(formatLocalTime(dt, "America/Toronto"), /15:05/);
  setTimeFormat("12h");
  setDateFormat("short");
  assert.match(formatLocalDate(dt, "America/Toronto"), /Dec 30/);
  setDateFormat("long");
  assert.match(formatLocalDate(dt, "America/Toronto"), /December 30, 2026/);
  setDateFormat("iso");
  assert.match(formatLocalDate(dt, "America/Toronto"), /2026-12-30/);
  setDateFormat("short");
});
