import { test } from "node:test";
import assert from "node:assert/strict";
import {
  degreeDays, solarYieldKwh, rainCatchmentLitres, uvBurnMinutes, roadRisks,
  extraScores, exposureGuidance, sunPosition, auroraChance, ensembleBand,
  modelAgreement,
} from "../src/utils/derived.js";
import {
  normalizeMarine, normalizeModels, normalizeKp, getArchiveMonth,
} from "../src/services/extrasApi.js";
import { normalizeRadarFrames, satelliteTileUrl } from "../src/utils/radar.js";

test("degree days, solar yield, rain catchment, UV burn", () => {
  assert.deepEqual(degreeDays(28, 18), { mean: 23, heating: 0, cooling: 5 });
  assert.deepEqual(degreeDays(0, -10), { mean: -5, heating: 23, cooling: 0 });
  assert.equal(degreeDays(null, 0), null);
  // 7.2 MJ/m² = 2 kWh/m²; 5 kW ~25 m², 20% eff, 0.85 losses -> 8.5 kWh
  assert.equal(solarYieldKwh(7.2, 5), 8.5);
  assert.equal(solarYieldKwh(7.2, 0), null);
  assert.equal(rainCatchmentLitres(10, 100), 850);
  assert.equal(rainCatchmentLitres(null, 100), null);
  // UV 10, skin type 3 (MED 350): 350/(10*0.025)=1400s ≈ 23 min
  assert.equal(uvBurnMinutes(10, 3), 23);
  assert.ok(uvBurnMinutes(10, 1) < uvBurnMinutes(10, 6));
  assert.equal(uvBurnMinutes(0, 3), null);
  assert.equal(uvBurnMinutes(5, 9), null);
});

test("road risks and exposure guidance", () => {
  const icy = roadRisks(
    { temp: 0, dew_point: -0.5, humidity: 98, visibility: 600, precipitation: 0.4 },
    [{ temp: -2, precipitation: 0.2 }]);
  assert.equal(icy.blackIce, "High");
  assert.equal(icy.fog, "High");
  const clear = roadRisks(
    { temp: 18, dew_point: 8, humidity: 50, visibility: 24000, precipitation: 0 },
    [{ temp: 17, precipitation: 0 }]);
  assert.equal(clear.blackIce, "Minimal");
  assert.equal(clear.fog, "Low");
  assert.equal(roadRisks(null, []), null);

  assert.match(exposureGuidance({ temp: 34, feels_like: 38, uvi: 9 }).join(" "), /Heat/);
  assert.match(exposureGuidance({ temp: -25, feels_like: -32, uvi: 0 }).join(" "), /Extreme cold/);
  assert.match(exposureGuidance({ temp: 18, feels_like: 18, uvi: 2 }).join(" "), /No special/);
});

test("extra scores are sane and storm-safe", () => {
  const calm = extraScores({
    current: { temp: 24, feels_like: 24, wind_speed: 2, wind_gusts: 4, uvi: 5,
      visibility: 24000, snow_depth: 0, pressure_trend: -1.5,
      weather: [{ code: 0, description: "clear sky" }] },
    hourly: [{ precipProbability: 0 }], daily: [{}],
  });
  assert.deepEqual(calm.map(s => s.name), ["Drone flying", "Ski / snow", "Beach", "Fishing"]);
  assert.ok(calm.find(s => s.name === "Beach").score >= 8);
  const storm = extraScores({
    current: { temp: 20, feels_like: 20, wind_speed: 15, wind_gusts: 25, uvi: 0,
      visibility: 2000, weather: [{ code: 95, description: "thunderstorm" }] },
    hourly: [{ precipProbability: 90 }], daily: [{}],
  });
  assert.equal(storm.find(s => s.name === "Drone flying").score, 0);
  assert.deepEqual(extraScores(null), []);
});

test("sun position: London ON winter noon is low and south", () => {
  // 2026-12-30 17:00 UTC ≈ noon EST in London, ON.
  const dt = Date.parse("2026-12-30T17:00:00Z") / 1000;
  const sun = sunPosition(dt, 42.9849, -81.2453);
  assert.ok(sun.elevation > 18 && sun.elevation < 28, `elevation ${sun.elevation}`);
  assert.ok(sun.azimuth > 160 && sun.azimuth < 200, `azimuth ${sun.azimuth}`);
  assert.ok(sun.shadowPerMeter > 1.8);
  const night = sunPosition(Date.parse("2026-12-30T05:00:00Z") / 1000, 42.9849, -81.2453);
  assert.ok(night.elevation < 0);
  assert.equal(night.shadowPerMeter, null);
  assert.equal(sunPosition(null, 43, -81), null);
});

test("aurora chance by Kp and latitude", () => {
  assert.match(auroraChance(9, 43).label, /Likely|Possible overhead/);
  assert.match(auroraChance(1, 43).label, /Unlikely/);
  assert.match(auroraChance(4, 60).label, /Likely|Possible/);
  assert.equal(auroraChance(null, 43), null);
});

