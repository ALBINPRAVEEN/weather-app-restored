import { useMemo, useState } from "react";
import {
  convertTemperature, convertWind, formatLocalTime, formatTemperature,
} from "../utils/formatWeather.js";
import { t } from "../utils/i18n.js";

// Next-24-hours SVG chart with metric tabs: temperature (with precip-
// chance bars), precipitation, wind, humidity, UV, pressure. Hover/tap
// and keyboard buttons show values; a text summary carries the same
// information without sight of the chart.
const W = 720;
const H = 220;
const PAD = { top: 26, right: 16, bottom: 34, left: 16 };

const METRICS = [
  { key: "temp", label: "Temperature" },
  { key: "precipitation", label: "Precipitation" },
  { key: "wind", label: "Wind" },
  { key: "humidity", label: "Humidity" },
  { key: "uvi", label: "UV" },
  { key: "pressure", label: "Pressure" },
];

export default function HourlyChart({ weather, unit, windUnit = "km/h", lang = "en" }) {
  const [active, setActive] = useState(null);
  const [metric, setMetric] = useState("temp");
  const hours = useMemo(() => (weather.hourly || []).slice(0, 24), [weather]);
  if (hours.length < 2) return null;

  const metricDef = {
    temp: {
      value: h => convertTemperature(h.temp, unit),
      format: h => `${formatTemperature(h.temp, unit)}°${unit}`,
      unitLabel: `°${unit}`, minSpan: 4, zeroBase: false,
    },
    precipitation: {
      value: h => h.precipitation,
      format: h => Number.isFinite(h.precipitation) ? `${h.precipitation.toFixed(1)} mm` : "—",
      unitLabel: "mm", minSpan: 1, zeroBase: true,
    },
    wind: {
      value: h => convertWind(h.wind_speed, windUnit),
      format: h => Number.isFinite(h.wind_speed)
        ? `${Math.round(convertWind(h.wind_speed, windUnit))} ${windUnit}` : "—",
      unitLabel: windUnit, minSpan: 10, zeroBase: true,
    },
    humidity: {
      value: h => h.humidity,
      format: h => Number.isFinite(h.humidity) ? `${Math.round(h.humidity)}%` : "—",
      unitLabel: "%", minSpan: 20, zeroBase: false,
    },
    uvi: {
      value: h => h.uvi,
      format: h => Number.isFinite(h.uvi) ? `UV ${h.uvi.toFixed(1)}` : "—",
      unitLabel: "UV", minSpan: 3, zeroBase: true,
    },
    pressure: {
      value: h => h.pressure,
      format: h => Number.isFinite(h.pressure) ? `${Math.round(h.pressure)} hPa` : "—",
      unitLabel: "hPa", minSpan: 4, zeroBase: false,
    },
  }[metric];

  const values = hours.map(metricDef.value).filter(Number.isFinite);
  if (values.length < 2) {
    return (
      <section className="hourly-chart-card" aria-label={t(lang, "chartTitle")}>
        <div className="chart-head"><h3>{t(lang, "chartTitle")}</h3></div>
        <div className="chart-tabs" role="group" aria-label="Chart metric">
          {METRICS.map(m => (
            <button key={m.key} type="button" aria-pressed={metric === m.key}
              className={metric === m.key ? "active" : ""}
              onClick={() => { setMetric(m.key); setActive(null); }}>{m.label}</button>
          ))}
        </div>
        <p className="h-sub">No {METRICS.find(m => m.key === metric).label.toLowerCase()} data for the next 24 hours — pick another metric.</p>
      </section>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(metricDef.minSpan, max - min);
  const lo = metricDef.zeroBase ? 0 : min - span * 0.15;
  const hi = metricDef.zeroBase ? Math.max(span, max * 1.15) : max + span * 0.25;
  const x = i => PAD.left + (i / (hours.length - 1)) * (W - PAD.left - PAD.right);
  const y = v => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const barW = Math.max(6, (W - PAD.left - PAD.right) / hours.length * 0.55);
  const baseline = H - PAD.bottom;

  const points = hours.map((h, i) => {
    const v = metricDef.value(h);
    return Number.isFinite(v) ? { x: x(i), y: y(v), v, hour: h, i } : null;
  }).filter(Boolean);
  const line = points.map((p, i) =>
    `${i === 0 || p.i !== points[i - 1].i + 1 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${points[points.length - 1].x.toFixed(1)},${baseline} L${points[0].x.toFixed(1)},${baseline} Z`;
  const maxChance = Math.max(...hours.map(h => h.precipProbability ?? 0));
  const metricLabel = METRICS.find(m => m.key === metric).label;
  const summary = `Next 24 hours ${metricLabel.toLowerCase()}: from ${metric === "temp" ? `${Math.round(min)}°${unit}` : `${Math.round(min * 10) / 10} ${metricDef.unitLabel}`} to ${metric === "temp" ? `${Math.round(max)}°${unit}` : `${Math.round(max * 10) / 10} ${metricDef.unitLabel}`}` +
    (metric === "temp" && maxChance > 0 ? `, precipitation chance peaking at ${Math.round(maxChance)}%.` : ".");
  const activeHour = active !== null ? hours[active] : null;

  return (
    <section className="hourly-chart-card" aria-label={t(lang, "chartTitle")}>
      <div className="chart-head">
        <h3>{t(lang, "chartTitle")}</h3>
        <div className="chart-legend" aria-hidden="true">
          <span className="legend-temp">{metricLabel} {metricDef.unitLabel}</span>
          {metric === "temp" && <span className="legend-precip">Precipitation chance</span>}
        </div>
      </div>
      <div className="chart-tabs" role="group" aria-label="Chart metric">
        {METRICS.map(m => (
          <button key={m.key} type="button" aria-pressed={metric === m.key}
            className={metric === m.key ? "active" : ""}
            onClick={() => { setMetric(m.key); setActive(null); }}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="visually-hidden">{summary}</p>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}
          onMouseLeave={() => setActive(null)}>
          {metric === "temp" && hours.map((h, i) => {
            const chance = Number.isFinite(h.precipProbability) ? h.precipProbability : 0;
            const barH = (chance / 100) * (H - PAD.top - PAD.bottom) * 0.55;
            return chance > 0 ? (
              <rect key={h.dt} className="chart-bar" x={x(i) - barW / 2}
                y={baseline - barH} width={barW} height={barH} rx={3} />
            ) : null;
          })}
          <path className="chart-area" d={area} />
          <path className="chart-line" d={line} fill="none" />
          {points.map(p => (
            <circle key={p.hour.dt} className={`chart-point${active === p.i ? " active" : ""}`}
              cx={p.x} cy={p.y} r={active === p.i ? 5 : 3} />
          ))}
          {hours.map((h, i) => (
            <g key={`hit-${h.dt}`}>
              <rect className="chart-hit" x={x(i) - (W / hours.length) / 2} y={0}
                width={W / hours.length} height={H}
                onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />
              {i % 4 === 0 && (
                <text className="chart-axis" x={x(i)} y={H - 12}
                  textAnchor={i === 0 ? "start" : i === hours.length - 1 ? "end" : "middle"}>
                  {formatLocalTime(h.dt, weather.timezone).replace(":00 ", " ")}
                </text>
              )}
              {(i % 4 === 0 || i === hours.length - 1) && Number.isFinite(metricDef.value(h)) && (
                <text className="chart-temp-label" x={x(i)} y={y(metricDef.value(h)) - 10} textAnchor="middle">
                  {metric === "temp" ? `${formatTemperature(h.temp, unit)}°`
                    : Math.round(metricDef.value(h) * 10) / 10}
                </text>
              )}
            </g>
          ))}
        </svg>
        {activeHour && (
          <div className="chart-tooltip" role="status"
            style={{ left: `clamp(76px, ${(x(active) / W) * 100}%, calc(100% - 76px))` }}>
            <strong>{formatLocalTime(activeHour.dt, weather.timezone)}</strong>
            <span>{metricDef.format(activeHour)} · {activeHour.weather[0].description}</span>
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
      <div className="chart-points-nav" role="group" aria-label="Hourly values">
        {hours.filter((_, i) => i % 3 === 0).map(h => {
          const i = hours.indexOf(h);
          return (
            <button key={h.dt} type="button" className={active === i ? "active" : ""}
              aria-pressed={active === i}
              aria-label={`${formatLocalTime(h.dt, weather.timezone)}, ${metricLabel} ${metricDef.format(h)}`}
              onFocus={() => setActive(i)} onClick={() => setActive(i)}>
              {formatLocalTime(h.dt, weather.timezone).replace(":00 ", " ")}
            </button>
          );
        })}
      </div>
    </section>
  );
}
