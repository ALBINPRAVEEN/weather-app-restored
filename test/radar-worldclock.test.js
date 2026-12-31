import { test } from "node:test";
import assert from "node:assert/strict";
import { baseTileUrl, BASEMAP_ATTRIBUTION } from "../src/utils/radar.js";
import {
  WORLD_CLOCK_PRESETS, buildWorldClockRows, samePlace,
  formatWorldTime, formatWorldDate,
} from "../src/utils/worldClock.js";

test("base tiles are Esri gray canvas, z/y/x, light+dark+labels", () => {
  assert.equal(baseTileUrl(5, 8, 11),
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/5/11/8");
  assert.match(baseTileUrl(10, 280, 376, { dark: true }), /World_Dark_Gray_Base\/MapServer\/tile\/10\/376\/280$/);
  assert.match(baseTileUrl(10, 280, 376, { dark: true, labels: true }), /World_Dark_Gray_Reference/);
  assert.equal(baseTileUrl(7, 35, 128), null);
  assert.ok(!baseTileUrl(7, 35, 47).includes("openstreetmap.org"));
  assert.match(BASEMAP_ATTRIBUTION, /Esri/);
});

test("world clock always has rows: current, favorites, presets", () => {
  const rows = buildWorldClockRows({
    current: { name: "London", country: "Canada", lat: 42.98, lon: -81.25, timezone: "America/Toronto" },
    favorites: [],
  });
  assert.equal(rows[0].kind, "current");
  assert.ok(rows.length >= 8);
  assert.ok(rows.some(r => r.place.name === "Kochi" && r.timezone === "Asia/Kolkata"));
  // No current/favorites at all still yields presets — never empty.
  assert.ok(buildWorldClockRows({}).length >= 8);
});

test("world clock dedupes current/favorites against presets", () => {
  const rows = buildWorldClockRows({
    current: { name: "Toronto", country: "Canada", lat: 43.65, lon: -79.38, timezone: "America/Toronto" },
    favorites: [
      { name: "Kochi", country: "India", lat: 9.93, lon: 76.27 },
      { name: "Toronto", country: "Canada", lat: 43.65, lon: -79.38 },
    ],
  });
  assert.equal(rows.filter(r => r.place.name === "Toronto").length, 1);
  assert.equal(rows.filter(r => r.place.name === "Kochi").length, 1);
  assert.equal(rows[1].kind, "favorite"); // favorites before presets
  assert.ok(samePlace({ name: "London", country: "Canada", lat: 1, lon: 2 },
    { name: "london", country: "canada", lat: 9, lon: 9 }));
  assert.ok(!samePlace({ name: "London", country: "Canada", lat: 42.98, lon: -81.25 },
    { name: "London", country: "United Kingdom", lat: 51.5, lon: -0.12 }));
});

test("world clock formatting honors timezone and 12/24h", () => {
  const noonUtc = Date.UTC(2026, 11, 31, 17, 0); // 12:00 EST, 22:30 IST
  assert.equal(formatWorldTime(noonUtc, "America/Toronto", "12h"), "12:00 PM");
  assert.equal(formatWorldTime(noonUtc, "America/Toronto", "24h"), "12:00");
  assert.equal(formatWorldTime(noonUtc, "Asia/Kolkata", "24h"), "22:30");
  assert.equal(formatWorldTime(noonUtc, "Asia/Kolkata", "12h"), "10:30 PM");
  assert.match(formatWorldDate(noonUtc, "Australia/Sydney"), /Jan 1/); // next day
  assert.equal(formatWorldTime(noonUtc, null), null);
  assert.equal(formatWorldTime(noonUtc, "Not/AZone"), null);
  for (const preset of WORLD_CLOCK_PRESETS)
    assert.ok(formatWorldTime(noonUtc, preset.timezone), preset.name);
});
