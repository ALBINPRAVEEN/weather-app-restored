import { test } from "node:test";
import assert from "node:assert/strict";
import { humidex, windChill, precipitationTotals, frostHeadsUp, temperatureDelta }
  from "../src/utils/comfort.js";
import { hourScore, bestWindow, splitTodayTomorrow, stargazing, photographyLight }
  from "../src/utils/planner.js";
import { parseDeepLink, buildDeepLink, embedCode } from "../src/utils/deepLink.js";
import { lonLatToTileFraction, baseTileUrl, BASEMAP_ATTRIBUTION, radarTileUrl, normalizeRadarFrames }
  from "../src/utils/radar.js";
import { t, languageKeys } from "../src/utils/i18n.js";
import { normalizeWeather, getLastYearTemp } from "../src/services/weatherApi.js";
import { resolveViewMode, isModuleVisible } from "../src/utils/viewMode.js";

test("humidex matches Environment Canada formula and valid range", () => {
  // 30°C, dew point 25°C -> humidex about 42 (great discomfort).
  const h = humidex(30, 25);
  assert.ok(h.value >= 41 && h.value <= 43, `got ${h.value}`);
  assert.match(h.category, /discomfort/i);
  assert.equal(humidex(10, 5), null); // too cold to report
  assert.equal(humidex(30, null), null);
  assert.equal(humidex(null, 20), null);
  assert.equal(humidex(20, 5).category, "Comfortable");
});

test("wind chill matches Environment Canada formula and valid range", () => {
  // -10°C, 30 km/h wind -> about -20.
  const wc = windChill(-10, 30 / 3.6);
  assert.ok(wc.value >= -21 && wc.value <= -19, `got ${wc.value}`);
  assert.match(wc.category, /risk/i);
  assert.equal(windChill(15, 10), null); // too warm
  assert.equal(windChill(-10, 0.5), null); // too calm (<5 km/h)
  assert.equal(windChill(-10, null), null);
  assert.ok(windChill(-35, 40 / 3.6).value < -45);
});

test("precipitation totals and frost heads-up handle nulls", () => {
  const hourly = Array.from({ length: 48 }, (_, i) => ({
    dt: 1000000 + i * 3600, temp: i < 5 ? 2 : -3,
    rain: 0.5, snowfall: 0.25, precipitation: 0.75,
  }));
  const totals = precipitationTotals(hourly);
  assert.equal(totals.rain24, 12);
  assert.equal(totals.rain48, 24);
  assert.equal(totals.snow24, 6);
  assert.equal(totals.precip48, 36);
  assert.deepEqual(precipitationTotals([]),
    { rain24: null, rain48: null, snow24: null, snow48: null, precip24: null, precip48: null });
  assert.equal(precipitationTotals(null).rain24, null);
  assert.equal(precipitationTotals([{ rain: null }]).rain24, null);

  const frost = frostHeadsUp(hourly);
  assert.equal(frost.firstAt, 1000000 + 5 * 3600);
  assert.equal(frost.coldestTemp, -3);
  assert.equal(frost.hoursBelowZero, 43);
  assert.equal(frostHeadsUp([{ dt: 1, temp: 5 }]), null);
  assert.equal(frostHeadsUp(null), null);
});

test("temperature delta converts units and rejects missing data", () => {
  assert.equal(temperatureDelta(10, 4), 6);
  assert.equal(temperatureDelta(4, 10), -6);
  assert.equal(temperatureDelta(10, 0, "F"), 18);
  assert.equal(temperatureDelta(10, null), null);
  assert.equal(temperatureDelta(null, 0), null);
});

const hour = (dt, patch = {}) => ({
  dt, temp: 20, feels_like: 20, precipProbability: 0, precipitation: 0,
  wind_speed: 2, uvi: 2, humidity: 50, cloud_cover: 10, visibility: 24000,
  is_day: 1, weather: [{ code: 0, description: "clear sky" }], ...patch,
});

