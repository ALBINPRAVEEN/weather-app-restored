import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_LOCATION, DEFAULT_THEME, DEFAULT_UNIT, DEFAULT_WIND_UNIT } from "./config/defaults.js";
import { DEFAULT_LOCATION_VERSION_KEY, resolveInitialLocation } from "./utils/defaultLocation.js";
import useWeatherForecast from "./hooks/useWeatherForecast.js";
import LocationSearch from "./components/LocationSearch.jsx";
import SavedPlaces from "./components/SavedPlaces.jsx";
import CurrentWeather from "./components/CurrentWeather.jsx";
import SkyLayer from "./components/SkyLayer.jsx";
import InsightBanner from "./components/InsightBanner.jsx";
import Nowcast from "./components/Nowcast.jsx";
import TimeScrubber from "./components/TimeScrubber.jsx";
import HourlyForecast from "./components/HourlyForecast.jsx";
import HourlyChart from "./components/HourlyChart.jsx";
import WeatherHighlights from "./components/WeatherHighlights.jsx";
import ActivityScores from "./components/ActivityScores.jsx";
import WeeklyForecast from "./components/WeeklyForecast.jsx";
import ComparePlaces from "./components/ComparePlaces.jsx";
import SettingsPanel from "./components/SettingsPanel.jsx";
import LoadingIndicator from "./components/LoadingIndicator.jsx";
import WeatherFooter from "./components/WeatherFooter.jsx";
import RadarMap from "./components/RadarMap.jsx";
import PlannerCards, { HistoryChips } from "./components/PlannerCards.jsx";
import AtmosphereCards from "./components/AtmosphereCards.jsx";
import ModelAgreement from "./components/ModelAgreement.jsx";
import Calculators from "./components/Calculators.jsx";
import CommandPalette, { ShortcutsHelp } from "./components/CommandPalette.jsx";
import { KioskMode, WorldClock } from "./components/KioskWorldClock.jsx";
import { sanitizeLayout } from "./utils/modules.js";
import { normalizeAccent, onAccentColor } from "./utils/palette.js";
import { calendarICS, downloadText, forecastCSV, forecastJSON, greeting }
  from "./utils/exporters.js";
import { bestWindow } from "./utils/planner.js";
import { goldenHours } from "./utils/astro.js";
import { buildInsights } from "./utils/insights.js";
import { buildDeepLink, embedCode, parseDeepLink } from "./utils/deepLink.js";
import { t } from "./utils/i18n.js";
import { isModuleVisible, resolveViewMode } from "./utils/viewMode.js";
import { formatTemperature, setDateFormat, setTimeFormat, conditionKind, twilightPhase, WIND_UNITS } from "./utils/formatWeather.js";
import {
  cleanupRemovedExploreData, isFavorite, isValidPlace, loadJSON, placeKey, sanitizePlaces,
  saveJSON, toggleFavorite, upsertRecent,
} from "./utils/storage.js";
import { shareSummary } from "./utils/insights.js";
import { summarizeNowcast } from "./utils/nowcast.js";
import { downloadShareCard } from "./utils/shareCard.js";

function ForecastSection({ title, weather, loading, children }) {
  if (!weather && !loading) return null;
  return (
    <section aria-label={title}>
      <h2 className="heading">{title}</h2>
      {weather ? children : <LoadingIndicator />}
    </section>
  );
}

