import { formatTemperature, weatherIcon } from "../utils/formatWeather.js";

export default function ForecastCard({ title, time, condition, high, low, unit, precipProbability, precipitation }) {
  const showPrecip = Number.isFinite(precipProbability) || Number.isFinite(precipitation);
  return (
    <article className="forecast-card">
      <div className="forecast-day">
        {title}{time && <>, <span>{time}</span></>}
      </div>
      <img src={weatherIcon(condition.icon)} alt={condition.description} width={100} />
      <div className="forecast-description">{condition.description}</div>
      {showPrecip && (
        <div className="forecast-precip"
          aria-label={`${Number.isFinite(precipProbability) ? Math.round(precipProbability) + "% precipitation chance" : ""}${Number.isFinite(precipitation) && precipitation > 0 ? `, ${precipitation.toFixed(1)} millimeters` : ""}`}>
          <i className="fa-solid fa-droplet" aria-hidden="true" />{" "}
          {Number.isFinite(precipProbability) ? `${Math.round(precipProbability)}%` : "—"}
          {Number.isFinite(precipitation) && precipitation > 0 && <span> · {precipitation.toFixed(1)} mm</span>}
        </div>
      )}
      <div className="minmax-temp">
        {formatTemperature(high, unit)}°
        {low !== undefined && <span>{formatTemperature(low, unit)}°</span>}
      </div>
    </article>
  );
}
