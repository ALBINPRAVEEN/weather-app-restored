import { formatTemperature, formatLocalDay, formatLocalTime, weatherIcon } from "../utils/formatWeather.js";

export default function CurrentWeather({ weather, location, unit }) {
  const { current, timezone } = weather;
  const { icon, description } = current.weather[0];

  return (
    <>
      <img className="weather-icon" src={weatherIcon(icon)} alt="" />
      <h1 className="temp">
        {formatTemperature(current.temp, unit)}<span>°{unit}</span>
      </h1>
      <p className="feels-like">
        Feels like {formatTemperature(current.feels_like, unit)} °{unit}
      </p>
      <div className="description">
        <i className="fa-brands fa-cloudversify" aria-hidden="true" />&nbsp;
        {description}
      </div>
      <div className="divider" />
      <div className="day">
        {formatLocalDay(current.dt, timezone)}, <span>{formatLocalTime(current.dt, timezone)}</span>
      </div>
      <div className="city">
        <i className="fa-solid fa-location-dot" aria-hidden="true" />{" "}
        {[location.name, location.country].filter(Boolean).join(", ")}
      </div>
    </>
  );
}