function loadSettings(savedOverride) {
  cleanupRemovedExploreData();
  const saved = savedOverride ?? loadJSON("settings", {});
  return {
    theme: ["auto", "light", "dark", "amoled"].includes(saved.theme) ? saved.theme : DEFAULT_THEME,
    windUnit: WIND_UNITS.includes(saved.windUnit) ? saved.windUnit : DEFAULT_WIND_UNIT,
    outlookDays: saved.outlookDays === 14 ? 14 : 7,
    density: saved.density === "compact" ? "compact" : "comfortable",
    animations: saved.animations !== false,
    accent: normalizeAccent(saved.accent),
    notifications: saved.notifications === true,
    lang: ["en", "fr", "ml"].includes(saved.lang) ? saved.lang : "en",
    viewMode: ["simple", "all"].includes(saved.viewMode) ? saved.viewMode : null,
    calc: {
      panelKw: Number.isFinite(saved.calc?.panelKw) && saved.calc.panelKw > 0 ? saved.calc.panelKw : 5,
      roofM2: Number.isFinite(saved.calc?.roofM2) && saved.calc.roofM2 > 0 ? saved.calc.roofM2 : 100,
      skinType: [1,2,3,4,5,6].includes(saved.calc?.skinType) ? saved.calc.skinType : 3,
    },
    layout: sanitizeLayout(saved.layout),
    highContrast: saved.highContrast === true,
    largeText: saved.largeText === true,
    colorblind: saved.colorblind === true,
    glass: Number.isFinite(saved.glass) ? Math.min(100, Math.max(0, saved.glass)) : 82,
    radius: Number.isFinite(saved.radius) ? Math.min(32, Math.max(0, saved.radius)) : 20,
    fontScale: Number.isFinite(saved.fontScale) ? Math.min(125, Math.max(85, saved.fontScale)) : 100,
    timeFormat: saved.timeFormat === "24h" ? "24h" : "12h",
    dateFormat: ["short", "long", "iso"].includes(saved.dateFormat) ? saved.dateFormat : "short",
    metricUnits: {
      pressure: saved.metricUnits?.pressure === "inHg" ? "inHg" : "hPa",
      precip: saved.metricUnits?.precip === "in" ? "in" : "mm",
      visibility: saved.metricUnits?.visibility === "mi" ? "mi" : "km",
    },
    alerts: {
      tempBelow: Number.isFinite(saved.alerts?.tempBelow) ? saved.alerts.tempBelow : null,
      tempAbove: Number.isFinite(saved.alerts?.tempAbove) ? saved.alerts.tempAbove : null,
      rainChance: Number.isFinite(saved.alerts?.rainChance) ? saved.alerts.rainChance : null,
    },
  };
}

