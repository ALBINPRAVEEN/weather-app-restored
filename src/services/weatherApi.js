// Open-Meteo is keyless for personal/non-commercial use. Convert the WMO
// response into the original app's weather structure to preserve its UI.
const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";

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
  return { icon: icon + (day ? "d" : "n"), description };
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
  const { current, hourly, daily, timezone } = data;
  if (!current || !hourly?.time?.length || !daily?.time?.length || !timezone ||
      !Number.isFinite(current.time) || !Number.isFinite(current.temperature_2m)) {
    throw new Error("Weather data is incomplete. Please try again.");
  }

  // Match hourly UV data to the current observation and display the next 48 hours.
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
        weather: [weatherCondition(hourly.weather_code?.[index], hourly.is_day?.[index] !== 0)],
      };
    });

  const forecastDays = daily.time.map((timestamp, index) => ({
    dt: timestamp,
    temp: {
      max: numeric(daily.temperature_2m_max?.[index]),
      min: numeric(daily.temperature_2m_min?.[index]),
    },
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
      clouds: numeric(current.cloud_cover),
      pressure: numeric(current.surface_pressure),
      uvi: numeric(hourly.uv_index?.[currentHourIndex]),
      sunrise: numeric(daily.sunrise?.[0]),
      sunset: numeric(daily.sunset?.[0]),
      is_day: current.is_day,
      weather: [weatherCondition(current.weather_code, current.is_day !== 0)],
    },
    hourly: forecastHours,
    daily: forecastDays,
  };
}

export default async function getWeather(lon, lat, signal) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new Error("Enter a valid location.");
  }
  const data = await getJSON(urlWithParams(FORECAST_ENDPOINT, {
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,cloud_cover,surface_pressure,is_day",
    hourly: "temperature_2m,weather_code,is_day,uv_index",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
    timezone: "auto", wind_speed_unit: "ms", timeformat: "unixtime", forecast_days: "7",
  }), signal);
  return normalizeWeather(data);
}
