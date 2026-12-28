import { formatNumber, formatLocalTime, weatherIcon } from "../utils/formatWeather.js";

function HighlightCard({ title, icon, value, unit }) {
  return (
    <article className="h-card">
      <h3 className="h-title">{title}</h3>
      <img src={weatherIcon(icon)} width={100} alt="" />
      <div className="hl-value">
        <strong>{value}</strong>
        {unit && <span>{unit}</span>}
      </div>
    </article>
  );
}

function SunTimes({ current, timezone }) {
  return (
    <article className="h-card sun" aria-label="Sunrise and sunset">
      {["sunrise", "sunset"].map(event => (
        <div className="sun-info" key={event}>
          <img src={weatherIcon(event)} width={50} alt="" />
          <div>
            {formatLocalTime(current[event], timezone)}
            <span>{event === "sunrise" ? "Sunrise" : "Sunset"}</span>
          </div>
        </div>
      ))}
    </article>
  );
}

export default function WeatherHighlights({ weather, isDark }) {
  const { current, timezone } = weather;

  return (
    <div className="highlight-container">
      <HighlightCard title="Humidity" icon="humidity" value={formatNumber(current.humidity)} unit="%" />
      <HighlightCard title="Wind Speed" icon={isDark ? "wind-night" : "wind-day"} value={formatNumber(current.wind_speed, 1)} unit="m/s" />
      <SunTimes current={current} timezone={timezone} />
      <HighlightCard title="Clouds" icon="clouds" value={formatNumber(current.clouds)} unit="%" />
      <HighlightCard title="UV Index" icon="uv" value={formatNumber(current.uvi, 1)} />
      <HighlightCard title="Pressure" icon="pressure" value={formatNumber(current.pressure)} unit="hPa" />
    </div>
  );
}
