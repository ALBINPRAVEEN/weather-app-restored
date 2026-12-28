import { useState } from "react";
import { DEFAULT_UNIT } from "./config/defaults.js";
import useWeatherForecast from "./hooks/useWeatherForecast.js";
import LocationSearch from "./components/LocationSearch.jsx";
import CurrentWeather from "./components/CurrentWeather.jsx";
import HourlyForecast from "./components/HourlyForecast.jsx";
import WeatherHighlights from "./components/WeatherHighlights.jsx";
import WeeklyForecast from "./components/WeeklyForecast.jsx";
import LoadingIndicator from "./components/LoadingIndicator.jsx";
import WeatherFooter from "./components/WeatherFooter.jsx";

function ForecastSection({ title, weather, loading, children }) {
  return (
    <section aria-label={title}>
      <h2 className="heading">{title}</h2>
      {weather ? children : loading ? <LoadingIndicator /> : (
        <p className="forecast-unavailable">Forecast unavailable</p>
      )}
    </section>
  );
}

export default function App() {
  const [unit, setUnit] = useState(DEFAULT_UNIT);
  const { location, result, loading, error, selectLocation, refresh } = useWeatherForecast();
  const weather = result?.weather;
  const isDark = weather?.current.is_day === 0;

  return (
    <div className={`container${isDark ? " dark" : ""}`}>
      <aside className="col-left" aria-label="Current weather">
        <LocationSearch onSelect={selectLocation} />
        {weather ? <CurrentWeather weather={weather} location={result.location} unit={unit} /> :
          loading && <LoadingIndicator showText height="40vh" />}
        {loading && weather && (
          <p role="status" className="location-status">Updating weather for {location.name}…</p>
        )}
        {error && (
          <div className="weather-error" role="alert">
            <p>{error}</p>
            {weather && <small>Showing the last successful forecast for {result.location.name}.</small>}
            <button type="button" onClick={refresh}>Try again</button>
          </div>
        )}
      </aside>
      <main className="col-right">
        <div className="top-header">
          <h2 className="heading">Today</h2>
          <div className="units" role="group" aria-label="Temperature unit">
            {["C", "F"].map(option => (
              <button
                key={option}
                type="button"
                aria-pressed={unit === option}
                className={unit === option ? "active" : ""}
                onClick={() => setUnit(option)}
              >
                °{option}
              </button>
            ))}
          </div>
        </div>
        {weather ? <HourlyForecast weather={weather} unit={unit} /> :
          loading ? <LoadingIndicator /> : <p className="forecast-unavailable">Hourly forecast unavailable</p>}
        <ForecastSection title="Today's Highlights" weather={weather} loading={loading}>
          <WeatherHighlights weather={weather} isDark={isDark} />
        </ForecastSection>
        <ForecastSection title="This Week" weather={weather} loading={loading}>
          <WeeklyForecast weather={weather} unit={unit} />
        </ForecastSection>
        <WeatherFooter />
      </main>
    </div>
  );
}
