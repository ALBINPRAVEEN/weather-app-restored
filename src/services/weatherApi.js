// Open-Meteo is keyless for personal/non-commercial use. Convert the WMO
// response into the original app's weather structure to preserve its UI.
import { normalizeRadarFrames } from "../utils/radar.js";
import { getMarine, getElevation, getModelComparison, getEnsemble, getKpIndex, getRiverDischarge } from "./extrasApi.js";

const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const AIR_QUALITY_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality";
const ARCHIVE_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive";
const RADAR_ENDPOINT = "https://api.rainviewer.com/public/weather-maps.json";

const CODES = {
  0: ["01", "clear sky"], 1: ["02", "mainly clear"], 2: ["03", "partly cloudy"],
  3: ["04", "overcast"], 45: ["50", "fog"], 48: ["50", "freezing fog"],
  51: ["09", "light drizzle"], 53: ["09", "drizzle"], 55: ["09", "dense drizzle"],
  56: ["09", "light freezing drizzle"], 57: ["09", "freezing drizzle"],
  61: ["10", "light rain"], 63: ["10", "moderate rain"], 65: ["10", "heavy rain"],
  66: ["10", "light freezing rain"], 67: ["10", "freezing rain"],
  71: ["13", "light snowfall"], 73: ["13", "snowfall"], 75: ["13", "heavy snowfall"],
  77: ["13", "snow grains"], 80: ["09", "light rain showers"], 81: ["09", "rain showers"],
  82: ["09", "heavy rain showers"], 85: ["13", "light snow showers"], 86: ["13", "heavy snow showers"],
  95: ["11", "thunderstorm"], 96: ["11", "thunderstorm with hail"], 99: ["11", "thunderstorm with heavy hail"],
};
/** Every WMO code Open-Meteo can return (audited in tests). */
export const WEATHER_CODES = Object.keys(CODES).map(Number);

export function weatherCondition(code, day = true) {
  const [icon, description] = CODES[code] || ["04", "conditions unavailable"];
  return { icon: icon + (day ? "d" : "n"), description, code: Number.isFinite(code) ? code : null };
}

function urlWithParams(endpoint, params) {
  return endpoint + "?" + new URLSearchParams(params).toString();
}

async function getJSON(url, signal) {
  // Bound waiting time even on a network connection that never responds.
  const timeout = AbortSignal.timeout ? AbortSignal.timeout(12000) : null;
  const requestSignal = signal && timeout && AbortSignal.any
    ? AbortSignal.any([signal, timeout]) : (signal || timeout || undefined);
  let response;
  try {
    response = await fetch(url, { signal: requestSignal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(timeout?.aborted ? "The weather service timed out. Please try again." : "Unable to contact the weather service. Check your connection and try again.");
  }
  if (!response.ok) {
    if (response.status === 429) throw new Error("Weather service is busy. Please try again shortly.");
    throw new Error("Weather service is temporarily unavailable. Please try again.");
  }
  let data;
  try { data = await response.json(); } catch {
    throw new Error("Weather service returned an unreadable response. Please try again.");
  }
  if (!data || typeof data !== "object" || data.error) {
    throw new Error("Weather service could not return data for this request.");
  }
  return data;
}

export async function searchPlaces(query, signal) {
  if (query.trim().length < 2) return [];
  const data = await getJSON(urlWithParams(GEOCODING_ENDPOINT, {
    name: query.trim(), count: "8", language: "en", format: "json",
  }), signal);
  return (data.results || []).filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)).map(p => ({
    id: p.id, name: p.name, region: p.admin1 || "", country: p.country_code || "",
    countryName: p.country || "", lat: p.latitude, lon: p.longitude,
  }));
}