test("ensemble band percentiles and model agreement", () => {
  const hourly = { time: [1000, 4600] };
  for (let i = 1; i <= 10; i += 1) {
    hourly[`temperature_2m_member${String(i).padStart(2, "0")}`] = [i, i + 20];
  }
  const band = ensembleBand(hourly);
  assert.equal(band.length, 2);
  assert.equal(band[0].members, 10);
  assert.ok(band[0].p10 <= band[0].p50 && band[0].p50 <= band[0].p90);
  assert.equal(ensembleBand({ time: [1], temperature_2m_member01: [1] }), null);
  assert.equal(ensembleBand(null), null);

  const agree = modelAgreement([
    { name: "A", temps: [10, 11, 12] }, { name: "B", temps: [10.5, 11.5, 12.5] },
  ]);
  assert.equal(agree.meanSpread, 0.5);
  assert.match(agree.label, /agree well/);
  const disagree = modelAgreement([
    { name: "A", temps: [0, 0] }, { name: "B", temps: [8, 9] },
  ]);
  assert.match(disagree.label, /disagree/);
  assert.equal(modelAgreement([{ name: "A", temps: [1] }]), null);
});

test("marine normalization hides inland nulls, keeps coastal data", () => {
  assert.equal(normalizeMarine({ current: { wave_height: null, sea_surface_temperature: null } }), null);
  const coastal = normalizeMarine({ current: {
    wave_height: 3.14, wave_period: 10, sea_surface_temperature: 5.9,
    ocean_current_velocity: 0.4, sea_level_height_msl: 0.19 } });
  assert.equal(coastal.waveHeight, 3.14);
  assert.equal(coastal.seaSurfaceTemp, 5.9);
  assert.equal(normalizeMarine(null), null);
});

test("model normalization aligns from now and drops empty models", () => {
  const data = { hourly: {
    time: [0, 3600, 7200, 10800],
    temperature_2m_best_match: [1, 2, 3, 4],
    precipitation_best_match: [0, 0, 1, 0],
    temperature_2m_gem_seamless: [0, 1, 2, 3],
    precipitation_gem_seamless: [0, 0, 0, 0],
  } };
  const models = normalizeModels(data, 3600);
  assert.equal(models.length, 2);
  assert.deepEqual(models[0].temps, [2, 3, 4]);
  assert.equal(normalizeModels(null, 0), null);
  assert.equal(normalizeModels({ hourly: { time: [0] } }, 0), null);
});

test("Kp normalization from NOAA shapes", () => {
  const kp = normalizeKp(
    [{ time_tag: "2026-12-30T00:00:00", Kp: 4.33 }],
    [{ kp: 3, observed: "estimated" }, { kp: 5.67, observed: "predicted" },
     { kp: 9, observed: "observed" }]);
  assert.equal(kp.currentKp, 4.33);
  assert.equal(kp.forecastMaxKp, 5.67); // observed rows excluded from forecast
  assert.equal(normalizeKp(null, null), null);
});

test("archive month summary math", async (context) => {
  context.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    assert.equal(url.searchParams.get("start_date"), "2025-07-01");
    assert.equal(url.searchParams.get("end_date"), "2025-07-31");
    return Response.json({ daily: {
      time: Array.from({ length: 31 }, (_, i) => `2025-07-${i + 1}`),
      temperature_2m_max: Array(31).fill(28),
      temperature_2m_min: Array(31).fill(16),
      temperature_2m_mean: Array(31).fill(22),
      precipitation_sum: [...Array(10).fill(5), ...Array(21).fill(0)],
    } });
  });
  const summary = await getArchiveMonth(-81.2453, 42.9849, 2025, 7);
  assert.equal(summary.meanTemp, 22);
  assert.equal(summary.totalPrecip, 50);
  assert.equal(summary.wetDays, 10);
  assert.equal(summary.warmest, 28);
});

test("radar satellite frames normalize; tile URL format", () => {
  const normalized = normalizeRadarFrames({
    host: "https://tilecache.rainviewer.com",
    radar: { past: [{ time: 1, path: "/v2/radar/a" }], nowcast: [] },
    satellite: { infrared: [{ time: 2, path: "/v2/satellite/b" }] },
  });
  assert.equal(normalized.satellite.length, 1);
  assert.equal(
    satelliteTileUrl("https://tilecache.rainviewer.com", "/v2/satellite/b", 7, 35, 47),
    "https://tilecache.rainviewer.com/v2/satellite/b/256/7/35/47/0/0_0.png");
  const empty = normalizeRadarFrames({
    host: "https://tilecache.rainviewer.com",
    radar: { past: [{ time: 1, path: "/a" }] }, satellite: { infrared: [] },
  });
  assert.deepEqual(empty.satellite, []);
});
