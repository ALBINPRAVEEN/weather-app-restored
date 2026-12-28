import { formatTemperature, weatherIcon } from "../utils/formatWeather.js";

export default function ForecastCard({ title, time, condition, high, low, unit }) {
  return (
    <article className="forecast-card">
      <div className="forecast-day">
        {title}{time && <>, <span>{time}</span></>}
      </div>
      <img src={weatherIcon(condition.icon)} alt="" width={100} />
      <div className="forecast-description">{condition.description}</div>
      <div className="minmax-temp">
        {formatTemperature(high, unit)}°
        {low !== undefined && <span>{formatTemperature(low, unit)}°</span>}
      </div>
    </article>
  );
}
