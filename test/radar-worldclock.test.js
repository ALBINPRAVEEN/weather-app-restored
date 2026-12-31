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

import {
  tileGrid, satelliteSourceFor, gibsSatelliteTileUrl, SATELLITE_ATTRIBUTION,
} from "../src/utils/radar.js";
import {
  sanitizeClockCities, addClockCity, removeClockCity,
} from "../src/utils/worldClock.js";

test("tile grid fully covers container at every width/zoom/place", () => {
  const widths = [320, 360, 390, 412, 600, 768, 1024, 1280, 1440, 1730, 1920, 2560];
  const places = [
    { lon: -81.25, lat: 42.98 },   // London ON
    { lon: 76.27, lat: 9.93 },     // Kochi
    { lon: 151.21, lat: -33.87 },  // Sydney
    { lon: 179.9, lat: -16.8 },    // date line
    { lon: -179.9, lat: 65 },      // date line west
    { lon: 0, lat: 0 },
    { lon: -21.9, lat: 64.15 },    // Reykjavik
  ];
  for (const width of widths) for (const zoom of [5, 7, 10]) {
    for (const place of places) {
      const height = 340;
      const tiles = tileGrid({ width, height, ...place, zoom });
      const minLeft = Math.min(...tiles.map(t => t.left));
      const maxRight = Math.max(...tiles.map(t => t.left + t.size));
      const minTop = Math.min(...tiles.map(t => t.top));
      const maxBottom = Math.max(...tiles.map(t => t.top + t.size));
      assert.ok(minLeft <= 0, `left gap w=${width} z=${zoom} ${place.lon}: ${minLeft}`);
      assert.ok(maxRight >= width, `right gap w=${width} z=${zoom}: ${maxRight}`);
      assert.ok(minTop <= 0 && maxBottom >= height, `vertical gap w=${width} z=${zoom}`);
      // No holes: every tile column/row step is exactly one tile.
      const lefts = [...new Set(tiles.map(t => Math.round(t.left)))].sort((a, b) => a - b);
      for (let i = 1; i < lefts.length; i += 1)
        assert.equal(lefts[i] - lefts[i - 1], 256);
    }
  }
  // Scaled satellite tiles (zoom 10 map, zoom 7 source) also cover.
  const scaled = tileGrid({ width: 1730, height: 340, lon: -81.25, lat: 42.98, zoom: 7, tileSize: 2048 });
  assert.ok(Math.min(...scaled.map(t => t.left)) <= 0);
  assert.ok(Math.max(...scaled.map(t => t.left + t.size)) >= 1730);
});

test("satellite source: GOES hourly Americas, VIIRS daily elsewhere", () => {
  const now = Date.UTC(2026, 11, 31, 18, 5);
  const goes = satelliteSourceFor(-81.25, now);
  assert.equal(goes.kind, "goes");
  assert.equal(goes.maxZoom, 7);
  assert.equal(goes.frames.length, 13);
  assert.equal(goes.frames.at(-1).stamp, "2026-12-31T17:00:00Z");
  assert.equal(
    gibsSatelliteTileUrl(goes, goes.frames.at(-1), 7, 35, 47),
    "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_GeoColor/default/2026-12-31T17:00:00Z/GoogleMapsCompatible_Level7/7/47/35.png");
  assert.equal(gibsSatelliteTileUrl(goes, goes.frames[0], 8, 71, 95), null); // above max zoom

  const viirs = satelliteSourceFor(76.27, now);
  assert.equal(viirs.kind, "viirs");
  assert.equal(viirs.maxZoom, 9);
  assert.equal(viirs.frames.length, 7);
  assert.equal(viirs.frames.at(-1).stamp, "2026-12-30"); // yesterday UTC, complete day
  assert.match(gibsSatelliteTileUrl(viirs, viirs.frames.at(-1), 9, 455, 240),
    /VIIRS_NOAA20_CorrectedReflectance_TrueColor\/default\/2026-12-30\/GoogleMapsCompatible_Level9\/9\/240\/455\.jpg$/);
  assert.equal(satelliteSourceFor(151.21, now).kind, "viirs"); // Sydney
  assert.equal(satelliteSourceFor(-0.12, now).kind, "viirs"); // London UK
  assert.match(SATELLITE_ATTRIBUTION, /NASA GIBS/);
  // x wraps at the date line, y out of range is null.
  assert.match(gibsSatelliteTileUrl(goes, goes.frames[0], 7, 128, 47), /\/7\/47\/0\.png$/);
  assert.equal(gibsSatelliteTileUrl(goes, goes.frames[0], 7, 35, 128), null);
});

test("world clock custom cities: add/remove/persist-sanitize/dedupe/hidden", () => {
  const paris = { name: "Paris", country: "FR", countryName: "France", lat: 48.85, lon: 2.35 };
  let list = addClockCity([], paris);
  list = addClockCity(list, { ...paris }); // dupe ignored
  assert.equal(list.length, 1);
  list = addClockCity(list, { name: "Bad", lat: 999, lon: 0 });
  assert.equal(list.length, 1);
  assert.deepEqual(sanitizeClockCities(JSON.parse(JSON.stringify(list))), list);
  assert.equal(removeClockCity(list, paris).length, 0);
  assert.deepEqual(sanitizeClockCities("junk"), []);
  assert.deepEqual(sanitizeClockCities([null, { name: "" }]), []);

  const rows = buildWorldClockRows({
    current: { name: "London", country: "Canada", lat: 42.98, lon: -81.25, timezone: "America/Toronto" },
    custom: [paris],
    hidden: [WORLD_CLOCK_PRESETS.find(p => p.name === "Dubai")],
  });
  assert.equal(rows[1].kind, "custom");
  assert.ok(rows.some(r => r.place.name === "Paris"));
  assert.ok(!rows.some(r => r.place.name === "Dubai")); // hidden preset gone
  assert.ok(rows.some(r => r.place.name === "Kochi")); // others remain
});

import { ACCENT_PRESETS, normalizeAccent, contrastRatio, onAccentColor }
  from "../src/utils/palette.js";

test("palette: every accent preset passes contrast with its text color", () => {
  for (const accent of ACCENT_PRESETS) {
    assert.ok(contrastRatio(accent.value, "#ffffff") >= 4.5,
      `${accent.name} ${accent.value} vs white`);
    assert.equal(onAccentColor(accent.value), "#ffffff");
  }
  // Custom light accent gets dark text instead of unreadable white.
  assert.equal(onAccentColor("#ffe066"), "#14202e");
  assert.ok(contrastRatio("#ffe066", onAccentColor("#ffe066")) >= 4.5);
  // Legacy random presets migrate; junk falls back to sky blue.
  assert.equal(normalizeAccent("#287CE0"), "#1f6fd0");
  assert.equal(normalizeAccent("#0e9594"), "#0b7a79");
  assert.equal(normalizeAccent("red"), "#1f6fd0");
  assert.equal(normalizeAccent("#123abc"), "#123abc"); // custom kept
});
