// The app opens on London, Ontario, Canada (not London, UK).
export const DEFAULT_LOCATION = Object.freeze({
  name: "London",
  region: "Ontario",
  country: "CA",
  countryName: "Canada",
  timezone: "America/Toronto",
  lat: 42.9849,
  lon: -81.2453,
});

export const DEFAULT_UNIT = "C";
export const DEFAULT_WIND_UNIT = "km/h";
export const DEFAULT_THEME = "auto"; // auto | light | dark
export const REFRESH_INTERVAL_MS = 60 * 60 * 1000;
