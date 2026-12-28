import { test } from "node:test";
import assert from "node:assert/strict";
import getWeather, { normalizeWeather, weatherCondition, searchPlaces } from "../src/services/weatherApi.js";

const t = 1798471800;
const fixture = {
  timezone: "America/Toronto",
  current: { time: t, temperature_2m: 3.2, apparent_temperature: -1.5, relative_humidity_2m: 80,
    wind_speed_10m: 4.87, weather_code: 3, cloud_cover: 100, surface_pressure: 1013.3, is_day: 1 },
  hourly: { time: [t-1800, t+1800, t+5400], temperature_2m: [3, 4, 5],
    weather_code: [3, 0, 73], uv_index: [0.1, 1, 0], is_day: [1, 1, 0] },
  daily: { time: [t-36000, t+50400], weather_code: [3, 73], temperature_2m_max: [5, 2],
    temperature_2m_min: [0, -4], sunrise: [t-10000, t+76400], sunset: [t+10000, t+96400] },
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
    assert.equal(url.hostname, "api.open-meteo.com");
    assert.equal(url.searchParams.get("wind_speed_unit"), "ms");
    assert.equal(url.searchParams.get("timeformat"), "unixtime");
    assert.equal(url.searchParams.has("apikey"), false);
    return Response.json(fixture);
  });
  assert.equal((await getWeather(-79.38, 43.65)).current.temp, 3.2);
  await assert.rejects(getWeather(200, 43.65), /valid location/);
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