const numeric = value => Number.isFinite(value) ? value : null;
export function normalizeWeather(data) {
  const { current, hourly, daily, minutely_15: minutely, timezone } = data || {};
  if (!current || !hourly?.time?.length || !daily?.time?.length || !timezone ||
      !Number.isFinite(current.time) || !Number.isFinite(current.temperature_2m)) {
    throw new Error("Weather data is incomplete. Please try again.");
  }

  // Match hourly-only fields to the current observation; display next 48 hours.
  const nextHourIndex = hourly.time.findIndex(time => time > current.time);
  const currentHourIndex = nextHourIndex < 0
    ? hourly.time.length - 1
    : Math.max(0, nextHourIndex - 1);
  const forecastStart = hourly.time.findIndex(time => time >= current.time);
  const forecastHours = forecastStart < 0 ? [] : hourly.time
    .slice(forecastStart, forecastStart + 48)
    .map((timestamp, offset) => {
      const index = forecastStart + offset;
      return {
        dt: timestamp,
        temp: numeric(hourly.temperature_2m?.[index]),
        feels_like: numeric(hourly.apparent_temperature?.[index]),
        precipProbability: numeric(hourly.precipitation_probability?.[index]),
        precipitation: numeric(hourly.precipitation?.[index]),
        dew_point: numeric(hourly.dew_point_2m?.[index]),
        visibility: numeric(hourly.visibility?.[index]),
        wind_speed: numeric(hourly.wind_speed_10m?.[index]),
        wind_direction: numeric(hourly.wind_direction_10m?.[index]),
        wind_gusts: numeric(hourly.wind_gusts_10m?.[index]),
        uvi: numeric(hourly.uv_index?.[index]),
        pressure: numeric(hourly.pressure_msl?.[index]),
        humidity: numeric(hourly.relative_humidity_2m?.[index]),
        cloud_cover: numeric(hourly.cloud_cover?.[index]),
        rain: numeric(hourly.rain?.[index]),
        snowfall: numeric(hourly.snowfall?.[index]),
        shortwave: numeric(hourly.shortwave_radiation?.[index]),
        soil_temp: numeric(hourly.soil_temperature_0cm?.[index]),
        soil_moisture: numeric(hourly.soil_moisture_0_to_1cm?.[index]),
        cloud_low: numeric(hourly.cloud_cover_low?.[index]),
        cloud_mid: numeric(hourly.cloud_cover_mid?.[index]),
        cloud_high: numeric(hourly.cloud_cover_high?.[index]),
        snow_depth: numeric(hourly.snow_depth?.[index]),
        freezing_level: numeric(hourly.freezing_level_height?.[index]),
        cape: numeric(hourly.cape?.[index]),
        lifted_index: numeric(hourly.lifted_index?.[index]),
        is_day: hourly.is_day?.[index],
        weather: [weatherCondition(hourly.weather_code?.[index], hourly.is_day?.[index] !== 0)],
      };
    });

  // With past_days, daily[0] is in the past; today is the last daily
  // timestamp at or before now (daily times are local midnights).
  let todayIndex = 0;
  daily.time.forEach((timestamp, index) => {
    if (timestamp <= current.time) todayIndex = index;
  });
  const forecastDays = daily.time.slice(todayIndex).map((timestamp, offset) => {
    const index = todayIndex + offset;
    return {
    dt: timestamp,
    temp: {
      max: numeric(daily.temperature_2m_max?.[index]),
      min: numeric(daily.temperature_2m_min?.[index]),
    },
    feels_like: {
      max: numeric(daily.apparent_temperature_max?.[index]),
      min: numeric(daily.apparent_temperature_min?.[index]),
    },
    precipitation_sum: numeric(daily.precipitation_sum?.[index]),
    precip_probability_max: numeric(daily.precipitation_probability_max?.[index]),
    uv_max: numeric(daily.uv_index_max?.[index]),
    wind_gusts_max: numeric(daily.wind_gusts_10m_max?.[index]),
    sunrise: numeric(daily.sunrise?.[index]),
    sunset: numeric(daily.sunset?.[index]),
    sunshine_duration: numeric(daily.sunshine_duration?.[index]),
    shortwave_sum: numeric(daily.shortwave_radiation_sum?.[index]),
    evapotranspiration: numeric(daily.et0_fao_evapotranspiration?.[index]),
    daylight_duration: numeric(daily.daylight_duration?.[index]),
    precip_hours: numeric(daily.precipitation_hours?.[index]),
    uv_clear_sky_max: numeric(daily.uv_index_clear_sky_max?.[index]),
    wind_direction_dominant: numeric(daily.wind_direction_10m_dominant?.[index]),
    // Daily icon is the daytime glyph, except polar night (no daylight).
    weather: [weatherCondition(daily.weather_code?.[index],
      !(Number.isFinite(daily.daylight_duration?.[index]) &&
        daily.daylight_duration[index] <= 60))],
    };
  });

  return {
    timezone,
    current: {
      dt: current.time,
      temp: current.temperature_2m,
      feels_like: numeric(current.apparent_temperature),
      humidity: numeric(current.relative_humidity_2m),
      wind_speed: numeric(current.wind_speed_10m),
      wind_direction: numeric(current.wind_direction_10m),
      wind_gusts: numeric(current.wind_gusts_10m),
      precipitation: numeric(current.precipitation),
      clouds: numeric(current.cloud_cover),
      pressure: numeric(current.surface_pressure),
      dew_point: numeric(hourly.dew_point_2m?.[currentHourIndex]),
      soil_temp: numeric(hourly.soil_temperature_0cm?.[currentHourIndex]),
      soil_moisture: numeric(hourly.soil_moisture_0_to_1cm?.[currentHourIndex]),
      shortwave: numeric(hourly.shortwave_radiation?.[currentHourIndex]),
      cloud_low: numeric(hourly.cloud_cover_low?.[currentHourIndex]),
      cloud_mid: numeric(hourly.cloud_cover_mid?.[currentHourIndex]),
      cloud_high: numeric(hourly.cloud_cover_high?.[currentHourIndex]),
      snow_depth: numeric(hourly.snow_depth?.[currentHourIndex]),
      freezing_level: numeric(hourly.freezing_level_height?.[currentHourIndex]),
      cape: numeric(hourly.cape?.[currentHourIndex]),
      lifted_index: numeric(hourly.lifted_index?.[currentHourIndex]),
      boundary_layer: numeric(hourly.boundary_layer_height?.[currentHourIndex]),
      vpd: numeric(hourly.vapour_pressure_deficit?.[currentHourIndex]),
      direct_radiation: numeric(hourly.direct_radiation?.[currentHourIndex]),
      diffuse_radiation: numeric(hourly.diffuse_radiation?.[currentHourIndex]),
      soil_temp_6: numeric(hourly.soil_temperature_6cm?.[currentHourIndex]),
      soil_temp_18: numeric(hourly.soil_temperature_18cm?.[currentHourIndex]),
      soil_moisture_1_3: numeric(hourly.soil_moisture_1_to_3cm?.[currentHourIndex]),
      soil_moisture_3_9: numeric(hourly.soil_moisture_3_to_9cm?.[currentHourIndex]),
      visibility: numeric(hourly.visibility?.[currentHourIndex]),
      uvi: numeric(hourly.uv_index?.[currentHourIndex]),
      sunrise: numeric(daily.sunrise?.[todayIndex]),
      sunset: numeric(daily.sunset?.[todayIndex]),
      is_day: current.is_day,
      // Pressure change over the last ~3 hours, from hourly pressure_msl.
      pressure_trend: (() => {
        const now = numeric(hourly.pressure_msl?.[currentHourIndex]);
        const before = numeric(hourly.pressure_msl?.[currentHourIndex - 3]);
        return now !== null && before !== null ? Math.round((now - before) * 10) / 10 : null;
      })(),
      weather: [weatherCondition(current.weather_code, current.is_day !== 0)],
    },
    hourly: forecastHours,
    daily: forecastDays,
    // Next ~2 hours in 15-minute slots; empty where the model has no
    // minutely data for the location (UI hides the nowcast then).
    minutely: Array.isArray(minutely?.time)
      ? minutely.time
          .map((timestamp, index) => ({
            dt: timestamp,
            precipitation: numeric(minutely.precipitation?.[index]),
            rain: numeric(minutely.rain?.[index]),
            snowfall: numeric(minutely.snowfall?.[index]),
            weather: [weatherCondition(minutely.weather_code?.[index], (() => {
              const rise = daily.sunrise?.[todayIndex];
              const set = daily.sunset?.[todayIndex];
              if (Number.isFinite(rise) && Number.isFinite(set) && set > rise &&
                  set - rise < 86340) return timestamp >= rise && timestamp < set;
              return current.is_day !== 0;
            })())],
          }))
          .filter(slot => slot.dt + 900 > current.time)
          .slice(0, 8)
      : [],
    // Same hour yesterday, from past_days hourly data (null if absent).
    history: (() => {
      const target = current.time - 86400;
      let best = null;
      hourly.time.forEach((timestamp, index) => {
        const temp = numeric(hourly.temperature_2m?.[index]);
        if (temp === null) return;
        if (!best || Math.abs(timestamp - target) < Math.abs(best.dt - target)) {
          best = { dt: timestamp, temp };
        }
      });
      return {
        yesterdayTemp: best && Math.abs(best.dt - target) <= 5400 ? best.temp : null,
        yesterdayDt: best && Math.abs(best.dt - target) <= 5400 ? best.dt : null,
        lastYearTemp: null,
        lastYearDate: null,
      };
    })(),
    airQuality: null,
  };
}

