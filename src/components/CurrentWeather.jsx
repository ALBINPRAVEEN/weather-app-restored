import { conditionFaIcon, formatTemperature, formatLocalDay, formatLocalTime, weatherIcon } from "../utils/formatWeather.js";
import { t } from "../utils/i18n.js";

export default function CurrentWeather({ weather, location, unit, lang = "en", isFavorite, onToggleFavorite }) {
  const { current, timezone } = weather;
  const { icon, description, code } = current.weather[0];
  const placeLabel = [location.name, location.region, location.countryName || location.country]
    .filter(Boolean).join(", ");

  return (
    <>
      <img className="weather-icon" src={weatherIcon(icon)} alt={description} />
      <h1 className="temp">
        {formatTemperature(current.temp, unit)}<span>°{unit}</span>
      </h1>
      {Number.isFinite(current.feels_like) && (
        <p className="feels-like">
          {t(lang, "feelsLike")} {formatTemperature(current.feels_like, unit)} °{unit}
        </p>
      )}
      <div className="description">
        <i className={`fa-solid ${conditionFaIcon(code, current.is_day !== 0)}`} aria-hidden="true" />&nbsp;
        {description}
      </div>
      <div className="divider" />
      <div className="day">
        {formatLocalDay(current.dt, timezone)}, <span>{formatLocalTime(current.dt, timezone)}</span>
      </div>
      <div className="city">
        <i className="fa-solid fa-location-dot" aria-hidden="true" />{" "}
        {placeLabel}
        {onToggleFavorite && (
          <button type="button" className={`favorite-toggle${isFavorite ? " active" : ""}`}
            aria-pressed={Boolean(isFavorite)}
            aria-label={isFavorite ? `Remove ${placeLabel} from favorites` : `Save ${placeLabel} as a favorite`}
            title={isFavorite ? "Remove from favorites" : "Save as favorite"}
            onClick={onToggleFavorite}>
            <i className={`${isFavorite ? "fa-solid" : "fa-regular"} fa-star`} aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );
}
