import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_THEME, DEFAULT_UNIT, DEFAULT_WIND_UNIT } from "./config/defaults.js";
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
import ExplorePlanner from "./components/ExplorePlanner.jsx";
import { buildInsights } from "./utils/insights.js";
import { buildDeepLink, embedCode, parseDeepLink } from "./utils/deepLink.js";
import { t } from "./utils/i18n.js";
import { isModuleVisible, resolveViewMode } from "./utils/viewMode.js";
import { skyKind, twilightPhase, WIND_UNITS } from "./utils/formatWeather.js";
import {
  isFavorite, isValidPlace, loadJSON, placeKey, sanitizePlaces,
  saveJSON, toggleFavorite, upsertRecent,
} from "./utils/storage.js";
import { shareSummary } from "./utils/insights.js";
import { summarizeNowcast } from "./utils/nowcast.js";
import { downloadShareCard } from "./utils/shareCard.js";

function ForecastSection({ title, weather, loading, children }) {
  return (
    <section aria-label={title}>
      <h2 className="heading">{title}</h2>
      {weather ? children : loading ? <LoadingIndicator /> : (
        <p className="forecast-unavailable">Forecast unavailable</p>
      )}
    </section>
  );
}

function loadSettings() {
  const saved = loadJSON("settings", {});
  return {
    theme: ["auto", "light", "dark"].includes(saved.theme) ? saved.theme : DEFAULT_THEME,
    windUnit: WIND_UNITS.includes(saved.windUnit) ? saved.windUnit : DEFAULT_WIND_UNIT,
    outlookDays: saved.outlookDays === 14 ? 14 : 7,
    density: saved.density === "compact" ? "compact" : "comfortable",
    animations: saved.animations !== false,
    accent: typeof saved.accent === "string" && /^#[0-9a-f]{6}$/i.test(saved.accent)
      ? saved.accent : "#287ce0",
    notifications: saved.notifications === true,
    lang: ["en", "fr", "ml"].includes(saved.lang) ? saved.lang : "en",
    viewMode: ["simple", "all"].includes(saved.viewMode) ? saved.viewMode : null,
    calc: {
      panelKw: Number.isFinite(saved.calc?.panelKw) && saved.calc.panelKw > 0 ? saved.calc.panelKw : 5,
      roofM2: Number.isFinite(saved.calc?.roofM2) && saved.calc.roofM2 > 0 ? saved.calc.roofM2 : 100,
      skinType: [1,2,3,4,5,6].includes(saved.calc?.skinType) ? saved.calc.skinType : 3,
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
  const [installPrompt, setInstallPrompt] = useState(null);
  const [favorites, setFavorites] = useState(() => sanitizePlaces(loadJSON("favorites", []), 12));
  const [recents, setRecents] = useState(() => sanitizePlaces(loadJSON("recents", []), 6));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrub, setScrub] = useState(null);
  const [shareMessage, setShareMessage] = useState("");
  const searchRef = useRef(null);
  const notifiedRef = useRef("");

  const initialLocation = useMemo(() => {
    if (deepLink.location) return deepLink.location;
    const last = loadJSON("last-location", null);
    return isValidPlace(last) ? last : undefined;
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
      messages.push(`Temperature is ${Math.round(weather.current.temp)}°C, at/below your ${tempBelow}°C threshold.`);
    }
    if (Number.isFinite(tempAbove) && weather.current.temp >= tempAbove) {
      messages.push(`Temperature is ${Math.round(weather.current.temp)}°C, at/above your ${tempAbove}°C threshold.`);
    }
    const maxChance = Math.max(...(weather.hourly || []).slice(0, 12)
      .map(h => h.precipProbability ?? 0));
    if (Number.isFinite(rainChance) && maxChance >= rainChance) {
      messages.push(`Precipitation chance reaches ${Math.round(maxChance)}% in the next 12 hours (your threshold: ${rainChance}%).`);
    }
    for (const body of messages) {
      const key = `${placeKey(result.location)}:alert:${body}`;
      if (notifiedRef.current.includes(key)) continue;
      notifiedRef.current += `|${key}`;
      try {
        new Notification(`Weather alert — ${result.location.name}`, {
          body, icon: `${import.meta.env.BASE_URL}weather_icons/10d.png`,
        });
      } catch { /* mobile browsers may throw */ }
    }
  }, [settings.notifications, settings.alerts, weather, result]);

  // A new forecast invalidates any hour preview.
  useEffect(() => setScrub(null), [result?.updatedAt, result?.location?.name]);

  function chooseLocation(place) {
    if (!isValidPlace(place)) return;
    saveJSON("last-location", place);
    setRecents(prev => upsertRecent(prev, place));
    selectLocation(place);
  }

  // Keyboard shortcuts: "/" focuses search, "r" refreshes (not while typing).
  useEffect(() => {
    function onKey(event) {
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
    if (notifiedRef.current === key) return;
    notifiedRef.current = key;
    try {
      new Notification(`${nowcast.kind} expected soon in ${result.location.name}`, {
        body: nowcast.summary,
        icon: `${import.meta.env.BASE_URL}weather_icons/10d.png`,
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
  const isDark = settings.theme === "dark" || (settings.theme === "auto" && !isDay);
  const kind = displayWeather ? skyKind(displayWeather.current.weather[0].code) : null;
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

  const updatedLabel = result?.updatedAt
    ? new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" })
        .format(result.updatedAt)
    : null;

  if (deepLink.embed) {
    return (
      <div className={`embed-widget${isDark ? " dark" : ""}`}
        style={{ "--accent": settings.accent }}>
        {displayWeather ? (
          <>
            <CurrentWeather weather={displayWeather} location={result.location} unit={unit} />
            <HourlyForecast weather={weather} unit={unit} />
            <p className="embed-credit">Weather via Open-Meteo</p>
          </>
        ) : <LoadingIndicator showText height="40vh" />}
      </div>
    );
  }

  return (
    <div
      className={`container${isDark ? " dark" : ""}${kind ? ` sky-kind-${kind}` : ""}` +
        `${twilight ? ` sky-${twilight}` : ""}${settings.animations ? "" : " no-anim"}` +
        `${settings.density === "compact" ? " compact" : ""}`}
      style={{ "--accent": settings.accent }}
    >
      <aside className="col-left" aria-label="Current weather">
        {settings.animations && <SkyLayer kind={kind} isDark={isDark} />}
        <LocationSearch onSelect={chooseLocation} inputRef={searchRef} lang={settings.lang} />
        {showAll && <SavedPlaces favorites={favorites} recents={recents}
          currentPlace={result?.location || location}
          onSelect={chooseLocation}
          onRemoveFavorite={place => setFavorites(prev => toggleFavorite(prev, place))} />}
        {displayWeather ? (
          <CurrentWeather weather={displayWeather} location={result.location} unit={unit}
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
            installPrompt={installPrompt} onInstall={installApp} />
        )}
        {shareMessage && <p role="status" className="share-message">{shareMessage}</p>}

        {weather ? (
          <>
            {showAll && <InsightBanner weather={weather} unit={unit} windUnit={settings.windUnit} />}
            {showAll && <Nowcast weather={weather} />}
            <HourlyForecast weather={weather} unit={unit} />
            {showAll && <HourlyChart weather={weather} unit={unit} windUnit={settings.windUnit} lang={settings.lang} />}
            {showAll && <TimeScrubber weather={weather} unit={unit} windUnit={settings.windUnit}
              value={scrub} onChange={setScrub} />}
          </>
        ) : loading ? <LoadingIndicator /> : (
          <p className="forecast-unavailable">Hourly forecast unavailable</p>
        )}

        <ForecastSection title={t(settings.lang, "highlights")} weather={weather} loading={loading}>
          <WeatherHighlights weather={weather} isDark={isDark} unit={unit}
            windUnit={settings.windUnit} />
        </ForecastSection>

        {showAll && <ForecastSection title={t(settings.lang, "goodDayFor")} weather={weather} loading={loading}>
          <ActivityScores weather={weather} />
        </ForecastSection>}

        <ForecastSection
          title={settings.outlookDays === 14 ? t(settings.lang, "next14") : t(settings.lang, "thisWeek")}
          weather={weather} loading={loading}>
          <WeeklyForecast weather={weather} unit={unit} windUnit={settings.windUnit}
            outlookDays={settings.outlookDays} />
        </ForecastSection>

        {showAll && <ForecastSection title={t(settings.lang, "radar")} weather={weather} loading={loading}>
          <RadarMap location={result?.location || location} timezone={weather?.timezone}
            lang={settings.lang} animations={settings.animations} />
        </ForecastSection>}

        {showAll && <ForecastSection title={t(settings.lang, "planAhead")} weather={weather} loading={loading}>
          <PlannerCards weather={weather} unit={unit} lang={settings.lang} />
        </ForecastSection>}

        {showAll && <ForecastSection title={t(settings.lang, "atmosphere")} weather={weather} loading={loading}>
          <AtmosphereCards weather={weather} location={result?.location || location} unit={unit} />
        </ForecastSection>}

        {showAll && weather && (
          <section aria-label={t(settings.lang, "models")}>
            <h2 className="heading">{t(settings.lang, "models")}</h2>
            <ModelAgreement weather={weather} unit={unit} />
          </section>
        )}

        {showAll && <ForecastSection title={t(settings.lang, "calculators")} weather={weather} loading={loading}>
          <Calculators weather={weather} location={result?.location || location} unit={unit}
            calc={settings.calc}
            onCalcChange={calc => setSettings(prev => ({ ...prev, calc }))} />
        </ForecastSection>}

        {showAll && <ForecastSection title={t(settings.lang, "explore")} weather={weather} loading={loading}>
          <ExplorePlanner weather={weather} location={result?.location || location} unit={unit} />
        </ForecastSection>}

        {showAll && weather && (
          <ComparePlaces favorites={favorites} currentPlace={result.location}
            unit={unit} onSelect={chooseLocation} />
        )}

        <WeatherFooter />
      </main>
    </div>
  );
}