export function normalizeAirQuality(data) {
  const current = data?.current;
  if (!current || (!Number.isFinite(current.us_aqi) &&
      !Number.isFinite(current.pm2_5) && !Number.isFinite(current.pm10))) {
    return null;
  }
  // Pollen is Europe-only in Open-Meteo; include only values actually
  // returned (never fake zeros elsewhere).
  const pollen = {};
  for (const key of ["alder_pollen", "birch_pollen", "grass_pollen",
    "mugwort_pollen", "olive_pollen", "ragweed_pollen"]) {
    if (Number.isFinite(current[key])) pollen[key.replace("_pollen", "")] = current[key];
  }
  // Pollen peak over the next 24h from hourly series, when present.
  let pollenPeak = null;
  const hourlyPollen = data?.hourly;
  if (hourlyPollen?.time?.length) {
    const start = Math.max(0, hourlyPollen.time.findIndex(t => t >= (current.time ?? 0)));
    for (const key of Object.keys(hourlyPollen)) {
      if (!key.endsWith("_pollen")) continue;
      const values = hourlyPollen[key].slice(start, start + 24).filter(Number.isFinite);
      if (values.length) {
        const peak = Math.max(...values);
        if (!pollenPeak || peak > pollenPeak.value) {
          pollenPeak = { species: key.replace("_pollen", ""), value: Math.round(peak) };
        }
      }
    }
  }
  return {
    us_aqi: numeric(current.us_aqi),
    european_aqi: numeric(current.european_aqi),
    carbon_monoxide: numeric(current.carbon_monoxide),
    nitrogen_dioxide: numeric(current.nitrogen_dioxide),
    sulphur_dioxide: numeric(current.sulphur_dioxide),
    ozone: numeric(current.ozone),
    dust: numeric(current.dust),
    aerosol_optical_depth: numeric(current.aerosol_optical_depth),
    ammonia: numeric(current.ammonia),
    pollenPeak,
    pm2_5: numeric(current.pm2_5),
    pm10: numeric(current.pm10),
    pollen: Object.keys(pollen).length ? pollen : null,
    dt: numeric(current.time),
  };
}

