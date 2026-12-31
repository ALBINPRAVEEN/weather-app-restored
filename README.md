# Weather App

**Live:** https://weather.albinpraveen.com (Cloudflare Pages, custom domain) · https://weather-app-restored.pages.dev (Cloudflare Pages) · https://weather-app-restored.vercel.app (Vercel mirror)

A responsive React dashboard with current conditions, a precipitation nowcast, hourly forecasts and a 7/14-day outlook. Uses Open-Meteo for weather, air quality and city search without API keys or a backend. Installable as a PWA.

## Features

- City search (with arrow-key/Enter/Escape navigation) and optional browser geolocation
- Dynamic sky: the left panel's gradient and animated layer (drizzle, rain, freezing pellets, snow, hail, storm flash, fog banks, stars, drifting clouds, dawn/dusk tints) — every WMO condition code has its own description, day/night icon and sky, including freezing rain/drizzle, hail and freezing fog; polar day/night are labeled instead of showing fake sunrise/sunset times follow the real condition and day/night; fully disabled with `prefers-reduced-motion` or in Settings
- Theme Auto (by day/night) / Light / Dark, accent color presets + custom picker, compact/comfortable density, animations on/off — all persisted
- "Today at a glance" insight banner derived from the forecast (next rain/snow or clearing, temperature swing, gusts, UV, what to wear) — labeled as forecast insight, not official alerts
- Next-2-hours precipitation nowcast (Open-Meteo `minutely_15`) with start/stop summary; hidden where minutely data is unavailable
- Hourly carousel with precipitation probability/amount, plus a 24h SVG chart (temperature line/area + precipitation-chance bars, hover/tap/keyboard tooltips, text summary)
- Time-travel scrubber: preview any of the next 24 hours in the left panel, sky included, with "Back to now"
- Highlights with gauges: humidity + dew point, wind compass + gusts, sun-arc with daylight progress, UV scale, clouds, pressure + 3h trend, visibility, precipitation now, air quality (US AQI, PM2.5/PM10, pollen where the API returns it — Europe only), approximate moon phase, golden-hour times
- Activity scores (running, cycling, driving, outdoors) with the factors behind each score
- Week view with Apple-Weather-style temperature range bars, precipitation chance, expandable day details, and a 7/14-day outlook toggle
- Saved places: favorites + recents as chips, live compare cards for favorites, last location/unit/theme/wind-unit persisted in `localStorage`
- Wind unit toggle km/h / mph / m/s; Celsius/Fahrenheit
- Refresh button with "Updated" time, share/copy weather summary, downloadable PNG weather card
- Opt-in browser notification when rain/snow is expected within 2 hours (only while the app is open; permission asked on click)
- PWA: web app manifest + app-shell service worker (respects the `/weather/` subpath build); last successful forecast cached and shown labeled stale if a load fails/offline
- Keyboard shortcuts: `/` focuses search, `r` refreshes
- Original weather icon assets served locally
- **Simple / All features** button in the header (shortcut `v`, deep link `?view=simple|all`, persisted): Simple is the clean original dashboard with extras hidden and extra API calls skipped; All features shows every module. New visitors start in Simple, your saved choice wins on return
- Animated precipitation radar map (RainViewer frames over Esri World Gray Canvas tiles, full-card tile coverage at any width, play/pause/scrub/zoom, attribution shown; graceful message if radar is down)
- Compared-to chips: same hour yesterday (past-days data) and same date last year (Open-Meteo archive), shown only when the data exists
- Canadian comfort: Environment Canada humidex and wind chill cards, shown only inside their valid ranges
- Plan ahead: best 2-hour outdoor window today/tomorrow with reasons, stargazing score for tonight, photography golden/blue-hour windows, solar & garden (sunshine, solar energy, soil temperature/moisture, evapotranspiration), rain/snow totals for 24/48h with a frost heads-up
- Chart metric tabs: temperature, precipitation, wind, humidity, UV and pressure for the next 24 hours
- Deep links: the view (place, unit, theme, language) syncs to the URL for sharing/bookmarking; `?embed=1` renders a compact widget and the header can copy an embed snippet
- Voice readout of the forecast (speech synthesis, stop on second tap), PWA install button when the browser offers it
- Custom alert thresholds in Settings (temperature below/above, rain chance) notified while the app is open, on top of the rain/snow alerts
- Atmosphere, earth & space: cloud layers (low/mid/high), freezing level, CAPE/lifted index, boundary layer, vapour pressure deficit, snow depth, daylight duration, direct/diffuse radiation, clear-sky UV, multi-depth soil temperature/moisture, extended air pollutants (EU AQI, O₃, NO₂, SO₂, CO, dust, aerosol, ammonia, pollen peak), marine waves/swell/sea-surface/current/sea-level (coastal only — hides inland), river discharge, NOAA Kp aurora chance, elevation/coordinates/timezone with copy button
- Forecast models: Best match vs GEM (Canada) vs GFS vs ECMWF vs ICON temperature lines with agreement score from real spread, plus GFS ensemble 10–90% uncertainty band
- Scores & calculators: drone, ski/snow, beach and fishing scores; solar-yield estimate (panel kW input), rain-barrel catchment (roof m²), UV burn-time by skin type, heating/cooling degree days, black-ice/fog road risks, heat/cold exposure guidance, sun azimuth/elevation/shadow length, moon calendar
- Explore & plan: historical day explorer and climate month summary from the archive (month cached), trip planner (destination forecast at arrival), commute best-departure window
- Radar layer toggle: precipitation / satellite (NASA GIBS — GOES-East GeoColor hourly over the Americas, VIIRS NOAA-20 daily true-color elsewhere, labeled with imagery time/date; RainViewer satellite has no frames)
- Module layout customization: show/hide + reorder every All-features module, presets (Everything / Essentials / Outdoors / Data nerd) + reset, persisted; Simple view remains the master switch
- AMOLED theme, high-contrast, larger text, colorblind-safe chart palette, glass intensity / card radius / font-size sliders
- Command palette (Ctrl/⌘+K) and shortcuts help (`?`): view toggle, theme/language cycling, exports, kiosk, search and more
- Fullscreen kiosk/clock screensaver (`?kiosk=1` or header button, Esc to exit), live tab title + dynamic temperature favicon, swipe between favorite cities, pull-to-refresh
- Export forecast CSV/JSON and calendar .ics (golden hour, best window, rain window); settings export/import/reset JSON
- World clock: current place, favorites and preset cities ticking live, plus search/preset chips to add your own cities (persisted, removable)
- 12/24-hour and date-format settings, per-metric units (pressure hPa/inHg, precipitation mm/inches, visibility km/miles)
- World-clock strip for favorite places, time-of-day greeting, print stylesheet
- UI language toggle: English / Français / Malayalam for headings, buttons and settings (API weather descriptions stay in English)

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
  hooks/        Forecast loading, refresh, error and stale-cache state
  services/     Open-Meteo requests and response normalization
  styles/       Responsive layout, dynamic sky and light/dark appearance
  utils/        Formatting, insights, scores, astro, nowcast, storage, share card
  App.jsx       Dashboard composition
  main.jsx      React entry point (+ service-worker registration)
public/
  weather_icons/ Original PNG weather artwork
  manifest.webmanifest, sw.js   PWA manifest and app-shell service worker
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

For a static site hosted under a subdirectory, run `WEATHER_BASE=/weather/ npm run build` and publish the generated files to that subdirectory. The manifest, service worker and icon paths are base-relative, so the PWA works under a subpath too.

## Weather data and privacy

Weather, air quality, archive and geocoding are provided by [Open-Meteo](https://open-meteo.com/); radar frames by [RainViewer](https://www.rainviewer.com/), satellite imagery by [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/), over Esri World Gray Canvas base tiles (Tiles © Esri — Source: Esri, HERE, Garmin, © OpenStreetMap contributors). The keyless service has [usage limits and terms](https://open-meteo.com/en/terms). City searches and selected coordinates are sent to Open-Meteo; location permission is requested only after pressing the location button, and notification permission only after opting in under Settings. Favorites, recents, preferences and the last forecast are stored only in your browser's `localStorage`. The original Google Fonts and Font Awesome styles are loaded from their respective CDNs. Forecasts are estimates, not official severe-weather alerts; moon phase, golden/blue-hour times, activity/stargazing scores and best-window picks are transparent approximations derived from the forecast.
