import { test } from "node:test";
import assert from "node:assert/strict";
import getWeather, { normalizeAirQuality, normalizeWeather, weatherCondition, searchPlaces } from "../src/services/weatherApi.js";

const t = 1798471800;
const fixture = {
  timezone: "America/Toronto",
  current: { time: t, temperature_2m: 3.2, apparent_temperature: -1.5, relative_humidity_2m: 80,
    wind_speed_10m: 4.87, wind_direction_10m: 270, wind_gusts_10m: 9.2, precipitation: 0.4,
    weather_code: 3, cloud_cover: 100, surface_pressure: 1013.3, is_day: 1 },
  hourly: { time: [t-10800, t-7200, t-3600, t-1800, t+1800, t+5400],
    temperature_2m: [1, 2, 2.5, 3, 4, 5], apparent_temperature: [-3, -2, -2, -1, 0, 1],
    precipitation_probability: [10, 20, 30, 40, 80, 90], precipitation: [0, 0, 0.1, 0.2, 1.2, 2],
    dew_point_2m: [-1, -1, 0, 0.5, 1, 1], visibility: [20000, 18000, 15000, 12000, 8000, 4000],
    wind_speed_10m: [3, 3.5, 4, 4.87, 6, 7], wind_direction_10m: [250, 260, 265, 270, 280, 290],
    wind_gusts_10m: [6, 7, 8, 9.2, 12, 14], pressure_msl: [1010, 1011, 1012, 1013.3, 1014, 1015],
    weather_code: [3, 3, 3, 3, 0, 73], uv_index: [0, 0, 0.05, 0.1, 1, 0],
    is_day: [1, 1, 1, 1, 1, 0] },
  daily: { time: [t-36000, t+50400], weather_code: [3, 73], temperature_2m_max: [5, 2],
    temperature_2m_min: [0, -4], apparent_temperature_max: [2, -3], apparent_temperature_min: [-4, -9],
    precipitation_sum: [3.4, 8], precipitation_probability_max: [80, 95], uv_index_max: [1.2, 0.8],
    wind_gusts_10m_max: [14, 18], sunrise: [t-10000, t+76400], sunset: [t+10000, t+96400] },
  minutely_15: { time: [t-900, t, t+900, t+1800], precipitation: [0, 0.2, 0.5, 0],
    rain: [0, 0.2, 0.5, 0], snowfall: [0, 0, 0, 0], weather_code: [3, 61, 61, 3] },
};

test("normalizes Open-Meteo response using the original UI shape", () => {
  const weather = normalizeWeather(fixture);
  assert.equal(weather.timezone, "America/Toronto");
  assert.equal(weather.current.temp, 3.2);
  assert.equal(weather.current.wind_speed, 4.87);
  assert.equal(weather.current.uvi, 0.1);
  assert.equal(weather.current.weather[0].icon, "04d");
  assert.equal(weather.hourly.length, 2);
  assert.equal(weather.hourly[0].dt, t+1800);
  assert.equal(weather.hourly[1].weather[0].icon, "13n");
  assert.deepEqual(weather.daily[1].temp, {min: -4, max: 2});
  // Extended fields
  assert.equal(weather.current.wind_direction, 270);
  assert.equal(weather.current.wind_gusts, 9.2);
  assert.equal(weather.current.precipitation, 0.4);
  assert.equal(weather.current.dew_point, 0.5);
  assert.equal(weather.current.visibility, 12000);
  assert.equal(weather.current.pressure_trend, 3.3);
  assert.equal(weather.current.weather[0].code, 3);
  assert.equal(weather.hourly[0].precipProbability, 80);
  assert.equal(weather.hourly[0].precipitation, 1.2);
  assert.deepEqual(weather.daily[0].feels_like, {max: 2, min: -4});
  assert.equal(weather.daily[0].precip_probability_max, 80);
  assert.equal(weather.daily[0].uv_max, 1.2);
  assert.equal(weather.daily[1].sunset, t+96400);
  assert.equal(weather.minutely.length, 3); // elapsed slot excluded
  assert.equal(weather.minutely[0].dt, t);
  assert.equal(weather.airQuality, null);
});

test("weather codes cover day, night and unknown conditions", () => {
  assert.equal(weatherCondition(0, false).icon, "01n");
  assert.equal(weatherCondition(95).icon, "11d");
  assert.equal(weatherCondition(48).icon, "50d");
  assert.equal(weatherCondition(999).description, "conditions unavailable");
});

