import { formatLocalTime, formatTemperature, formatWind } from "../utils/formatWeather.js";

// Slider over the next 24 hours: previews that hour in the left panel
// (and the sky follows). value=null means "now".
export default function TimeScrubber({ weather, unit, windUnit, value, onChange }) {
  const hours = (weather.hourly || []).slice(0, 24);
  if (hours.length < 2) return null;
  const preview = value !== null ? hours[value] : null;

  return (
    <section className="scrubber-card" aria-label="Preview a future hour">
      <div className="chart-head">
        <h3><i className="fa-solid fa-clock" aria-hidden="true" /> Time travel</h3>
        {preview ? (
          <button type="button" className="pill-button" onClick={() => onChange(null)}>
            Back to now
          </button>
        ) : (
          <span className="scrubber-hint">Drag to preview the next 24h</span>
        )}
      </div>
      <input type="range" min={0} max={hours.length - 1} step={1}
        value={value ?? 0}
        aria-label="Preview hour"
        aria-valuetext={preview
          ? `${formatLocalTime(preview.dt, weather.timezone)}, ${formatTemperature(preview.temp, unit)} degrees, ${preview.weather[0].description}`
          : "Now"}
        onChange={e => onChange(Number(e.target.value))} />
      <div className="scrubber-scale" aria-hidden="true">
        <span>Now</span>
        <span>{formatLocalTime(hours[Math.floor(hours.length / 2)].dt, weather.timezone)}</span>
        <span>{formatLocalTime(hours[hours.length - 1].dt, weather.timezone)}</span>
      </div>
      {preview && (
        <p className="scrubber-preview" role="status">
          Previewing <strong>{formatLocalTime(preview.dt, weather.timezone)}</strong> —{" "}
          {formatTemperature(preview.temp, unit)}°{unit}, {preview.weather[0].description}
          {Number.isFinite(preview.precipProbability) ? `, ${Math.round(preview.precipProbability)}% precipitation chance` : ""}
          {Number.isFinite(preview.wind_speed) ? `, wind ${formatWind(preview.wind_speed, windUnit)} ${windUnit}` : ""}.
          The panel on the left shows this hour.
        </p>
      )}
    </section>
  );
}
