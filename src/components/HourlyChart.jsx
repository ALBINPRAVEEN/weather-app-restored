import { useMemo, useState } from "react";
import {
  convertTemperature, formatLocalTime, formatTemperature,
} from "../utils/formatWeather.js";

// Next-24-hours SVG chart: temperature line/area + precipitation-probability
// bars. Hover/tap (and keyboard focus on points) shows a tooltip; a text
// summary keeps the same information available without sight of the chart.
const W = 720;
const H = 220;
const PAD = { top: 26, right: 16, bottom: 34, left: 16 };

export default function HourlyChart({ weather, unit }) {
  const [active, setActive] = useState(null);
  const hours = useMemo(() => (weather.hourly || []).slice(0, 24), [weather]);
  const temps = hours.map(h => convertTemperature(h.temp, unit)).filter(Number.isFinite);
  if (hours.length < 2 || temps.length < 2) return null;

  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = Math.max(4, max - min);
  const lo = min - span * 0.15;
  const hi = max + span * 0.25;
  const x = i => PAD.left + (i / (hours.length - 1)) * (W - PAD.left - PAD.right);
  const y = t => PAD.top + (1 - (t - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const barW = Math.max(6, (W - PAD.left - PAD.right) / hours.length * 0.55);
  const baseline = H - PAD.bottom;

  const points = hours.map((h, i) => {
    const t = convertTemperature(h.temp, unit);
    return Number.isFinite(t) ? { x: x(i), y: y(t), t, hour: h } : null;
  }).filter(Boolean);
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${points[points.length - 1].x.toFixed(1)},${baseline} L${points[0].x.toFixed(1)},${baseline} Z`;

  const maxChance = Math.max(...hours.map(h => h.precipProbability ?? 0));
  const summary = `Next 24 hours: temperatures from ${Math.round(min)}°${unit} to ${Math.round(max)}°${unit}` +
    (maxChance > 0 ? `, precipitation chance peaking at ${Math.round(maxChance)}%.` : ", no precipitation expected.");

  const activeHour = active !== null ? hours[active] : null;

  return (
    <section className="hourly-chart-card" aria-label="Next 24 hours chart">
      <div className="chart-head">
        <h3>Next 24 hours</h3>
        <div className="chart-legend" aria-hidden="true">
          <span className="legend-temp">Temperature °{unit}</span>
          <span className="legend-precip">Precipitation chance</span>
        </div>
      </div>
      <p className="visually-hidden">{summary}</p>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}
          onMouseLeave={() => setActive(null)}>
          {hours.map((h, i) => {
            const chance = Number.isFinite(h.precipProbability) ? h.precipProbability : 0;
            const barH = (chance / 100) * (H - PAD.top - PAD.bottom) * 0.55;
            return chance > 0 ? (
              <rect key={h.dt} className="chart-bar" x={x(i) - barW / 2}
                y={baseline - barH} width={barW} height={barH} rx={3} />
            ) : null;
          })}
          <path className="chart-area" d={area} />
          <path className="chart-line" d={line} fill="none" />
          {points.map((p, i) => (
            <circle key={p.hour.dt} className={`chart-point${active === hours.indexOf(p.hour) ? " active" : ""}`}
              cx={p.x} cy={p.y} r={active === hours.indexOf(p.hour) ? 5 : 3} />
          ))}
          {hours.map((h, i) => (
            <g key={`hit-${h.dt}`}>
              <rect className="chart-hit" x={x(i) - (W / hours.length) / 2} y={0}
                width={W / hours.length} height={H}
                onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />
              {i % 4 === 0 && (
                <text className="chart-axis" x={x(i)} y={H - 12} textAnchor="middle">
                  {formatLocalTime(h.dt, weather.timezone).replace(":00 ", " ")}
                </text>
              )}
              {(i % 4 === 0 || i === hours.length - 1) && Number.isFinite(h.temp) && (
                <text className="chart-temp-label" x={x(i)} y={y(convertTemperature(h.temp, unit)) - 10} textAnchor="middle">
                  {formatTemperature(h.temp, unit)}°
                </text>
              )}
            </g>
          ))}
        </svg>
        {activeHour && (
          <div className="chart-tooltip" role="status"
            style={{ left: `${(x(active) / W) * 100}%` }}>
            <strong>{formatLocalTime(activeHour.dt, weather.timezone)}</strong>
            <span>{formatTemperature(activeHour.temp, unit)}°{unit} · {activeHour.weather[0].description}</span>
            <span>
              {Number.isFinite(activeHour.precipProbability)
                ? `${Math.round(activeHour.precipProbability)}% precipitation chance`
                : "Precipitation chance unavailable"}
              {Number.isFinite(activeHour.precipitation) && activeHour.precipitation > 0
                ? ` · ${activeHour.precipitation.toFixed(1)} mm` : ""}
            </span>
          </div>
        )}
      </div>
      {/* Keyboard/screen-reader access to the same hourly values. */}
      <div className="chart-points-nav" role="group" aria-label="Hourly values">
        {hours.filter((_, i) => i % 3 === 0).map(h => {
          const i = hours.indexOf(h);
          return (
            <button key={h.dt} type="button" className={active === i ? "active" : ""}
              aria-pressed={active === i}
              aria-label={`${formatLocalTime(h.dt, weather.timezone)}, ${formatTemperature(h.temp, unit)} degrees, ${Number.isFinite(h.precipProbability) ? Math.round(h.precipProbability) + "% precipitation chance" : "precipitation chance unavailable"}`}
              onFocus={() => setActive(i)} onClick={() => setActive(i)}>
              {formatLocalTime(h.dt, weather.timezone).replace(":00 ", " ")}
            </button>
          );
        })}
      </div>
    </section>
  );
}
