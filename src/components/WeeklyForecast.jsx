import { useState } from "react";
import {
  formatLocalDate, formatLocalDay, formatLocalTime, formatNumber,
  formatPrecipitation, formatTemperature, formatWind, polarPhase, uvCategory, weatherIcon,
} from "../utils/formatWeather.js";

// Apple-Weather-style week: each row's range bar is scaled to the week's
// overall low/high, with a marker for the current temperature on Today.
// Tapping a day expands its real forecast details.
export default function WeeklyForecast({ weather, unit, windUnit, outlookDays = 7 }) {
  const [openDt, setOpenDt] = useState(null);
  const { timezone, current } = weather;
  const daily = weather.daily.slice(0, outlookDays);
  const lows = daily.map(d => d.temp.min).filter(Number.isFinite);
  const highs = daily.map(d => d.temp.max).filter(Number.isFinite);
  const weekMin = lows.length ? Math.min(...lows) : null;
  const weekMax = highs.length ? Math.max(...highs) : null;
  const span = weekMin !== null && weekMax !== null ? Math.max(1, weekMax - weekMin) : null;
  const pct = value => span === null || !Number.isFinite(value)
    ? null : ((value - weekMin) / span) * 100;

  return (
    <div className="week-list">
      {daily.map((day, index) => {
        const isToday = index === 0;
        const open = openDt === day.dt;
        const left = pct(day.temp.min);
        const width = left !== null && pct(day.temp.max) !== null
          ? Math.max(4, pct(day.temp.max) - left) : null;
        const nowLeft = isToday ? pct(current.temp) : null;
        const label = isToday ? "Today" : formatLocalDay(day.dt, timezone);
        return (
          <article key={day.dt} className={`week-day${open ? " open" : ""}`}>
            <button type="button" className="week-row" aria-expanded={open}
              aria-label={`${label}, ${day.weather[0].description}, high ${formatTemperature(day.temp.max, unit)} degrees, low ${formatTemperature(day.temp.min, unit)} degrees${Number.isFinite(day.precip_probability_max) ? `, precipitation chance up to ${Math.round(day.precip_probability_max)}%` : ""}. ${open ? "Hide" : "Show"} details.`}
              onClick={() => setOpenDt(open ? null : day.dt)}>
              <span className="week-day-name">
                <strong>{label}</strong>
                <small>{formatLocalDate(day.dt, timezone)}</small>
              </span>
              <span className="week-condition">
                <img src={weatherIcon(day.weather[0].icon)} width={44} alt={day.weather[0].description} />
                {Number.isFinite(day.precip_probability_max) && day.precip_probability_max >= 10 && (
                  <small className="week-precip">
                    <i className="fa-solid fa-droplet" aria-hidden="true" /> {Math.round(day.precip_probability_max)}%
                  </small>
                )}
              </span>
              <span className="week-range">
                <span className="week-low">{formatTemperature(day.temp.min, unit)}°</span>
                <span className="range-track" aria-hidden="true">
                  {left !== null && (
                    <span className="range-bar" style={{ left: `${left}%`, width: `${width}%` }} />
                  )}
                  {nowLeft !== null && nowLeft >= 0 && nowLeft <= 100 && (
                    <span className="range-now" style={{ left: `${nowLeft}%` }} title="Now" />
                  )}
                </span>
                <span className="week-high">{formatTemperature(day.temp.max, unit)}°</span>
              </span>
              <i className={`fa-solid fa-chevron-down week-chevron${open ? " flipped" : ""}`} aria-hidden="true" />
            </button>
            {open && (
              <dl className="week-details">
                <div><dt>Condition</dt><dd className="capitalize">{day.weather[0].description}</dd></div>
                <div><dt>Feels like</dt><dd>{formatTemperature(day.feels_like?.max, unit)}° / {formatTemperature(day.feels_like?.min, unit)}°{unit}</dd></div>
                <div><dt>Precipitation</dt><dd>{formatPrecipitation(day.precipitation_sum)}
                  {Number.isFinite(day.precip_probability_max) ? ` · up to ${Math.round(day.precip_probability_max)}% chance` : ""}</dd></div>
                <div><dt>UV max</dt><dd>{formatNumber(day.uv_max, 1)}{uvCategory(day.uv_max) ? ` (${uvCategory(day.uv_max)})` : ""}</dd></div>
                <div><dt>Wind gusts</dt><dd>{Number.isFinite(day.wind_gusts_max)
                  ? `Up to ${formatWind(day.wind_gusts_max, windUnit)} ${windUnit}` : "—"}</dd></div>
                <div><dt>Sunrise / Sunset</dt><dd>{(() => {
                  const polar = polarPhase(day.sunrise, day.sunset, undefined, day.daylight_duration);
                  return polar === "polar-day" ? "Polar day — sun stays up"
                    : polar === "polar-night" ? "Polar night — no sunrise"
                    : `${formatLocalTime(day.sunrise, timezone)} / ${formatLocalTime(day.sunset, timezone)}`;
                })()}</dd></div>
              </dl>
            )}
          </article>
        );
      })}
    </div>
  );
}