test("hour score and best window pick the pleasant hours", () => {
  assert.ok(hourScore(hour(0)) > 9);
  assert.ok(hourScore(hour(0, { precipProbability: 90, precipitation: 3 })) < 4);
  assert.equal(hourScore({ temp: null }), null);
  assert.equal(hourScore(null), null);

  const base = 1798606800;
  const hours = [
    hour(base, { temp: 2, feels_like: 0, precipProbability: 80 }),
    hour(base + 3600, { temp: 4, feels_like: 2, precipProbability: 70 }),
    hour(base + 7200), hour(base + 10800),
    hour(base + 14400, { temp: 34, feels_like: 38, uvi: 10 }),
  ];
  const best = bestWindow(hours);
  assert.equal(best.start, base + 7200);
  assert.equal(best.end, base + 14400);
  assert.ok(best.reasons.some(r => /dry/.test(r)));
  assert.equal(bestWindow([hour(0)]), null);
  assert.equal(bestWindow(null), null);
});

test("splitTodayTomorrow respects the location timezone", () => {
  // 2026-12-30 20:00 Toronto = 2026-12-31 01:00 UTC; next hours cross
  // local midnight while UTC date is already the 31st.
  const start = Date.parse("2026-12-31T01:00:00Z") / 1000;
  const hours = Array.from({ length: 12 }, (_, i) => hour(start + i * 3600));
  const { today, tomorrow } = splitTodayTomorrow(hours, "America/Toronto");
  assert.equal(today.length, 4); // 8,9,10,11 PM local
  assert.equal(tomorrow.length, 8);
  assert.deepEqual(splitTodayTomorrow([], "America/Toronto"), { today: [], tomorrow: [] });
});

test("stargazing scores clear dark nights above cloudy ones", () => {
  const base = 1798606800;
  const mk = cloud => ({
    current: { dt: base },
    hourly: Array.from({ length: 8 }, (_, i) =>
      hour(base + i * 3600, { is_day: 0, cloud_cover: cloud, humidity: 50 })),
  });
  const clear = stargazing(mk(0));
  const cloudy = stargazing(mk(100));
  assert.ok(clear.score > cloudy.score);
  assert.equal(cloudy.label, "Clouded out");
  assert.equal(clear.bestCloud, 0);
  assert.equal(stargazing({ current: { dt: base }, hourly: [hour(base)] }), null);
  assert.equal(stargazing(null), null);
});

test("photography light windows bracket sunrise and sunset", () => {
  const light = photographyLight(10000, 50000);
  assert.deepEqual(light.blueMorning, { start: 8200, end: 10000 });
  assert.deepEqual(light.goldenMorning, { start: 10000, end: 13600 });
  assert.deepEqual(light.goldenEvening, { start: 46400, end: 50000 });
  assert.deepEqual(light.blueEvening, { start: 50000, end: 51800 });
  assert.equal(photographyLight(null, 50000), null);
});

test("deep links parse strictly and round-trip", () => {
  const parsed = parseDeepLink("?lat=42.9849&lon=-81.2453&name=London&country=CA&unit=F&theme=dark&lang=fr&embed=1");
  assert.deepEqual(parsed.location, { name: "London", country: "CA", lat: 42.9849, lon: -81.2453 });
  assert.equal(parsed.unit, "F");
  assert.equal(parsed.theme, "dark");
  assert.equal(parsed.lang, "fr");
  assert.equal(parsed.embed, true);

  // Invalid values are ignored, never crash.
  const bad = parseDeepLink("?lat=999&lon=abc&name=X&unit=K&theme=neon&lang=xx&embed=yes");
  assert.equal(bad.location, null);
  assert.equal(bad.unit, null);
  assert.equal(bad.theme, null);
  assert.equal(bad.lang, null);
  assert.equal(bad.embed, false);
  assert.equal(parseDeepLink("").location, null);
  assert.equal(parseDeepLink(null).embed, false);
  assert.equal(parseDeepLink("?lat=43&lon=-79").location, null); // name required

  const url = buildDeepLink("https://example.com/weather/?old=1", {
    location: { name: "Toronto", country: "CA", lat: 43.7, lon: -79.4 },
    unit: "C", theme: "auto", lang: "ml",
  });
  const round = parseDeepLink(new URL(url).search);
  assert.equal(round.location.name, "Toronto");
  assert.equal(round.lang, "ml");
  assert.match(embedCode("https://example.com/", {
    location: { name: "London", lat: 42.98, lon: -81.24 }, unit: "C",
  }), /<iframe src="https:\/\/example\.com\/\?[^"]*embed=1"/);
});

