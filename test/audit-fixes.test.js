import { test } from "node:test";
import assert from "node:assert/strict";
import { embedCode, parseDeepLink, buildDeepLink } from "../src/utils/deepLink.js";
import { sunPosition } from "../src/utils/derived.js";
import { sanitizeImportedSettings, calendarICS } from "../src/utils/exporters.js";
import { normalizeKp } from "../src/services/extrasApi.js";
import { uvCategory, aqiCategory, formatVisibility } from "../src/utils/formatWeather.js";
import { normalizeRadarFrames } from "../src/utils/radar.js";

test("embed code escapes crafted place names (no HTML injection)", () => {
  const code = embedCode("https://example.com/", {
    location: { name: 'A" onload="alert(1)', lat: 1, lon: 2 },
  });
  assert.ok(!code.includes('onload="alert'));
  assert.match(code, /&quot;/);
});

test("deep link keeps AMOLED theme and drops kiosk/stale params", () => {
  assert.equal(parseDeepLink("?theme=amoled").theme, "amoled");
  const built = buildDeepLink("https://example.com/?kiosk=1&lat=1&lon=2&name=X",
    { location: null, unit: "C" });
  assert.ok(!built.includes("kiosk"));
  assert.ok(!built.includes("lat="));
});

test("sun position is continuous across an hour (no double minutes)", () => {
  const at = iso => sunPosition(Date.parse(iso) / 1000, 42.9849, -81.2453).elevation;
  const jump = Math.abs(at("2026-06-21T16:59:00Z") - at("2026-06-21T16:00:00Z"));
  assert.ok(jump < 16, `elevation jump ${jump}° in one hour is implausible`);
});

test("settings import clamps and sanitizes everything", () => {
  const out = sanitizeImportedSettings({
    glass: 9999, fontScale: 10000, radius: -5,
    calc: { panelKw: "x", roofM2: -1, skinType: 99 },
    metricUnits: { pressure: "junk", precip: "in", visibility: "junk" },
    alerts: { tempBelow: "x", rainChance: 500 },
    layout: { order: ["week", 42], hidden: "nope" },
    notifications: true,
  });
  assert.equal(out.glass, 100);
  assert.equal(out.fontScale, 125);
  assert.equal(out.radius, 0);
  assert.deepEqual(out.calc, { panelKw: 5, roofM2: 100, skinType: 3 });
  assert.deepEqual(out.metricUnits, { pressure: "hPa", precip: "in", visibility: "km" });
  assert.deepEqual(out.alerts, { tempBelow: null, tempAbove: null, rainChance: 100 });
  assert.deepEqual(out.layout, { order: ["week"], hidden: [] });
  assert.equal(out.notifications, true);
});

test("ICS folds long lines, escapes CR, drops end<=start", () => {
  const ics = calendarICS([
    { title: "Long\r\ntitle " + "x".repeat(120), start: 1000, end: 2000 },
    { title: "bad", start: 2000, end: 1000 },
  ], 0);
  assert.ok(!ics.includes("bad"));
  for (const line of ics.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75, line);
  }
});

test("Kp normalization tolerates null rows; negative categories are null", () => {
  assert.equal(normalizeKp([null], [null, { observed: "predicted", kp: 4 }])?.forecastMaxKp, 4);
  assert.equal(uvCategory(-1), null);
  assert.equal(aqiCategory(-5), null);
  assert.equal(formatVisibility(-5), "—");
});

test("radar frames tolerate non-array payloads", () => {
  const out = normalizeRadarFrames({ host: "https://x.example", radar: { past: "no" } });
  assert.ok(out === null || out.frames.length === 0);
});
