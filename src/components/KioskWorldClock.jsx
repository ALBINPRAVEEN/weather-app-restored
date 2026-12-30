import { useEffect, useState } from "react";
import getWeather from "../services/weatherApi.js";
import { formatLocalTime, formatTemperature, weatherIcon } from "../utils/formatWeather.js";
import { greeting } from "../utils/exporters.js";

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

// World-clock strip for favorite places: live local time + temp each.
export function WorldClock({ favorites, unit, onSelect }) {
  const [rows, setRows] = useState([]);
  const [now, setNow] = useState(Date.now());
  const places = (favorites || []).slice(0, 6);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!places.length) { setRows([]); return undefined; }
    const controller = new AbortController();
    Promise.all(places.map(place =>
      getWeather(place.lon, place.lat, controller.signal, { extras: false })
        .then(weather => ({ place, weather }))
        .catch(() => null)))
      .then(results => {
        if (!controller.signal.aborted) setRows(results.filter(Boolean));
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favorites]);

  if (!places.length) {
    return <p className="forecast-unavailable">
      Save favorite places (star) and their local times will show here.
    </p>;
  }
  return (
    <div className="world-clock-strip">
      {rows.map(({ place, weather }) => (
        <button key={`${place.lat},${place.lon}`} type="button" className="world-clock-card"
          onClick={() => onSelect(place)}
          aria-label={`${place.name}, ${formatLocalTime(now / 1000, weather.timezone)}, ${formatTemperature(weather.current.temp, unit)} degrees`}>
          <strong>{place.name}</strong>
          <span className="world-clock-time">
            {formatLocalTime(now / 1000, weather.timezone)}
          </span>
          <span>{formatTemperature(weather.current.temp, unit)}°{unit} ·
            {" "}{weather.current.weather[0].description}</span>
        </button>
      ))}
      {!rows.length && <p role="status" className="forecast-unavailable">Loading world clock…</p>}
    </div>
  );
}