test("radar tile math and frame normalization", () => {
  // London, ON at zoom 7.
  const frac = lonLatToTileFraction(-81.2453, 42.9849, 7);
  assert.equal(Math.floor(frac.x), 35);
  assert.equal(Math.floor(frac.y), 47);
  // Esri order is z/y/x; London ON at z7 is x35 y47.
  assert.equal(baseTileUrl(7, 35, 47),
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/7/47/35");
  assert.match(baseTileUrl(7, 35, 47, { dark: true }), /World_Dark_Gray_Base/);
  assert.match(baseTileUrl(7, 35, 47, { labels: true }), /World_Light_Gray_Reference/);
  assert.equal(baseTileUrl(7, 35, -1), null);
  assert.match(baseTileUrl(7, 128 + 35, 47), /\/7\/47\/35$/); // x wraps
  assert.match(BASEMAP_ATTRIBUTION, /Esri.*HERE.*Garmin.*OpenStreetMap/);
  assert.equal(
    radarTileUrl("https://tilecache.rainviewer.com", "/v2/radar/abc", 7, 35, 47),
    "https://tilecache.rainviewer.com/v2/radar/abc/256/7/35/47/2/1_1.png");
  assert.equal(radarTileUrl(null, "/x", 7, 1, 1), null);

  const normalized = normalizeRadarFrames({
    host: "https://tilecache.rainviewer.com",
    radar: {
      past: [{ time: 100, path: "/v2/radar/a" }, { time: "bad", path: "/x" }],
      nowcast: [{ time: 200, path: "/v2/radar/b" }],
    },
  });
  assert.equal(normalized.frames.length, 2);
  assert.equal(normalized.frames[0].forecast, false);
  assert.equal(normalized.frames[1].forecast, true);
  assert.equal(normalizeRadarFrames(null), null);
  assert.equal(normalizeRadarFrames({ host: "http://insecure", radar: { past: [{ time: 1, path: "/a" }] } }), null);
  assert.equal(normalizeRadarFrames({ host: "https://x", radar: { past: [] } }), null);
});

test("i18n has identical keys in all languages with English fallback", () => {
  const keys = languageKeys();
  assert.deepEqual(keys.fr, keys.en);
  assert.deepEqual(keys.ml, keys.en);
  assert.equal(t("fr", "today"), "Aujourd'hui");
  assert.equal(t("ml", "settings"), "ക്രമീകരണങ്ങൾ");
  assert.equal(t("xx", "today"), "Today");
  assert.equal(t("en", "nonexistent-key"), "nonexistent-key");
});

test("normalizeWeather handles past_days: today index + yesterday", () => {
  const t0 = 1798606800; // a local-midnight-ish anchor
  const current = t0 + 12 * 3600;
  const hourlyTime = Array.from({ length: 96 }, (_, i) => t0 - 48 * 3600 + i * 3600);
  const data = {
    timezone: "America/Toronto",
    current: { time: current, temperature_2m: 5, apparent_temperature: 2,
      relative_humidity_2m: 70, wind_speed_10m: 3, weather_code: 2,
      cloud_cover: 40, surface_pressure: 1015, is_day: 1 },
    hourly: {
      time: hourlyTime,
      temperature_2m: hourlyTime.map((_, i) => i - 60),
      weather_code: hourlyTime.map(() => 2),
      is_day: hourlyTime.map(() => 1),
      relative_humidity_2m: hourlyTime.map(() => 65),
      cloud_cover: hourlyTime.map(() => 30),
      rain: hourlyTime.map(() => 0.1),
      snowfall: hourlyTime.map(() => 0),
      soil_temperature_0cm: hourlyTime.map(() => 1.5),
      soil_moisture_0_to_1cm: hourlyTime.map(() => 0.24),
      shortwave_radiation: hourlyTime.map(() => 120),
    },
    daily: {
      time: [t0 - 2 * 86400, t0 - 86400, t0, t0 + 86400],
      weather_code: [3, 3, 2, 61],
      temperature_2m_max: [1, 2, 7, 9],
      temperature_2m_min: [-4, -3, 0, 3],
      sunrise: [t0 - 2 * 86400 + 27000, t0 - 86400 + 27000, t0 + 27000, t0 + 86400 + 27000],
      sunset: [t0 - 2 * 86400 + 63000, t0 - 86400 + 63000, t0 + 63000, t0 + 86400 + 63000],
      sunshine_duration: [1000, 2000, 18000, 3600],
      shortwave_radiation_sum: [1, 2, 7.5, 3],
      et0_fao_evapotranspiration: [0.2, 0.3, 0.9, 0.5],
    },
  };
  const weather = normalizeWeather(data);
  assert.equal(weather.daily.length, 2); // today + tomorrow, past trimmed
  assert.equal(weather.daily[0].temp.max, 7);
  assert.equal(weather.daily[0].sunshine_duration, 18000);
  assert.equal(weather.daily[0].shortwave_sum, 7.5);
  assert.equal(weather.current.sunrise, t0 + 27000);
  assert.equal(weather.current.soil_temp, 1.5);
  assert.equal(weather.current.soil_moisture, 0.24);
  // Yesterday same hour: hourly index for current-86400 -> temp value.
  assert.equal(weather.history.yesterdayTemp, -24); // index 36 -> 36-60
  assert.equal(weather.history.lastYearTemp, null);
  assert.equal(weather.hourly[0].humidity, 65);
  assert.equal(weather.hourly[0].rain, 0.1);
});

test("getLastYearTemp queries the archive for same date/hour last year", async (context) => {
  context.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    assert.equal(url.hostname, "archive-api.open-meteo.com");
    assert.equal(url.searchParams.get("start_date"), "2025-12-30");
    assert.equal(url.searchParams.get("end_date"), "2025-12-30");
    return Response.json({ hourly: { temperature_2m: Array.from({ length: 24 }, (_, i) => i - 10) } });
  });
  // 2026-12-30 15:00 Toronto = 20:00 UTC.
  const dt = Date.parse("2026-12-30T20:00:00Z") / 1000;
  const result = await getLastYearTemp(-81.2453, 42.9849, dt, "America/Toronto");
  assert.deepEqual(result, { temp: 5, date: "2025-12-30" }); // hour 15 -> 15-10
});

test("view mode: simple default, saved wins, deep link wins over saved", () => {
  assert.equal(resolveViewMode({}), "simple");
  assert.equal(resolveViewMode({ savedView: "all" }), "all");
  assert.equal(resolveViewMode({ savedView: "all", deepLinkView: "simple" }), "simple");
  assert.equal(resolveViewMode({ savedView: "junk", deepLinkView: "junk" }), "simple");
  // Simple = clean original dashboard only; All = everything.
  for (const m of ["search", "current", "hourly", "highlights", "week", "footer"]) {
    assert.equal(isModuleVisible("simple", m), true, m);
  }
  for (const m of ["radar", "planner", "insights", "chart", "compare", "activity"]) {
    assert.equal(isModuleVisible("simple", m), false, m);
    assert.equal(isModuleVisible("all", m), true, m);
  }
  assert.equal(parseDeepLink("?view=all").view, "all");
  assert.equal(parseDeepLink("?view=everything").view, null);
  assert.match(buildDeepLink("https://example.com/", { view: "simple" }), /view=simple/);
});