test("missing nonessential metrics remain unavailable rather than becoming fake zeros", () => {
  const data = structuredClone(fixture);
  data.current.relative_humidity_2m = null;
  data.daily.sunrise[0] = null;
  const weather = normalizeWeather(data);
  assert.equal(weather.current.humidity, null);
  assert.equal(weather.current.sunrise, null);
  assert.throws(() => normalizeWeather({}), /incomplete/);
});

test("API request is keyless, uses m/s and epoch timestamps", async (context) => {
  context.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    assert.equal(url.searchParams.has("apikey"), false);
    assert.equal(url.searchParams.get("timeformat"), "unixtime");
    if (url.hostname === "air-quality-api.open-meteo.com") {
      assert.match(url.searchParams.get("current"), /us_aqi/);
      return Response.json({current: {time: t, us_aqi: 42, pm2_5: 9.1, pm10: 14}});
    }
    if (["marine-api.open-meteo.com","ensemble-api.open-meteo.com","flood-api.open-meteo.com","services.swpc.noaa.gov"].includes(url.hostname)) {
      return Response.json({});
    }
    if (url.hostname === "archive-api.open-meteo.com") {
      assert.match(url.searchParams.get("start_date"), /^\d{4}-\d{2}-\d{2}$/);
      return Response.json({hourly: {temperature_2m: Array(24).fill(-2)}});
    }
    assert.equal(url.hostname, "api.open-meteo.com");
    assert.equal(url.searchParams.get("wind_speed_unit"), "ms");
    assert.equal(url.searchParams.get("forecast_days"), "14");
    assert.match(url.searchParams.get("hourly"), /precipitation_probability/);
    assert.match(url.searchParams.get("minutely_15"), /precipitation/);
    assert.match(url.searchParams.get("daily"), /uv_index_max/);
    assert.equal(url.searchParams.get("past_days"), "2");
    assert.match(url.searchParams.get("hourly"), /soil_temperature_0cm/);
    assert.match(url.searchParams.get("daily"), /sunshine_duration/);
    return Response.json(fixture);
  });
  const weather = await getWeather(-79.38, 43.65);
  assert.equal(weather.current.temp, 3.2);
  assert.equal(weather.airQuality.us_aqi, 42);
  assert.equal(weather.airQuality.pm2_5, 9.1);
  assert.equal(weather.airQuality.european_aqi, null);
  assert.equal(weather.airQuality.pollen, null);
  await assert.rejects(getWeather(200, 43.65), /valid location/);
});

test("air quality failure is non-fatal and pollen only appears when returned", async (context) => {
  context.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    if (url.hostname === "air-quality-api.open-meteo.com") {
      return new Response(null, {status: 500});
    }
    if (url.hostname !== "api.open-meteo.com") return Response.json({});
    return Response.json(fixture);
  });
  const weather = await getWeather(-79.38, 43.65);
  assert.equal(weather.current.temp, 3.2);
  assert.equal(weather.airQuality, null);

  assert.equal(normalizeAirQuality({current: {us_aqi: null, pm2_5: null, pm10: null}}), null);
  const withPollen = normalizeAirQuality({current: {time: t, us_aqi: 30, pm2_5: 5, pm10: 8,
    grass_pollen: 22, birch_pollen: null}});
  assert.deepEqual(withPollen.pollen, {grass: 22});
});

test("empty place search and rate limit are handled cleanly", async (context) => {
  context.mock.method(globalThis, "fetch", async () => Response.json({}));
  assert.deepEqual(await searchPlaces("Not a city"), []);
  assert.deepEqual(await searchPlaces(""), []);
  context.mock.restoreAll();
  context.mock.method(globalThis, "fetch", async () => new Response(null, {status: 429}));
  await assert.rejects(getWeather(-79.38, 43.65), /busy/);
});

test("search returns distinct place coordinates including region and country", async (context) => {
  context.mock.method(globalThis, "fetch", async input => {
    assert.equal(new URL(input).searchParams.get("name"), "Toronto");
    return Response.json({results: [{id: 1, name: "Toronto", admin1: "Ontario", country_code: "CA", country: "Canada", latitude: 43.7, longitude: -79.4}]});
  });
  assert.deepEqual(await searchPlaces(" Toronto "), [{id: 1, name: "Toronto", region: "Ontario", country: "CA", countryName: "Canada", lat: 43.7, lon: -79.4}]);
});
