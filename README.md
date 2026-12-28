# Weather App

A responsive React dashboard with current conditions, hourly forecasts and a seven-day outlook. Uses Open-Meteo for weather and city search without API keys or a backend.

## Features

- City search and optional browser geolocation
- Current temperature, feels-like, condition and local day/time
- Celsius/Fahrenheit conversion and automatic day/night appearance
- Hourly carousel and seven-day high/low forecast
- Humidity, wind, sunrise/sunset, clouds, UV index and pressure
- Loading, retry and stale-data handling
- Original weather icon assets served locally

## Getting started

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

## Project structure

```text
src/
  components/   Weather dashboard and reusable presentation components
  config/       Default location, units and refresh interval
  hooks/        Forecast loading, refresh and error state
  services/     Open-Meteo requests and response normalization
  styles/       Responsive layout and light/dark appearance
  utils/        Date, temperature and geolocation helpers
  App.jsx       Dashboard composition
  main.jsx      React entry point
public/
  weather_icons/ Original PNG weather artwork
test/           Unit and API contract tests
index.html      HTML entry point
```

## Testing and building

```sh
npm test
npm run build
npm run preview
```

Vite generates browser-ready JavaScript and CSS in `dist/`. The output directory and installed dependencies are ignored by Git; never edit or commit generated bundles.

## Deployment

Import this repository using the Vite preset on Vercel. The included `vercel.json` installs the locked dependencies, runs tests and builds to `dist/`. Both the root and the previous `/weather/` URL are supported.

For Cloudflare Pages use the same repository, Node.js 22+, build command `npm test && npm run build`, and output directory `dist`. No environment variables are required.

For a static site hosted under a subdirectory, run `WEATHER_BASE=/weather/ npm run build` and publish the generated files to that subdirectory.

## Weather data and privacy

Weather and geocoding are provided by [Open-Meteo](https://open-meteo.com/). The keyless service has [usage limits and terms](https://open-meteo.com/en/terms). City searches and selected coordinates are sent to Open-Meteo; location permission is requested only after pressing the location button. The original Google Fonts and Font Awesome styles are loaded from their respective CDNs. Forecasts are estimates, not official severe-weather alerts.
