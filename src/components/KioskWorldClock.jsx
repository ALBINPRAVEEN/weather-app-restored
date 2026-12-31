import { useEffect, useState } from "react";
import getWeather, { searchPlaces } from "../services/weatherApi.js";
import { formatLocalTime, formatTemperature, weatherIcon } from "../utils/formatWeather.js";
import { greeting } from "../utils/exporters.js";
import {
  WORLD_CLOCK_PRESETS, buildWorldClockRows, formatWorldTime, formatWorldDate,
  samePlace, sanitizeClockCities, addClockCity, removeClockCity,
} from "../utils/worldClock.js";
import { loadJSON, saveJSON } from "../utils/storage.js";

// Fullscreen kiosk / clock screensaver: big local time, current
// weather, next hours. Exit button or Esc; respects reduced motion
// (no animation defined for it).
export function KioskMode({ weather, location, unit, onExit, timeFormat = "12h", lang = "en" }) {
  const [now, setNow] = useState(Date.now());
  const exitRef = useState(() => ({ current: onExit }))[0];
  exitRef.current = onExit;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const onKey = e => { if (e.key === "Escape") exitRef.current(); };
    let wasFullscreen = false;
    const onFsChange = () => {
      if (document.fullscreenElement) wasFullscreen = true;
      else if (wasFullscreen) exitRef.current();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFsChange);
    try {
      const request = document.documentElement.requestFullscreen?.();
      if (request?.catch) request.catch(() => {});
    } catch { /* fullscreen is optional */ }
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
      if (document.fullscreenElement) {
        try { document.exitFullscreen?.()?.catch?.(() => {}); } catch { /* ignore */ }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!weather) return null;
  const { current, timezone } = weather;
  const clock = new Intl.DateTimeFormat(lang, {
    timeZone: timezone, hour: "numeric", minute: "2-digit", second: "2-digit",
    hourCycle: timeFormat === "24h" ? "h23" : "h12",
  }).format(now);
  const date = new Intl.DateTimeFormat(lang, {
    timeZone: timezone, weekday: "long", month: "long", day: "numeric",
  }).format(now);
  const hourLocal = Number(new Intl.DateTimeFormat("en", {
    timeZone: timezone, hour: "numeric", hourCycle: "h23",
  }).format(now));

  return (
    <div className="kiosk" role="dialog" aria-modal="true" aria-label="Kiosk mode">
      <button type="button" className="kiosk-exit pill-button" onClick={onExit}>
        Exit kiosk (Esc)
      </button>
      <p className="kiosk-greeting">{greeting(hourLocal, current.weather[0].description)}</p>
      <p className="kiosk-clock">{clock}</p>
      <p className="kiosk-date">{date} · {location.name}</p>
      <div className="kiosk-weather">
        <img src={weatherIcon(current.weather[0].icon)} alt={current.weather[0].description} />
        <span className="kiosk-temp">
          {formatTemperature(current.temp, unit)}°{unit}
        </span>
        <span className="capitalize">{current.weather[0].description}</span>
        <span>{Number.isFinite(current.feels_like) &&
          <>Feels {formatTemperature(current.feels_like, unit)}° · </>}
          H {formatTemperature(weather.daily[0]?.temp?.max, unit)}° /
          L {formatTemperature(weather.daily[0]?.temp?.min, unit)}°</span>
      </div>
      <div className="kiosk-hours">
        {(weather.hourly || []).slice(0, 6).map(hour => (
          <span key={hour.dt}>
            {formatLocalTime(hour.dt, timezone)}<br />
            <strong>{formatTemperature(hour.temp, unit)}°</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

// World clock: current place first, favorites, user-added cities
// (search + preset chips, persisted), then preset world cities —
// never an empty dead section. Times tick live in real IANA zones
// and respect the 12/24h setting. Added/preset cards can be removed.
export function WorldClock({ favorites, unit, onSelect, currentPlace,
  currentTimezone, currentWeather, timeFormat = "12h" }) {
  const [placeWeather, setPlaceWeather] = useState({});
  const [now, setNow] = useState(Date.now());
  const [custom, setCustom] = useState(
    () => sanitizeClockCities(loadJSON("world-clock-cities", [])));
  const [hidden, setHidden] = useState(
    () => sanitizeClockCities(loadJSON("world-clock-hidden", [])));
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMsg, setSearchMsg] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (activeIndex >= 0 && results[activeIndex]) {
      document.getElementById(`world-clock-option-${results[activeIndex].id}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, results]);
  useEffect(() => saveJSON("world-clock-cities", custom), [custom]);
  useEffect(() => saveJSON("world-clock-hidden", hidden), [hidden]);

  const rows = buildWorldClockRows({
    current: currentPlace ? { ...currentPlace, timezone: currentTimezone } : null,
    favorites: favorites || [], custom, hidden,
  });
  const fetchPlaces = rows
    .filter(r => r.kind === "favorite" || r.kind === "custom")
    .map(r => r.place).slice(0, 12);
  const fetchKey = fetchPlaces.map(p => `${p.lat},${p.lon}`).join("|");
  const shownPresets = new Set(rows.filter(r => r.kind === "preset")
    .map(r => r.place.name));
  const addablePresets = WORLD_CLOCK_PRESETS.filter(p =>
    !shownPresets.has(p.name) &&
    !rows.some(r => samePlace(r.place, p)));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!fetchPlaces.length) return undefined;
    const controller = new AbortController();
    fetchPlaces.forEach(place => {
      getWeather(place.lon, place.lat, controller.signal, { extras: false })
        .then(weather => {
          if (!controller.signal.aborted)
            setPlaceWeather(prev => ({ ...prev, [`${place.lat},${place.lon}`]: weather }));
        })
        .catch(() => {});
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchKey]);

  // City search (same Open-Meteo geocoding as the main search).
  useEffect(() => {
    setResults([]); setSearchMsg("");
    if (!searchOpen || query.trim().length < 2) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await searchPlaces(query, controller.signal);
        if (controller.signal.aborted) return;
        setResults(found);
        if (!found.length) setSearchMsg("No matching places. Try a different city.");
      } catch (err) {
        if (!controller.signal.aborted) setSearchMsg(err.message);
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, searchOpen]);

  const addCity = place => {
    setCustom(prev => addClockCity(prev, place));
    setHidden(prev => removeClockCity(prev, place));
    setQuery(""); setResults([]); setSearchOpen(false); setActiveIndex(-1);
    setSearchMsg(rows.some(r => samePlace(r.place, place))
      ? `${place.name} is already on your world clock.`
      : custom.length >= 12 ? "World clock is full (12 cities) — remove one first." : "");
  };
  const removeRow = ({ place, kind }) => {
    if (kind === "custom") {
      setCustom(prev => removeClockCity(prev, place));
      // If it is also a preset, hide the preset too so it stays removed.
      if (WORLD_CLOCK_PRESETS.some(p => samePlace(p, place))) {
        setHidden(prev => addClockCity(prev, place));
      }
    } else if (kind === "preset") setHidden(prev => addClockCity(prev, place));
  };

  return (
    <div className="world-clock">
      <div className="world-clock-tools">
        <div className="world-clock-search"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSearchOpen(false); }}>
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input type="search" value={query} autoComplete="off"
            aria-label="Search for a city to add to the world clock"
            placeholder="Add a city…"
            role="combobox" aria-expanded={searchOpen && results.length > 0}
            aria-controls="world-clock-results"
            aria-activedescendant={activeIndex >= 0 && results[activeIndex]
              ? `world-clock-option-${results[activeIndex].id}` : undefined}
            onFocus={() => { if (query.trim().length >= 2) setSearchOpen(true); }}
            onChange={e => { setQuery(e.target.value); setSearchOpen(true); setActiveIndex(-1); }}
            onKeyDown={e => {
              if (e.key === "Escape") { setSearchOpen(false); setActiveIndex(-1); }
              else if (e.key === "ArrowDown" && results.length) {
                e.preventDefault(); setSearchOpen(true);
                setActiveIndex(i => (i + 1) % results.length);
              } else if (e.key === "ArrowUp" && results.length) {
                e.preventDefault();
                setActiveIndex(i => (i <= 0 ? results.length - 1 : i - 1));
              } else if (e.key === "Enter" && results.length) {
                e.preventDefault();
                addCity(results[activeIndex >= 0 ? activeIndex : 0]);
              }
            }} />
          {searchOpen && query.trim().length >= 2 && (
            <div className="search-results world-clock-results"
              id="world-clock-results" role="listbox" aria-label="Matching places">
              {results.map((place, index) => (
                <button type="button" key={place.id}
                  id={`world-clock-option-${place.id}`} role="option"
                  aria-selected={index === activeIndex}
                  className={index === activeIndex ? "active-option" : ""}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => addCity(place)}>
                  <strong>{place.name}</strong>
                  <small>{[place.region, place.countryName].filter(Boolean).join(", ")}</small>
                </button>
              ))}
              {searchMsg && <p role="status">{searchMsg}</p>}
            </div>
          )}
        </div>
        {addablePresets.length > 0 && (
          <div className="world-clock-chips" aria-label="Add a preset city">
            {addablePresets.map(place => (
              <button key={place.name} type="button" className="history-chip"
                onClick={() => addCity(place)}>
                + {place.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {searchMsg && !searchOpen && <p role="status" className="location-status">{searchMsg}</p>}
      <div className="world-clock-strip">
        {rows.map(row => {
          const { place, timezone, kind } = row;
          const weather = kind === "current" ? null
            : placeWeather[`${place.lat},${place.lon}`];
          const tz = timezone || weather?.timezone || null;
          const time = formatWorldTime(now, tz, timeFormat);
          const date = formatWorldDate(now, tz);
          const temp = kind === "current" ? currentWeather?.temp : weather?.current?.temp;
          const desc = kind === "current"
            ? currentWeather?.weather?.[0]?.description
            : weather?.current?.weather?.[0]?.description;
          const removable = kind === "custom" || kind === "preset";
          return (
            <div key={`${kind}:${place.lat},${place.lon}`}
              className={`world-clock-card${kind === "current" ? " current" : ""}`}>
              <button type="button" className="world-clock-main"
                onClick={() => onSelect(place)}
                aria-label={`${place.name}${kind === "current" ? " (current place)" : ""}${time ? `, ${time}` : ""}. Show its weather.`}>
                <strong>
                  {kind === "favorite" && <i className="fa-solid fa-star" aria-hidden="true" />}
                  {place.name}
                  {kind === "current" && <span className="world-clock-badge">Here</span>}
                </strong>
                <span className="world-clock-time">{time || "—"}</span>
                <span>
                  {date}
                  {Number.isFinite(temp) && <> · {formatTemperature(temp, unit)}°{unit}</>}
                  {desc && <> · <span className="capitalize">{desc}</span></>}
                </span>
              </button>
              {removable && (
                <button type="button" className="world-clock-remove"
                  aria-label={`Remove ${place.name} from world clock`}
                  title={`Remove ${place.name}`}
                  onClick={() => removeRow(row)}>
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
