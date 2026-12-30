import { formatLocalTime } from "../utils/formatWeather.js";
import { summarizeNowcast } from "../utils/nowcast.js";

// Next-2-hours precipitation nowcast (Open-Meteo minutely_15).
// Hidden entirely when the model has no minutely data for the place.
export default function Nowcast({ weather }) {
  const nowcast = summarizeNowcast(weather.minutely, weather.timezone);
  if (!nowcast) return null;
  const max = Math.max(0.5, ...nowcast.slots.map(s => s.precipitation ?? 0));

  return (
    <section className="nowcast-card" aria-label="Precipitation in the next 2 hours">
      <div className="chart-head">
        <h3><i className={`fa-solid ${{
          Hail: "fa-cloud-bolt", "Freezing rain": "fa-icicles",
          Thunderstorm: "fa-cloud-bolt", Snow: "fa-snowflake",
          Drizzle: "fa-cloud-rain", Rain: "fa-cloud-showers-heavy",
        }[nowcast.kind] || "fa-cloud-rain"}`} aria-hidden="true" /> Next 2 hours</h3>
        {nowcast.totalMm > 0 && <span className="nowcast-total">{nowcast.totalMm.toFixed(1)} mm total</span>}
      </div>
      <p className="nowcast-summary">{nowcast.summary}</p>
      <div className="nowcast-bars" role="img"
        aria-label={`${nowcast.summary} Bars show precipitation per 15 minutes.`}>
        {nowcast.slots.map(slot => {
          const mm = Number.isFinite(slot.precipitation) ? slot.precipitation : 0;
          return (
            <div key={slot.dt} className="nowcast-slot" title={`${formatLocalTime(slot.dt, weather.timezone)} · ${slot.weather?.[0]?.description || ""} · ${mm.toFixed(1)} mm`}>
              <span className={`nowcast-bar${mm >= 0.1 ? " wet" : ""}`}
                style={{ height: `${Math.max(4, (mm / max) * 100)}%` }} />
              <small>{formatLocalTime(slot.dt, weather.timezone).replace(":00 ", " ").replace(/:\d\d /, " ")}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
