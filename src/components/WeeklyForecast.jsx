import ForecastCard from "./ForecastCard.jsx";
import { formatLocalDay } from "../utils/formatWeather.js";

export default function WeeklyForecast({ weather, unit }) {
  return (
    <div className="forecast-container">
      {weather.daily.map(day => (
        <ForecastCard
          key={day.dt}
          title={formatLocalDay(day.dt, weather.timezone)}
          condition={day.weather[0]}
          high={day.temp.max}
          low={day.temp.min}
          unit={unit}
        />
      ))}
    </div>
  );
}
