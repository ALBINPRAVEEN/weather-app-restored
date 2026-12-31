<div align="center">

# 🌦️ Weather

**A fast, beautiful weather dashboard — clean by default, everything one tap away.**

[![Live](https://img.shields.io/badge/live-weather.albinpraveen.com-1f6fd0?style=for-the-badge)](https://weather.albinpraveen.com)
[![React](https://img.shields.io/badge/React-19-61dafb?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-7-646cff?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![PWA](https://img.shields.io/badge/PWA-installable-5a0fc8?style=for-the-badge)](https://weather.albinpraveen.com)
[![No API keys](https://img.shields.io/badge/API_keys-none_needed-2ea44f?style=for-the-badge)](#data-sources)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

[Open the app](https://weather.albinpraveen.com) ·
[Simple view](https://weather.albinpraveen.com/?view=simple) ·
[All features](https://weather.albinpraveen.com/?view=all) ·
[Embed widget](https://weather.albinpraveen.com/?embed=1) ·
[Kiosk mode](https://weather.albinpraveen.com/?kiosk=1)

</div>

![Weather dashboard — Simple view on desktop, London, Ontario](docs/screenshots/desktop-simple.svg)

## What is this?

A responsive, installable weather app that opens on **London, Ontario, Canada**
and works for any place on Earth. No backend, no accounts, no API keys —
everything runs in your browser on free, keyless weather APIs.

The header has one big choice:

- **Simple** — the clean dashboard: current conditions, hourly forecast,
  today's highlights and the week ahead. Fast, calm, nothing extra.
- **All features** — the full toolbox: radar & satellite, charts, air
  quality, forecast-model comparison, scores & calculators, world clock
  and more. Every module can be shown, hidden and reordered.

Your choice is remembered. New visitors start in Simple.

## Screenshots

| All features (dark) | Phone |
| --- | --- |
| ![All features view in dark theme with 24-hour chart](docs/screenshots/desktop-all-dark.svg) | ![Simple view on a phone](docs/screenshots/phone-simple.svg) |

*Real captures of the app showing live London, Ontario weather.*

## Features

### 🌤️ The essentials (Simple)
- Current temperature, feels-like, condition and local time, with a
  **dynamic sky** that follows the real weather — animated rain, drizzle,
  freezing pellets, snow, hail, fog, storm flashes, drifting clouds and
  night stars. Every WMO condition code has its own description, day/night
  icon and sky, including freezing rain, hail and polar day/night.
- Hourly carousel with precipitation chance and amount.
- Today's highlights: humidity & dew point, wind compass & gusts, UV scale,
  sun arc with sunrise/sunset, clouds, pressure, visibility, air quality,
  Canadian humidex / wind chill (shown only in their valid ranges).
- 7- or 14-day outlook with temperature range bars and expandable days.
- City search with keyboard navigation, optional geolocation (only when you
  tap the locate button), °C/°F and wind-unit toggles.

### 🧰 Everything else (All features)
- **Today at a glance** — plain-language insight from the forecast, plus a
  next-2-hours precipitation nowcast and a 24-hour time-travel scrubber.
- **24-hour chart** with temperature / precipitation / wind / humidity / UV /
  pressure tabs.
- **Radar & satellite** — animated RainViewer precipitation radar over Esri
  base tiles, and NASA GIBS satellite imagery (GOES-East hourly over the
  Americas, VIIRS daily elsewhere, always labeled with its imagery time).
- **Plan ahead** — best outdoor window, stargazing and photography light,
  solar & garden, rain/snow totals and frost heads-up, compared-to
  yesterday / last year.
- **Atmosphere, earth & space** — cloud layers, freezing level, CAPE, snow
  depth, radiation, soil temperature/moisture, extended pollutants,
  marine conditions (coastal only), river discharge, aurora (NOAA Kp),
  elevation and coordinates.
- **Forecast models** — Best match vs GEM vs GFS vs ECMWF vs ICON with an
  agreement score and a GFS ensemble uncertainty band.
- **Scores & calculators** — running, cycling, driving, drone, ski, beach
  and fishing scores; solar yield, rain-barrel, UV burn-time and degree-day
  calculators; black-ice/fog road risks; sun position and moon calendar.
- **Places** — favorites, recents, compare cards and a searchable world
  clock you can add your own cities to.
- **Make it yours** — Auto/Light/Dark/AMOLED themes, matching accent colors,
  density, glass and radius controls, high-contrast, larger text and
  colorblind-safe charts, module layout presets, English / Français /
  Malayalam UI.
- **Power tools** — command palette (Ctrl/⌘+K), kiosk/clock mode, voice
  readout, share link / PNG weather card / embed code, CSV/JSON/calendar
  exports, settings export/import, opt-in rain/snow and custom-threshold
  notifications while the app is open, print stylesheet.

### 📱 Everywhere
- Installable **PWA** with offline app shell; the last forecast is cached
  and clearly labeled stale if a load fails.
- Layout tested from small phones to ultrawide, portrait and landscape,
  with 44px touch targets, safe-area support and reduced-motion respect.
- Deep links share the exact view (`?view=all&theme=dark&lat=…&lon=…`),
  plus `?embed=1` widget and `?kiosk=1` screensaver modes.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus search |
| `r` | Refresh weather |
| `v` | Toggle Simple / All features |
| `Ctrl/⌘ + K` | Command palette |
| `?` | Shortcuts help |
| `Esc` | Close dialogs / exit kiosk |
| `↑` `↓` + `Enter` | Navigate search results and palette |

## Run it locally

Requires Node.js 22.12 or newer. No environment variables, no API keys.

```sh
npm ci
npm run dev
```

```sh
npm test          # unit + API-contract tests (Node's built-in runner)
npm run build     # production build into dist/
npm run preview   # preview the production build
```

## Deploy

Any static host works — the build output is plain files in `dist/`.

- **Cloudflare Pages** (production): build command `npm test && npm run build`,
  output directory `dist`, Node 22+. Live at
  [weather.albinpraveen.com](https://weather.albinpraveen.com).
- **Vercel**: import the repo; `vercel.json` already runs tests and builds.
- **Subdirectory hosting**: `WEATHER_BASE=/weather/ npm run build`, then
  publish `dist/` under that path — manifest, service worker and icon paths
  are base-relative, so the PWA works there too.

## Project structure

```text
src/
  components/   Dashboard modules (radar, charts, highlights, settings, …)
  config/       Default location (London, Ontario), units, refresh interval
  hooks/        Forecast loading, refresh, error and stale-cache state
  services/     Keyless API clients + response normalization
  styles/       Responsive layout, dynamic sky, light/dark/AMOLED themes
  utils/        Formatting, insights, scores, astro, radar math, storage
  App.jsx       Dashboard composition
  main.jsx      Entry point, error boundary, service-worker registration
public/
  weather_icons/  Local weather artwork (day/night, every condition)
  manifest.webmanifest, sw.js   PWA manifest + app-shell service worker
docs/screenshots/  README screenshots (real captures)
test/             Unit and API-contract tests
```

## Data sources

| Data | Source |
| --- | --- |
| Forecast, air quality, archive, geocoding, marine, ensemble, flood | [Open-Meteo](https://open-meteo.com) |
| Precipitation radar frames | [RainViewer](https://www.rainviewer.com) |
| Satellite imagery | [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/) |
| Radar base map | Esri World Gray Canvas — Tiles © Esri, Source: Esri, HERE, Garmin, © OpenStreetMap contributors |
| Aurora Kp index | [NOAA SWPC](https://www.swpc.noaa.gov) |
| Fonts / icons | Google Fonts, Font Awesome (CDN) |

City searches and selected coordinates are sent to Open-Meteo; location
permission is requested only after pressing the location button, and
notification permission only after opting in. Favorites, recents,
preferences and the last forecast live only in your browser's
`localStorage`.

## Honest limits

- Forecasts are estimates, **not official severe-weather alerts**. Insight
  banners, scores, moon phase and best-window picks are transparent
  approximations derived from the forecast data.
- Some data is region-limited and the card simply hides when the API has
  nothing real to show — pollen is Europe-only, marine data is coastal
  only, satellite imagery outside the Americas is daily, not live.
  Nothing is ever faked to fill a gap.
- Notifications only fire while the app is open (no push server).
- Open-Meteo's free tier has [usage limits](https://open-meteo.com/en/terms);
  if it rate-limits, the app says so and shows your last forecast labeled
  stale instead of breaking.

## License

[MIT](LICENSE) © 2026 Albin Praveen. Weather data remains under its
providers' terms (see above).
