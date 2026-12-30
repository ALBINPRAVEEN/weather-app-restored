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
  };
}

export default function App() {
  const [unit, setUnit] = useState(() => (loadJSON("unit", DEFAULT_UNIT) === "F" ? "F" : "C"));
  const [settings, setSettings] = useState(loadSettings);
  const [favorites, setFavorites] = useState(() => sanitizePlaces(loadJSON("favorites", []), 12));
  const [recents, setRecents] = useState(() => sanitizePlaces(loadJSON("recents", []), 6));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrub, setScrub] = useState(null);
  const [shareMessage, setShareMessage] = useState("");
  const searchRef = useRef(null);
  const notifiedRef = useRef("");

  const initialLocation = useMemo(() => {
    const last = loadJSON("last-location", null);
    return isValidPlace(last) ? last : undefined;
  }, []);
  const { location, result, loading, error, selectLocation, refresh } =
    useWeatherForecast(initialLocation);
  const weather = result?.weather;

  // Persist preferences.
  useEffect(() => saveJSON("unit", unit), [unit]);
  useEffect(() => saveJSON("settings", settings), [settings]);
  useEffect(() => saveJSON("favorites", favorites), [favorites]);
  useEffect(() => saveJSON("recents", recents), [recents]);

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
  const previewHour = scrub !== null && weather ? weather.hourly?.[scrub] : null;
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

  const updatedLabel = result?.updatedAt
    ? new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" })
        .format(result.updatedAt)
    : null;

  return (
    <div
      className={`container${isDark ? " dark" : ""}${kind ? ` sky-kind-${kind}` : ""}` +
        `${twilight ? ` sky-${twilight}` : ""}${settings.animations ? "" : " no-anim"}` +
        `${settings.density === "compact" ? " compact" : ""}`}
      style={{ "--accent": settings.accent }}
    >
      <aside className="col-left" aria-label="Current weather">
        {settings.animations && <SkyLayer kind={kind} isDark={isDark} />}
        <LocationSearch onSelect={chooseLocation} inputRef={searchRef} />
        <SavedPlaces favorites={favorites} recents={recents}
          currentPlace={result?.location || location}
          onSelect={chooseLocation}
          onRemoveFavorite={place => setFavorites(prev => toggleFavorite(prev, place))} />
        {displayWeather ? (
          <CurrentWeather weather={displayWeather} location={result.location} unit={unit}
            isFavorite={isFavorite(favorites, result.location)}
            onToggleFavorite={() => setFavorites(prev => toggleFavorite(prev, result.location))} />
        ) : loading && (
          <div className="skeleton-panel" role="status" aria-label="Loading weather">
            <div className="skeleton skeleton-icon" />
            <div className="skeleton skeleton-temp" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line short" />
          </div>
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
          <h2 className="heading">Today</h2>
          <div className="header-controls">
            {updatedLabel && weather && (
              <span className="updated-label" role="status">
                {result.stale ? "Saved" : "Updated"} {updatedLabel}
              </span>
            )}
            <button type="button" className="icon-button" onClick={refresh}
              disabled={loading} aria-label="Refresh weather" title="Refresh (r)">
              <i className={`fa-solid fa-rotate-right${loading ? " spinning" : ""}`} aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" onClick={share}
              disabled={!weather} aria-label="Share weather summary" title="Share / copy summary">
              <i className="fa-solid fa-share-nodes" aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" onClick={shareCard}
              disabled={!weather} aria-label="Download weather card image" title="Download weather card (PNG)">
              <i className="fa-solid fa-image" aria-hidden="true" />
            </button>
            <button type="button" className={`icon-button${settingsOpen ? " active" : ""}`}
              onClick={() => setSettingsOpen(open => !open)}
              aria-expanded={settingsOpen} aria-label="Settings" title="Settings">
              <i className="fa-solid fa-gear" aria-hidden="true" />
            </button>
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
            onToggleNotifications={toggleNotifications} />
        )}
        {shareMessage && <p role="status" className="share-message">{shareMessage}</p>}

        {weather ? (
          <>
            <InsightBanner weather={weather} unit={unit} windUnit={settings.windUnit} />
            <Nowcast weather={weather} />
            <HourlyForecast weather={weather} unit={unit} />
            <HourlyChart weather={weather} unit={unit} />
            <TimeScrubber weather={weather} unit={unit} windUnit={settings.windUnit}
              value={scrub} onChange={setScrub} />
          </>
        ) : loading ? <LoadingIndicator /> : (
          <p className="forecast-unavailable">Hourly forecast unavailable</p>
        )}

        <ForecastSection title="Today's Highlights" weather={weather} loading={loading}>
          <WeatherHighlights weather={weather} isDark={isDark} unit={unit}
            windUnit={settings.windUnit} />
        </ForecastSection>

        <ForecastSection title="Good day for…" weather={weather} loading={loading}>
          <ActivityScores weather={weather} />
        </ForecastSection>

        <ForecastSection
          title={settings.outlookDays === 14 ? "Next 14 Days" : "This Week"}
          weather={weather} loading={loading}>
          <WeeklyForecast weather={weather} unit={unit} windUnit={settings.windUnit}
            outlookDays={settings.outlookDays} />
        </ForecastSection>

        {weather && (
          <ComparePlaces favorites={favorites} currentPlace={result.location}
            unit={unit} onSelect={chooseLocation} />
        )}

        <WeatherFooter />
      </main>
    </div>
  );
}
