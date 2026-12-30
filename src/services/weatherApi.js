// Open-Meteo is keyless for personal/non-commercial use. Convert the WMO
// response into the original app's weather structure to preserve its UI.
const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const AIR_QUALITY_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality";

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
export function weatherCondition(code, day = true) {
  const [icon, description] = CODES[code] || ["04", "conditions unavailable"];
  return { icon: icon + (day ? "d" : "n"), description, code: Number.isFinite(code) ? code : null };
}

function urlWithParams(endpoint, params) {
  return endpoint + "?" + new URLSearchParams(params).toString();
}

async function getJSON(url, signal) {
  // Bound waiting time even on a network connection that never responds.
  const timeout = AbortSignal.timeout(12000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  try {
    response = await fetch(url, { signal: requestSignal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(timeout.aborted ? "The weather service timed out. Please try again." : "Unable to contact the weather service. Check your connection and try again.");
  }
  if (!response.ok) {
    if (response.status === 429) throw new Error("Weather service is busy. Please try again shortly.");
    throw new Error("Weather service is temporarily unavailable. Please try again.");
  }
  const data = await response.json();
  if (data.error) throw new Error("Weather service could not return data for this request.");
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
        is_day: hourly.is_day?.[index],
        weather: [weatherCondition(hourly.weather_code?.[index], hourly.is_day?.[index] !== 0)],
      };
    });

  const forecastDays = daily.time.map((timestamp, index) => ({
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
    weather: [weatherCondition(daily.weather_code?.[index])],
  }));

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
      visibility: numeric(hourly.visibility?.[currentHourIndex]),
      uvi: numeric(hourly.uv_index?.[currentHourIndex]),
      sunrise: numeric(daily.sunrise?.[0]),
      sunset: numeric(daily.sunset?.[0]),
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
            weather: [weatherCondition(minutely.weather_code?.[index], current.is_day !== 0)],
          }))
          .filter(slot => slot.dt >= current.time - 900)
          .slice(0, 9)
      : [],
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
  return {
    us_aqi: numeric(current.us_aqi),
    pm2_5: numeric(current.pm2_5),
    pm10: numeric(current.pm10),
    pollen: Object.keys(pollen).length ? pollen : null,
    dt: numeric(current.time),
  };
}

export async function getAirQuality(lon, lat, signal) {
  const data = await getJSON(urlWithParams(AIR_QUALITY_ENDPOINT, {
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "us_aqi,pm2_5,pm10,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen",
    timezone: "auto", timeformat: "unixtime",
  }), signal);
  return normalizeAirQuality(data);
}

export default async function getWeather(lon, lat, signal) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new Error("Enter a valid location.");
  }
  // Air quality rides along in parallel but is never fatal: a failure or a
  // region without coverage just leaves the card "unavailable".
  const airQualityPromise = getAirQuality(lon, lat, signal).catch(() => null);
  const data = await getJSON(urlWithParams(FORECAST_ENDPOINT, {
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,weather_code,cloud_cover,surface_pressure,is_day",
    hourly: "temperature_2m,apparent_temperature,precipitation_probability,precipitation,dew_point_2m,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,weather_code,is_day,uv_index",
    minutely_15: "precipitation,rain,snowfall,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_gusts_10m_max,sunrise,sunset",
    timezone: "auto", wind_speed_unit: "ms", timeformat: "unixtime", forecast_days: "14",
  }), signal);
  const weather = normalizeWeather(data);
  weather.airQuality = await airQualityPromise;
  return weather;
}
