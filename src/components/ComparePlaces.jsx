import { useEffect, useState } from "react";
import getWeather from "../services/weatherApi.js";
import { formatTemperature, weatherIcon } from "../utils/formatWeather.js";
import { placeKey } from "../utils/storage.js";
import { WORLD_CLOCK_PRESETS, samePlace } from "../utils/worldClock.js";

// Live mini-cards comparing places (capped at 6). With fewer than 2
// favorites it compares the current place against preset world
// cities instead of vanishing. Each fetch is non-fatal.
export default function ComparePlaces({ favorites, currentPlace, unit, onSelect }) {
  const usingPresets = favorites.length < 2;
  const places = usingPresets
    ? [currentPlace, ...WORLD_CLOCK_PRESETS.filter(p => !samePlace(p, currentPlace))]
        .filter(Boolean).slice(0, 6)
    : favorites.slice(0, 6);
  const [data, setData] = useState({});
  const placesKey = places.map(placeKey).join("|");

  useEffect(() => {
    if (!places.length) return;
    const controller = new AbortController();
    let cancelled = false;
    places.forEach(place => {
      getWeather(place.lon, place.lat, controller.signal, { extras: false })
        .then(weather => { if (!cancelled) setData(prev => ({ ...prev, [placeKey(place)]: weather })); })
        .catch(() => { if (!cancelled) setData(prev => ({ ...prev, [placeKey(place)]: null })); });
    });
    return () => { cancelled = true; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey]);

  if (places.length < 2) return null;
  const currentKey = placeKey(currentPlace);

  return (
    <section aria-label="Compare places">
      <h2 className="heading">{usingPresets ? "Compare places" : "Your places"}</h2>
      <div className="compare-strip">
        {places.map(place => {
          const weather = data[placeKey(place)];
          const isCurrent = placeKey(place) === currentKey;
          return (
            <button key={placeKey(place)} type="button"
              className={`compare-card${isCurrent ? " current" : ""}`}
              aria-current={isCurrent ? "true" : undefined}
              onClick={() => onSelect(place)}>
              <span className="compare-name">
                {favorites.some(f => placeKey(f) === placeKey(place)) &&
                <i className="fa-solid fa-star" aria-hidden="true" />} {place.name}
              </span>
              {weather === undefined && <span className="compare-loading">Loading…</span>}
              {weather === null && <span className="compare-loading">Unavailable</span>}
              {weather && (
                <>
                  <span className="compare-temp">
                    <img src={weatherIcon(weather.current.weather[0].icon)} width={40} alt={weather.current.weather[0].description} />
                    {formatTemperature(weather.current.temp, unit)}°{unit}
                  </span>
                  <span className="compare-desc capitalize">{weather.current.weather[0].description}</span>
                  <span className="compare-range">
                    H {formatTemperature(weather.daily[0]?.temp?.max, unit)}° · L {formatTemperature(weather.daily[0]?.temp?.min, unit)}°
                    {Number.isFinite(weather.daily[0]?.precip_probability_max)
                      ? ` · ${Math.round(weather.daily[0].precip_probability_max)}% precip` : ""}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
