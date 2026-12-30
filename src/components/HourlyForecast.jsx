import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation } from "swiper/modules";
import "swiper/css";
import "swiper/css/navigation";
import ForecastCard from "./ForecastCard.jsx";
import { formatLocalDay, formatLocalTime } from "../utils/formatWeather.js";

export default function HourlyForecast({ weather, unit }) {
  const { hourly, timezone } = weather;
  if (!hourly.length) return <p>Hourly forecast unavailable.</p>;

  return (
    <section aria-label="Hourly forecast">
      <Swiper
        key={timezone + hourly[0].dt}
        spaceBetween={14}
        navigation
        modules={[Navigation]}
        breakpoints={{
          0: { slidesPerView: 1.6 },
          420: { slidesPerView: 2.2 },
          640: { slidesPerView: 3 },
          1024: { slidesPerView: 3.4 },
          1280: { slidesPerView: 4 },
          1700: { slidesPerView: 5 },
        }}
      >
        {hourly.map(hour => (
          <SwiperSlide key={hour.dt}>
            <ForecastCard
              title={formatLocalDay(hour.dt, timezone)}
              time={formatLocalTime(hour.dt, timezone)}
              condition={hour.weather[0]}
              high={hour.temp}
              unit={unit}
              precipProbability={hour.precipProbability}
              precipitation={hour.precipitation}
            />
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