export async function getAirQuality(lon, lat, signal) {
  const data = await getJSON(urlWithParams(AIR_QUALITY_ENDPOINT, {
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "us_aqi,european_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,aerosol_optical_depth,ammonia,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen",
    hourly: "alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen",
    timezone: "auto", timeformat: "unixtime",
  }), signal);
  return normalizeAirQuality(data);
}

/** Same calendar date last year, same local hour, from the archive API. */
export async function getLastYearTemp(lon, lat, currentDt, timezone, signal) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", hourCycle: "h23",
  }).formatToParts(currentDt * 1000);
  const get = type => parts.find(part => part.type === type)?.value;
  const year = Number(get("year")) - 1;
  let month = get("month");
  let day = get("day");
  if (month === "02" && day === "29") day = "28"; // last year may not be leap
  const date = `${year}-${month}-${day}`;
  const hour = Math.min(23, Number(get("hour")) || 0);
  const data = await getJSON(urlWithParams(ARCHIVE_ENDPOINT, {
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    start_date: date, end_date: date,
    hourly: "temperature_2m", timezone: "auto", timeformat: "unixtime",
  }), signal);
  const temp = numeric(data?.hourly?.temperature_2m?.[hour]);
  return temp === null ? null : { temp, date };
}

/** RainViewer radar frames (past + nowcast when available). */
export async function getRadarFrames(signal) {
  return normalizeRadarFrames(await getJSON(RADAR_ENDPOINT, signal));
}

