import { useEffect, useState } from "react";
import getWeather from "../services/weatherApi.js";
import { formatLocalTime, formatTemperature, weatherIcon } from "../utils/formatWeather.js";
import { greeting } from "../utils/exporters.js";
import { buildWorldClockRows, formatWorldTime, formatWorldDate } from "../utils/worldClock.js";

// Fullscreen kiosk / clock screensaver: big local time, current
// weather, next hours. Exit button or Esc; respects reduced motion
// (no animation defined for it).
export function KioskMode({ weather, location, unit, onExit }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const onKey = e => { if (e.key === "Escape") onExit(); };
    window.addEventListener("keydown", onKey);
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [onExit]);

  if (!weather) return null;
  const { current, timezone } = weather;
  const clock = new Intl.DateTimeFormat("en", {
    timeZone: timezone, hour: "numeric", minute: "2-digit", second: "2-digit",
  }).format(now);
  const date = new Intl.DateTimeFormat("en", {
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

// World clock: current place first, then favorites (with live temp),
// then preset world cities — never an empty dead section. Times tick
// live in real IANA zones and respect the 12/24h setting.
export function WorldClock({ favorites, unit, onSelect, currentPlace,
  currentTimezone, currentWeather, timeFormat = "12h" }) {
  const [favWeather, setFavWeather] = useState({});
  const [now, setNow] = useState(Date.now());
  const rows = buildWorldClockRows({
    current: currentPlace ? { ...currentPlace, timezone: currentTimezone } : null,
    favorites: favorites || [],
  });
  const favKey = (favorites || []).map(f => `${f.lat},${f.lon}`).join("|");

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const favs = (favorites || []).slice(0, 6);
    if (!favs.length) { setFavWeather({}); return undefined; }
    const controller = new AbortController();
    favs.forEach(place => {
      getWeather(place.lon, place.lat, controller.signal, { extras: false })
        .then(weather => {
          if (!controller.signal.aborted)
            setFavWeather(prev => ({ ...prev, [`${place.lat},${place.lon}`]: weather }));
        })
        .catch(() => {});
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favKey]);

  return (
    <div className="world-clock-strip">
      {rows.map(({ place, timezone, kind }) => {
        const weather = kind === "current" ? null
          : favWeather[`${place.lat},${place.lon}`];
        const tz = timezone || weather?.timezone || null;
        const time = formatWorldTime(now, tz, timeFormat);
        const date = formatWorldDate(now, tz);
        const temp = kind === "current" ? currentWeather?.temp : weather?.current?.temp;
        const desc = kind === "current"
          ? currentWeather?.weather?.[0]?.description
          : weather?.current?.weather?.[0]?.description;
        return (
          <button key={`${kind}:${place.lat},${place.lon}`} type="button"
            className={`world-clock-card${kind === "current" ? " current" : ""}`}
            onClick={() => onSelect(place)}
            aria-label={`${place.name}${kind === "current" ? " (current place)" : ""}${time ? `, ${time}` : ""}`}>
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
        );
      })}
    </div>
  );
}