export default function App() {
  const deepLink = useMemo(() => parseDeepLink(window.location.search), []);
  const [unit, setUnit] = useState(() =>
    deepLink.unit || (loadJSON("unit", DEFAULT_UNIT) === "F" ? "F" : "C"));
  const [settings, setSettings] = useState(() => {
    const loaded = loadSettings();
    return { ...loaded,
      theme: deepLink.theme || loaded.theme,
      lang: deepLink.lang || loaded.lang,
      viewMode: resolveViewMode({ deepLinkView: deepLink.view, savedView: loaded.viewMode }) };
  });
  const [speaking, setSpeaking] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [kiosk, setKiosk] = useState(
    () => new URLSearchParams(window.location.search).get("kiosk") === "1");
  const [pullDistance, setPullDistance] = useState(0);
  const touchRef = useRef(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [favorites, setFavorites] = useState(() => sanitizePlaces(loadJSON("favorites", []), 12));
  const [recents, setRecents] = useState(() => sanitizePlaces(loadJSON("recents", []), 6));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrub, setScrub] = useState(null);
  const [shareMessage, setShareMessage] = useState("");
  const searchRef = useRef(null);
  const notifiedRef = useRef(new Set());

  const initialLocation = useMemo(() => {
    // Default is London, Ontario. A one-time versioned migration resets
    // browsers stuck on a previously tapped place (saved location or an
    // auto-synced URL); afterwards chosen places and deep links persist.
    const resolved = resolveInitialLocation({
      deepLinkLocation: deepLink.location,
      savedLocation: loadJSON("last-location", null),
      storedVersion: loadJSON(DEFAULT_LOCATION_VERSION_KEY, null),
      embed: deepLink.embed,
    });
    if (resolved.migrated) {
      saveJSON(DEFAULT_LOCATION_VERSION_KEY, resolved.version);
      saveJSON("last-location", DEFAULT_LOCATION);
    }
    return resolved.location;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { location, result, loading, error, selectLocation, refresh } =
    useWeatherForecast(initialLocation, settings.viewMode === "all");
  const weather = result?.weather;
  const showAll = settings.viewMode === "all";
  const visible = moduleName => isModuleVisible(settings.viewMode, moduleName); // master switch

  // Persist preferences.
  useEffect(() => saveJSON("unit", unit), [unit]);
  useEffect(() => saveJSON("settings", settings), [settings]);
  useEffect(() => saveJSON("favorites", favorites), [favorites]);
  useEffect(() => saveJSON("recents", recents), [recents]);

  // Deep-link sync: current view in the URL for sharing/bookmarking.
  useEffect(() => {
    const place = result?.location || location;
    if (!place) return;
    const url = buildDeepLink(window.location.href, {
      location: place, unit, theme: settings.theme, lang: settings.lang,
      embed: deepLink.embed, view: settings.viewMode,
    });
    window.history.replaceState(null, "", url);
  }, [result?.location, location, unit, settings.theme, settings.lang, settings.viewMode, deepLink.embed]);

  useEffect(() => { document.documentElement.lang = settings.lang; }, [settings.lang]);
  useEffect(() => {
    const scale = (settings.fontScale / 100) * (settings.largeText ? 1.15 : 1);
    document.documentElement.style.fontSize = `${62.5 * scale}%`;
    return () => { document.documentElement.style.fontSize = ""; };
  }, [settings.fontScale, settings.largeText]);
  useEffect(() => { setTimeFormat(settings.timeFormat); }, [settings.timeFormat]);
  useEffect(() => { setDateFormat(settings.dateFormat); }, [settings.dateFormat]);

  // Live tab title + dynamic favicon with temperature.
  useEffect(() => {
    if (!weather || !result?.location) return;
    const temp = formatTemperature(weather.current.temp, unit);
    document.title = `${temp}°${unit} ${weather.current.weather[0].description} · ${result.location.name} — Weather`;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 64; canvas.height = 64;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = settings.accent;
      ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${`${temp}°`.length > 3 ? 20 : 26}px sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(`${temp}°`, 32, 34);
      let link = document.querySelector("link[rel='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = canvas.toDataURL("image/png");
    } catch { /* favicon is cosmetic */ }
  }, [weather, result?.location, unit, settings.accent]);

  // PWA install prompt (only shown when the browser offers it).
  useEffect(() => {
    const onPrompt = event => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Custom alert thresholds while the app is open (opt-in notifications).
  useEffect(() => {
    if (!settings.notifications || !weather || !("Notification" in window) ||
        Notification.permission !== "granted") return;
    const { tempBelow, tempAbove, rainChance } = settings.alerts || {};
    const messages = [];
    if (Number.isFinite(tempBelow) && weather.current.temp <= tempBelow) {
      messages.push(["below", `Temperature is ${Math.round(weather.current.temp)}°C, at/below your ${tempBelow}°C threshold.`]);
    }
    if (Number.isFinite(tempAbove) && weather.current.temp >= tempAbove) {
      messages.push(["above", `Temperature is ${Math.round(weather.current.temp)}°C, at/above your ${tempAbove}°C threshold.`]);
    }
    const maxChance = Math.max(...(weather.hourly || []).slice(0, 12)
      .map(h => h.precipProbability ?? 0));
    if (Number.isFinite(rainChance) && maxChance >= rainChance) {
      messages.push(["rain", `Precipitation chance reaches ${Math.round(maxChance)}% in the next 12 hours (your threshold: ${rainChance}%).`]);
    }
    for (const [kind, body] of messages) {
      const key = `${placeKey(result.location)}:alert:${kind}`;
      if (notifiedRef.current.has(key)) continue;
      notifiedRef.current.add(key);
      try {
        new Notification(`Weather alert — ${result.location.name}`, {
          body, icon: `${import.meta.env.BASE_URL}weather_icons/${weather.current.weather[0].icon}.png`,
        });
      } catch { /* mobile browsers may throw */ }
    }
  }, [settings.notifications, settings.alerts, weather, result]);

  // A new forecast invalidates any hour preview.
  useEffect(() => setScrub(null), [result?.updatedAt, result?.location?.name]);
  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [result?.location?.name]);

  function chooseLocation(place) {
    if (!isValidPlace(place)) return;
    saveJSON("last-location", place);
    setRecents(prev => upsertRecent(prev, place));
    selectLocation(place);
  }

  // Keyboard shortcuts: "/" focuses search, "r" refreshes (not while typing).
  useEffect(() => {
    function onKey(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(open => !open);
        return;
      }
      const target = event.target;
      const typing = target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key.toLowerCase() === "r") {
        refresh();
      } else if (event.key === "?") {
        setHelpOpen(true);
      } else if (event.key.toLowerCase() === "v") {
        setSettings(prev => ({ ...prev, viewMode: prev.viewMode === "all" ? "simple" : "all" }));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [refresh]);

  // Opt-in rain/snow notification while the app is open (no background push).
  useEffect(() => {
    if (!settings.notifications || !weather || !("Notification" in window) ||
        Notification.permission !== "granted") return;
    const nowcast = summarizeNowcast(weather.minutely, weather.timezone);
    if (!nowcast?.startsAt || nowcast.wetNow) return;
    const key = `${placeKey(result.location)}:${nowcast.startsAt}`;
    if (notifiedRef.current.has(key)) return;
    notifiedRef.current.add(key);
    try {
      new Notification(`${nowcast.kind} expected soon in ${result.location.name}`, {
        body: nowcast.summary,
        icon: `${import.meta.env.BASE_URL}weather_icons/${weather.minutely?.find(s => s.dt === nowcast.startsAt)?.weather?.[0]?.icon || weather.current.weather[0].icon}.png`,
      });
    } catch {
      // Notification construction can throw on some mobile browsers.
    }
  }, [settings.notifications, weather, result]);

  async function toggleNotifications() {
    if (settings.notifications) {
      setSettings(s => ({ ...s, notifications: false }));
      return;
    }
    if (!("Notification" in window)) return;
    const permission = Notification.permission === "granted"
      ? "granted" : await Notification.requestPermission();
    setSettings(s => ({ ...s, notifications: permission === "granted" }));
  }
  const notificationState = !("Notification" in window) ? "unsupported"
    : Notification.permission === "denied" ? "denied" : "ok";

  // Time-scrubber preview replaces the left panel's "current" hour.
  const previewHour = showAll && scrub !== null && weather ? weather.hourly?.[scrub] : null;
  const displayWeather = previewHour ? {
    ...weather,
    current: {
      ...weather.current,
      dt: previewHour.dt,
      temp: previewHour.temp,
      feels_like: previewHour.feels_like ?? previewHour.temp,
      precipitation: previewHour.precipitation,
      wind_speed: previewHour.wind_speed ?? weather.current.wind_speed,
      is_day: previewHour.is_day ?? weather.current.is_day,
      weather: previewHour.weather,
    },
  } : weather;

  const isDay = displayWeather ? displayWeather.current.is_day !== 0 : true;
  const isDark = settings.theme === "dark" || settings.theme === "amoled" || (settings.theme === "auto" && !isDay);
  const kind = displayWeather ? conditionKind(displayWeather.current.weather[0].code) : null;
  const twilight = displayWeather
    ? twilightPhase(displayWeather.current.dt, weather.current.sunrise, weather.current.sunset)
    : null;

  async function share() {
    if (!weather) return;
    const text = shareSummary(weather, result.location, { unit, windUnit: settings.windUnit });
    try {
      if (navigator.share) {
        await navigator.share({ title: `Weather in ${result.location.name}`, text });
        setShareMessage("Shared.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareMessage("Weather summary copied to clipboard.");
      } else {
        setShareMessage(text);
      }
    } catch (err) {
      // User cancelling the share sheet is not an error worth shouting about.
      if (err?.name !== "AbortError") setShareMessage("Sharing didn't work in this browser.");
    }
  }

  async function shareCard() {
    if (!weather) return;
    try {
      await downloadShareCard(weather, result.location,
        { unit, windUnit: settings.windUnit, accent: settings.accent });
      setShareMessage("Weather card image downloaded.");
    } catch {
      setShareMessage("Couldn't create the weather card image.");
    }
  }

  async function copyText(text, message) {
    try {
      await navigator.clipboard.writeText(text);
      setShareMessage(message);
    } catch {
      setShareMessage(text);
    }
  }

  function shareLink() {
    copyText(buildDeepLink(window.location.href, {
      location: result?.location || location, unit,
      theme: settings.theme, lang: settings.lang, view: settings.viewMode,
    }), "Link to this view copied.");
  }

  function copyEmbed() {
    copyText(embedCode(window.location.href, {
      location: result?.location || location, unit,
      theme: settings.theme, lang: settings.lang,
    }), "Embed code copied — paste it into any web page.");
  }

  function toggleVoice() {
    if (!("speechSynthesis" in window) || !weather) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const insights = buildInsights(weather, { unit, windUnit: settings.windUnit });
    const text = `${shareSummary(weather, result.location, { unit, windUnit: settings.windUnit })} ${insights?.headline || ""}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.lang === "fr" ? "fr-CA" : settings.lang === "ml" ? "ml-IN" : "en-CA";
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  }

  async function installApp() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setInstallPrompt(null);
  }

  function exportForecast(kind) {
    if (!weather) return;
    const slug = (result.location.name || "weather").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (kind === "csv") downloadText(`${slug}-forecast.csv`, forecastCSV(weather), "text/csv");
    else downloadText(`${slug}-forecast.json`, forecastJSON(weather, result.location), "application/json");
    setShareMessage(`Forecast ${kind.toUpperCase()} downloaded.`);
  }

  function exportCalendar() {
    if (!weather) return;
    const events = [];
    const golden = goldenHours(weather.current.sunrise, weather.current.sunset);
    if (golden) {
      events.push({ title: `Golden hour — ${result.location.name}`,
        start: golden.evening.start, end: golden.evening.end,
        description: "Evening golden hour (approximate) via Weather Alive" });
    }
    const window_ = bestWindow((weather.hourly || []).slice(0, 24));
    if (window_) {
      events.push({ title: `Best time outside — ${result.location.name}`,
        start: window_.start, end: window_.end,
        description: window_.reasons.join(" · ") });
    }
    const wet = (weather.hourly || []).find(h =>
      (h.precipProbability ?? 0) >= 50 || (h.precipitation ?? 0) >= 0.2);
    if (wet) {
      events.push({ title: `Precipitation likely — ${result.location.name}`,
        start: wet.dt, end: wet.dt + 3600,
        description: wet.weather[0].description });
    }
    downloadText("weather-events.ics", calendarICS(events), "text/calendar");
    setShareMessage("Calendar file downloaded (golden hour / best window / rain).");
  }

  const allCommands = [
    { id: "view", label: showAll ? "Switch to Simple view" : "Switch to All features",
      hint: "v", run: () => setSettings(prev => ({ ...prev, viewMode: showAll ? "simple" : "all" })) },
    { id: "refresh", label: "Refresh weather", hint: "r", run: refresh },
    { id: "unit", label: `Switch to °${unit === "C" ? "F" : "C"}`, run: () => setUnit(unit === "C" ? "F" : "C") },
    { id: "theme", label: "Cycle theme (auto/light/dark/AMOLED)",
      run: () => setSettings(prev => ({ ...prev,
        theme: ["auto", "light", "dark", "amoled"][
          (["auto", "light", "dark", "amoled"].indexOf(prev.theme) + 1) % 4] })) },
    { id: "settings", label: "Open settings", run: () => setSettingsOpen(true) },
    { id: "kiosk", label: "Kiosk / clock mode", run: () => setKiosk(true) },
    { id: "share", label: "Share weather summary", run: share },
    { id: "link", label: "Copy link to this view", run: shareLink },
    { id: "csv", label: "Export forecast CSV", run: () => exportForecast("csv") },
    { id: "json", label: "Export forecast JSON", run: () => exportForecast("json") },
    { id: "ics", label: "Export calendar (.ics)", run: exportCalendar },
    { id: "voice", label: speaking ? "Stop voice readout" : "Read forecast aloud", run: toggleVoice },
    { id: "lang", label: "Cycle language (EN/FR/Malayalam)",
      run: () => setSettings(prev => ({ ...prev,
        lang: ["en", "fr", "ml"][(["en", "fr", "ml"].indexOf(prev.lang) + 1) % 3] })) },
    { id: "help", label: "Keyboard shortcuts", hint: "?", run: () => setHelpOpen(true) },
    { id: "search", label: "Search for a place", hint: "/",
      run: () => { searchRef.current?.focus(); searchRef.current?.select(); } },
  ];
  const commands = showAll ? allCommands : allCommands.filter(c =>
    !["kiosk", "share", "link", "csv", "json", "ics", "voice"].includes(c.id));

  // Touch: swipe left/right cycles favorites; pull down at top refreshes.
  function onTouchStart(event) {
    const touch = event.touches[0];
    touchRef.current = { x: touch.clientX, y: touch.clientY, scrollY: window.scrollY };
  }
  function onTouchMove(event) {
    const start = touchRef.current;
    if (!start) return;
    const dy = event.touches[0].clientY - start.y;
    if (start.scrollY <= 0 && dy > 0) setPullDistance(Math.min(110, dy));
  }
  function onTouchEnd(event) {
    const start = touchRef.current;
    touchRef.current = null;
    if (pullDistance > 80) refresh();
    setPullDistance(0);
    if (!start || !favorites.length || !showAll) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 90 || Math.abs(dy) > 60) return;
    const currentKey = placeKey(result?.location || location);
    const index = favorites.findIndex(f => placeKey(f) === currentKey);
    const next = favorites[(index + (dx < 0 ? 1 : -1) + favorites.length) % favorites.length];
    if (next) chooseLocation(next);
  }

  const updatedLabel = result?.updatedAt
    ? new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" })
        .format(result.updatedAt)
    : null;

  if (deepLink.embed) {
    return (
      <div className={`embed-widget${isDark ? " dark" : ""}`}
        style={{ "--accent": settings.accent, "--on-accent": onAccentColor(settings.accent) }}>
        {displayWeather ? (
          <>
            <CurrentWeather weather={displayWeather} location={result.location} unit={unit} lang={settings.lang} />
            <HourlyForecast weather={weather} unit={unit} />
            <p className="embed-credit">Weather via Open-Meteo</p>
          </>
        ) : error && !loading ? (
          <div role="alert" style={{ padding: "1rem" }}>
            <p>{error}</p>
            <button type="button" className="pill-button" onClick={refresh}>Retry</button>
          </div>
        ) : <LoadingIndicator showText height="40vh" />}
      </div>
    );
  }

  return (
    <div
      className={`container${isDark ? " dark" : ""}${kind ? ` sky-kind-${kind}` : ""}` +
        `${twilight ? ` sky-${twilight}` : ""}${settings.animations ? "" : " no-anim"}` +
        `${settings.density === "compact" ? " compact" : ""}` +
        `${settings.theme === "amoled" ? " amoled" : ""}` +
        `${settings.highContrast ? " high-contrast" : ""}` +
        `${settings.largeText ? " large-text" : ""}` +
        `${settings.colorblind ? " colorblind" : ""}`}
      style={{ "--accent": settings.accent, "--on-accent": onAccentColor(settings.accent),
        "--glass-alpha": settings.glass / 100,
        "--card-radius": `${settings.radius}px`,
        }}
      onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
    >
      {pullDistance > 12 && (
        <p className="pull-indicator" role="status">
          {pullDistance > 80 ? "Release to refresh" : "Pull to refresh"}
        </p>
      )}
      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}
      {helpOpen && <ShortcutsHelp onClose={() => setHelpOpen(false)} />}
      {kiosk && weather && (
        <KioskMode weather={weather} location={result.location} unit={unit}
          timeFormat={settings.timeFormat} lang={settings.lang}
          onExit={() => setKiosk(false)} />
      )}
      <aside className="col-left" aria-label="Current weather">
        {settings.animations && <SkyLayer kind={kind} isDark={isDark} />}
        <LocationSearch onSelect={chooseLocation} inputRef={searchRef} lang={settings.lang} />
        {showAll && <SavedPlaces favorites={favorites} recents={recents}
          currentPlace={result?.location || location}
          onSelect={chooseLocation}
          onRemoveFavorite={place => setFavorites(prev => toggleFavorite(prev, place))} />}
        {displayWeather ? (
          <CurrentWeather weather={displayWeather} location={result.location} unit={unit} lang={settings.lang}
            isFavorite={isFavorite(favorites, result.location)}
            onToggleFavorite={showAll ? () => setFavorites(prev => toggleFavorite(prev, result.location)) : undefined} />
        ) : loading && (
          <div className="skeleton-panel" role="status" aria-label="Loading weather">
            <div className="skeleton skeleton-icon" />
            <div className="skeleton skeleton-temp" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line short" />
          </div>
        )}
        {showAll && weather && !previewHour && (
          <HistoryChips weather={weather} unit={unit} lang={settings.lang} />
        )}
        {weather && !previewHour && (
          <p className="greeting-line">
            {greeting(Number(new Intl.DateTimeFormat("en", {
              timeZone: weather.timezone, hour: "numeric", hourCycle: "h23",
            }).format(weather.current.dt * 1000)),
              weather.current.weather[0].description)}
          </p>
        )}
        {previewHour && (
          <p role="status" className="location-status preview-note">
            Previewing a future hour — <button type="button" className="link-button"
              onClick={() => setScrub(null)}>back to now</button>
          </p>
        )}
        {loading && weather && (
          <p role="status" className="location-status">Updating weather for {location.name}…</p>
        )}
        {result?.stale && !error && (
          <p role="status" className="location-status stale-note">
            Showing a saved forecast from {updatedLabel || "earlier"} — it may be out of date.
          </p>
        )}
        {error && (
          <div className="weather-error" role="alert">
            <p>{error}</p>
            {weather && (
              <small>
                Showing {result.stale ? "the saved" : "the last successful"} forecast
                for {result.location.name}{updatedLabel ? ` (updated ${updatedLabel})` : ""}.
              </small>
            )}
            <button type="button" onClick={refresh}>Try again</button>
          </div>
        )}
      </aside>

      <main className="col-right">
        <div className="top-header">
          <h2 className="heading">{t(settings.lang, "today")}</h2>
          <div className="header-controls">
            {updatedLabel && weather && (
              <span className="updated-label" role="status">
                {result.stale ? t(settings.lang, "saved") : t(settings.lang, "updated")} {updatedLabel}
              </span>
            )}
            <button type="button" className="icon-button" onClick={refresh}
              disabled={loading} aria-label="Refresh weather" title="Refresh (r)">
              <i className={`fa-solid fa-rotate-right${loading ? " spinning" : ""}`} aria-hidden="true" />
            </button>
            {showAll && (
              <button type="button" className="icon-button" onClick={share}
              disabled={!weather} aria-label="Share weather summary" title="Share / copy summary">
              <i className="fa-solid fa-share-nodes" aria-hidden="true" />
            </button>
            )}
            {showAll && (
              <button type="button" className="icon-button" onClick={shareCard}
              disabled={!weather} aria-label="Download weather card image" title="Download weather card (PNG)">
              <i className="fa-solid fa-image" aria-hidden="true" />
            </button>
            )}
            {showAll && (
              <button type="button" className="icon-button" onClick={shareLink}
              aria-label={t(settings.lang, "shareLink")} title={t(settings.lang, "shareLink")}>
              <i className="fa-solid fa-link" aria-hidden="true" />
            </button>
            )}
            {showAll && (
              <button type="button" className="icon-button" onClick={copyEmbed}
              aria-label={t(settings.lang, "embed")} title={t(settings.lang, "embed")}>
              <i className="fa-solid fa-code" aria-hidden="true" />
            </button>
            )}
            {showAll && "speechSynthesis" in window && (
              <button type="button" className={`icon-button${speaking ? " active" : ""}`}
                onClick={toggleVoice} disabled={!weather}
                aria-pressed={speaking}
                aria-label={speaking ? t(settings.lang, "stopVoice") : t(settings.lang, "voice")}
                title={speaking ? t(settings.lang, "stopVoice") : t(settings.lang, "voice")}>
                <i className={`fa-solid ${speaking ? "fa-volume-xmark" : "fa-volume-high"}`} aria-hidden="true" />
              </button>
            )}
            {showAll && installPrompt && (
              <button type="button" className="icon-button" onClick={installApp}
                aria-label={t(settings.lang, "install")} title={t(settings.lang, "install")}>
                <i className="fa-solid fa-download" aria-hidden="true" />
              </button>
            )}
            <button type="button" className="icon-button" onClick={() => setPaletteOpen(true)}
              aria-label="Command palette" title="Command palette (Ctrl/⌘+K)">
              <i className="fa-solid fa-terminal" aria-hidden="true" />
            </button>
            {showAll && (
              <button type="button" className="icon-button" onClick={() => setKiosk(true)}
                disabled={!weather} aria-label="Kiosk mode" title="Kiosk / clock mode">
                <i className="fa-solid fa-expand" aria-hidden="true" />
              </button>
            )}
            <button type="button" className={`icon-button${settingsOpen ? " active" : ""}`}
              onClick={() => setSettingsOpen(open => !open)}
              aria-expanded={settingsOpen} aria-label={t(settings.lang, "settings")} title={t(settings.lang, "settings")}>
              <i className="fa-solid fa-gear" aria-hidden="true" />
            </button>
            <div className="view-toggle" role="group" aria-label={t(settings.lang, "viewMode")}>
              {["simple", "all"].map(mode => (
                <button key={mode} type="button" aria-pressed={settings.viewMode === mode}
                  className={settings.viewMode === mode ? "active" : ""}
                  title={`${t(settings.lang, mode === "simple" ? "simple" : "allFeatures")} (v)`}
                  onClick={() => setSettings(prev => ({ ...prev, viewMode: mode }))}>
                  {t(settings.lang, mode === "simple" ? "simple" : "allFeatures")}
                </button>
              ))}
            </div>
            <div className="units" role="group" aria-label="Temperature unit">
              {["C", "F"].map(option => (
                <button key={option} type="button" aria-pressed={unit === option}
                  className={unit === option ? "active" : ""}
                  onClick={() => setUnit(option)}>
                  °{option}
                </button>
              ))}
            </div>
          </div>
        </div>

        {settingsOpen && (
          <SettingsPanel settings={settings} onChange={setSettings}
            notificationState={notificationState}
            onToggleNotifications={toggleNotifications}
            installPrompt={installPrompt} onInstall={installApp}
            onReset={() => { setUnit(DEFAULT_UNIT);
              setSettings(prev => ({ ...loadSettings({}), viewMode: prev.viewMode })); }} />
        )}
        {shareMessage && <p role="status" className="share-message">{shareMessage}</p>}

        {(() => {
          const section = (title, children) => (
            <ForecastSection title={title} weather={weather} loading={loading}>
              {children}
            </ForecastSection>
          );
          const modules = {
            insights: weather && <InsightBanner weather={weather} unit={unit} windUnit={settings.windUnit} />,
            nowcast: weather && <Nowcast weather={weather} />,
            hourly: weather ? <HourlyForecast weather={weather} unit={unit} />
              : loading ? <LoadingIndicator />
              : <p className="forecast-unavailable">Hourly forecast unavailable</p>,
            chart: weather && <HourlyChart weather={weather} unit={unit}
              windUnit={settings.windUnit} lang={settings.lang} />,
            scrubber: weather && <TimeScrubber weather={weather} unit={unit}
              windUnit={settings.windUnit} value={scrub} onChange={setScrub} />,
            highlights: section(t(settings.lang, "highlights"),
              <WeatherHighlights weather={weather} isDark={isDark} unit={unit}
                windUnit={settings.windUnit} metricUnits={settings.metricUnits} />),
            activity: weather?.current && Number.isFinite(weather.current.temp)
              ? section(t(settings.lang, "goodDayFor"),
                <ActivityScores weather={weather} />) : null,
            week: section(
              settings.outlookDays === 14 ? t(settings.lang, "next14") : t(settings.lang, "thisWeek"),
              <WeeklyForecast weather={weather} unit={unit} windUnit={settings.windUnit}
                outlookDays={settings.outlookDays} />),
            radar: section(t(settings.lang, "radar"),
              <RadarMap location={result?.location || location} timezone={weather?.timezone}
                lang={settings.lang} animations={settings.animations} isDark={isDark} />),
            planner: section(t(settings.lang, "planAhead"),
              <PlannerCards weather={weather} unit={unit} lang={settings.lang} />),
            atmosphere: section(t(settings.lang, "atmosphere"),
              <AtmosphereCards weather={weather} location={result?.location || location} unit={unit} />),
            models: weather && (weather.extras?.models || weather.extras?.ensemble) && (
              <section aria-label={t(settings.lang, "models")}>
                <h2 className="heading">{t(settings.lang, "models")}</h2>
                <ModelAgreement weather={weather} unit={unit} colorblind={settings.colorblind} />
              </section>
            ),
            calculators: section(t(settings.lang, "calculators"),
              <Calculators weather={weather} location={result?.location || location} unit={unit}
                calc={settings.calc}
                onCalcChange={calc => setSettings(prev => ({ ...prev, calc }))} />),
            worldclock: section("World clock",
              <WorldClock favorites={favorites} unit={unit} onSelect={chooseLocation}
                currentPlace={result?.location || location} currentTimezone={weather?.timezone}
                currentWeather={weather?.current} timeFormat={settings.timeFormat} />),
            compare: weather && <ComparePlaces favorites={favorites}
              currentPlace={result.location} unit={unit} onSelect={chooseLocation} />,
          };
          const layout = sanitizeLayout(settings.layout);
          // Simple stays clean, but hazardous conditions (hail, storm,
          // freezing precipitation, fog) always surface their insight
          // banner — safety wording is an essential, not an extra.
          const hazard = ["hail", "storm", "freezing", "fog"].includes(kind);
          const order = showAll
            ? layout.order.filter(id => !layout.hidden.includes(id))
            : [...(hazard ? ["insights"] : []), "hourly", "highlights", "week"]
                .filter(id => id === "insights" || visible(id));
          const rendered = order.map(id => modules[id]
            ? <div key={id} id={`module-${id}`}>{modules[id]}</div> : null)
            .filter(Boolean);
          return rendered.length ? rendered : (
            <p className="forecast-unavailable" role="status">
              All sections are hidden — open Settings to show some again.
            </p>
          );
        })()}

        <WeatherFooter />
      </main>
    </div>
  );
}