export default async function getWeather(lon, lat, signal, { extras = true } = {}) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new Error("Enter a valid location.");
  }
  // Air quality rides along in parallel but is never fatal: a failure or a
  // region without coverage just leaves the card "unavailable".
  const airQualityPromise = extras ? getAirQuality(lon, lat, signal).catch(() => null) : Promise.resolve(null);
  const data = await getJSON(urlWithParams(FORECAST_ENDPOINT, {
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,weather_code,cloud_cover,surface_pressure,is_day",
    hourly: "temperature_2m,apparent_temperature,precipitation_probability,precipitation,rain,snowfall,dew_point_2m,relative_humidity_2m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,weather_code,is_day,uv_index,shortwave_radiation,direct_radiation,diffuse_radiation,snow_depth,freezing_level_height,cape,lifted_index,boundary_layer_height,vapour_pressure_deficit,soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm",
    minutely_15: "precipitation,rain,snowfall,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,precipitation_hours,uv_index_max,uv_index_clear_sky_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,sunshine_duration,daylight_duration,shortwave_radiation_sum,et0_fao_evapotranspiration",
    timezone: "auto", wind_speed_unit: "ms", timeformat: "unixtime", forecast_days: "14", past_days: "2",
  }), signal);
  const weather = normalizeWeather(data);
  weather.airQuality = await airQualityPromise;
  weather.extras = null;
  if (extras) {
    // Batch-3 extras in parallel, each non-fatal (card hides on failure).
    const settle = promise => promise.catch(() => null);
    const [marine, elevation, models, ensemble, kp, river] = await Promise.all([
      settle(getMarine(lon, lat, signal)),
      settle(getElevation(lon, lat, signal)),
      settle(getModelComparison(lon, lat, weather.current.dt, signal)),
      settle(getEnsemble(lon, lat, weather.current.dt, signal)),
      settle(getKpIndex(signal)),
      settle(getRiverDischarge(lon, lat, signal)),
    ]);
    if (signal?.aborted) throw new Error("aborted");
    weather.extras = { marine, elevation, models, ensemble, kp, river };
  }
  // Last-year comparison rides along too, never fatal.
  try {
    const lastYear = extras
      ? await getLastYearTemp(lon, lat, weather.current.dt, weather.timezone, signal)
      : null;
    if (lastYear) {
      weather.history.lastYearTemp = lastYear.temp;
      weather.history.lastYearDate = lastYear.date;
    }
  } catch {
    if (signal?.aborted) throw new Error("aborted");
    // Archive unavailable — the chip simply doesn't show.
  }
  return weather;
}
