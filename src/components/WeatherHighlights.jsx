import {
  aqiCategory, clampPercent, daylightProgress, formatLocalTime, formatNumber,
  formatTemperature, formatVisibility, formatWind, polarPhase, uvCategory,
  weatherIcon, windDirectionLabel,
} from "../utils/formatWeather.js";
import { goldenHours, moonPhase } from "../utils/astro.js";
import { humidex, windChill } from "../utils/comfort.js";
import { convertPrecip, convertPressure, convertVisibility } from "../utils/exporters.js";

function Gauge({ percent, label }) {
  const value = clampPercent(percent);
  return (
    <div className="gauge" role="img" aria-label={label}>
      <span style={{ width: value === null ? "0%" : `${value}%` }} />
    </div>
  );
}

function Card({ title, icon, children, sub }) {
  return (
    <article className="h-card">
      <h3 className="h-title">{title}</h3>
      {icon && <img src={weatherIcon(icon)} width={72} alt="" />}
      {children}
      {sub && <p className="h-sub">{sub}</p>}
    </article>
  );
}

function Value({ value, unit }) {
  return (
    <div className="hl-value">
      <strong>{value}</strong>
      {unit && <span>{unit}</span>}
    </div>
  );
}

function SunArc({ current, timezone, daylightDuration }) {
  const progress = daylightProgress(current.dt, current.sunrise, current.sunset);
  // Semicircle arc: angle from 180° (sunrise) to 0° (sunset).
  const angle = progress === null ? null : Math.PI * (1 - progress);
  const cx = 90, cy = 78, r = 68;
  const sunX = angle === null ? null : cx + r * Math.cos(angle);
  const sunY = angle === null ? null : cy - r * Math.sin(angle);
  const polar = polarPhase(current.sunrise, current.sunset, current.is_day, daylightDuration);
  const daylight = polar === "polar-day" ? "24h of daylight — polar day"
    : polar === "polar-night" ? "0h of daylight — polar night"
    : Number.isFinite(current.sunrise) && Number.isFinite(current.sunset)
      ? `${Math.floor(Math.round((current.sunset - current.sunrise) / 60) / 60)}h ${Math.round((current.sunset - current.sunrise) / 60) % 60}m of daylight`
      : null;
  const phase = polar ? (polar === "polar-day" ? "Sun stays up today" : "Sun stays below the horizon today")
    : progress === null ? null
    : current.dt < current.sunrise ? "Before sunrise"
    : current.dt > current.sunset ? "After sunset"
    : `${Math.round(progress * 100)}% through the day`;

  return (
    <article className="h-card sun-arc-card" aria-label="Sunrise and sunset">
      <h3 className="h-title">Sunrise &amp; Sunset</h3>
      <svg viewBox="0 0 180 92" className="sun-arc" role="img"
        aria-label={polar ? phase
          : `Sunrise ${formatLocalTime(current.sunrise, timezone)}, sunset ${formatLocalTime(current.sunset, timezone)}${phase ? `, ${phase.toLowerCase()}` : ""}`}>
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} className="sun-arc-track" fill="none" />
        {progress !== null && current.dt >= current.sunrise && (
          <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
            className="sun-arc-progress" fill="none" />
        )}
        {sunX !== null && current.dt >= current.sunrise && current.dt <= current.sunset && (
          <circle cx={sunX} cy={sunY} r="7" className="sun-dot" />
        )}
        <line x1="8" y1={cy} x2="172" y2={cy} className="sun-horizon" />
      </svg>
      {polar ? (
        <div className="sun-times"><span>{polar === "polar-day" ? "No sunset today" : "No sunrise today"}</span></div>
      ) : (
        <div className="sun-times">
          <span><img src={weatherIcon("sunrise")} width={26} alt="" />{formatLocalTime(current.sunrise, timezone)}</span>
          <span>{formatLocalTime(current.sunset, timezone)}<img src={weatherIcon("sunset")} width={26} alt="" /></span>
        </div>
      )}
      {(phase || daylight) && <p className="h-sub">{[phase, daylight].filter(Boolean).join(" · ")}</p>}
    </article>
  );
}

function AirQuality({ airQuality }) {
  if (!airQuality) {
    return (
      <Card title="Air Quality" sub="Air-quality data unavailable for this place right now.">
        <Value value="—" />
      </Card>
    );
  }
  const { us_aqi, pm2_5, pm10 } = airQuality;
  return (
    <Card title="Air Quality (US AQI)"
      sub={[
        Number.isFinite(pm2_5) ? `PM2.5 ${pm2_5.toFixed(1)} µg/m³` : null,
        Number.isFinite(pm10) ? `PM10 ${pm10.toFixed(1)} µg/m³` : null,
        airQuality.pollen
          ? "Pollen: " + Object.entries(airQuality.pollen)
              .map(([name, value]) => `${name} ${Math.round(value)}`).join(", ") + " grains/m³"
          : null,
      ].filter(Boolean).join(" · ") || undefined}>
      <Value value={formatNumber(us_aqi)} />
      {aqiCategory(us_aqi) && <p className="h-category">{aqiCategory(us_aqi)}</p>}
      <Gauge percent={Number.isFinite(us_aqi) ? (us_aqi / 300) * 100 : null}
        label={`US AQI ${formatNumber(us_aqi)}, ${aqiCategory(us_aqi) || "category unavailable"}`} />
    </Card>
  );
}

export default function WeatherHighlights({ weather, isDark, unit, windUnit, metricUnits = {} }) {
  const { current, timezone, airQuality } = weather;
  const direction = windDirectionLabel(current.wind_direction);
  const moon = moonPhase(current.dt);
  const hum = humidex(current.temp, current.dew_point);
  const chill = windChill(current.temp, current.wind_speed);
  const golden = goldenHours(current.sunrise, current.sunset);
  const uv = current.uvi;

  return (
    <div className="highlight-container">
      <Card title="Humidity" icon="humidity"
        sub={Number.isFinite(current.dew_point)
          ? `Dew point ${formatTemperature(current.dew_point, unit)}°${unit}` : undefined}>
        <Value value={formatNumber(current.humidity)} unit="%" />
        <Gauge percent={current.humidity} label={`Humidity ${formatNumber(current.humidity)} percent`} />
      </Card>

      <article className="h-card">
        <h3 className="h-title">Wind</h3>
        <div className="wind-compass" role="img"
          aria-label={`Wind ${formatWind(current.wind_speed, windUnit)} ${windUnit}${direction ? ` from the ${direction}` : ""}${Number.isFinite(current.wind_gusts) ? `, gusting ${formatWind(current.wind_gusts, windUnit)} ${windUnit}` : ""}`}>
          <span className="compass-n">N</span>
          <span className="compass-arrow"
            style={{ transform: `rotate(${Number.isFinite(current.wind_direction) ? current.wind_direction + 180 : 0}deg)` }}>
            <i className="fa-solid fa-arrow-up" aria-hidden="true" />
          </span>
          <img src={weatherIcon(isDark ? "wind-night" : "wind-day")} width={44} alt="" />
        </div>
        <Value value={formatWind(current.wind_speed, windUnit)} unit={windUnit} />
        <p className="h-sub">
          {[direction ? `From ${direction}` : null,
            Number.isFinite(current.wind_gusts)
              ? `Gusts ${formatWind(current.wind_gusts, windUnit)} ${windUnit}` : null,
          ].filter(Boolean).join(" · ") || "Direction unavailable"}
        </p>
      </article>

      <SunArc current={current} timezone={timezone} daylightDuration={weather.daily?.[0]?.daylight_duration} />

      <Card title="UV Index" icon="uv">
        <Value value={formatNumber(uv, 1)} />
        {uvCategory(uv) && <p className="h-category">{uvCategory(uv)}</p>}
        <div className="uv-scale" role="img" aria-label={`UV index ${formatNumber(uv, 1)}, ${uvCategory(uv) || "category unavailable"}`}>
          <span className="uv-marker" style={{ left: `${clampPercent(Number.isFinite(uv) ? (uv / 11) * 100 : 0)}%` }} />
        </div>
      </Card>

      {hum && (
        <Card title="Humidex" sub={hum.category}>
          <Value value={unit === "F" ? Math.round(hum.value * 9 / 5 + 32) : hum.value} />
          <p className="h-sub">Feels-like heat with humidity (Environment Canada)</p>
        </Card>
      )}
      {chill && (
        <Card title="Wind chill" sub={chill.category}>
          <Value value={formatTemperature(chill.value, unit)} unit={`°${unit}`} />
          <p className="h-sub">Exposed-skin cooling from wind (Environment Canada)</p>
        </Card>
      )}

      <Card title="Clouds" icon="clouds">
        <Value value={formatNumber(current.clouds)} unit="%" />
        <Gauge percent={current.clouds} label={`Cloud cover ${formatNumber(current.clouds)} percent`} />
      </Card>

      <Card title="Pressure" icon="pressure"
        sub={Number.isFinite(current.pressure_trend)
          ? `${current.pressure_trend > 0.5 ? "↗ Rising" : current.pressure_trend < -0.5 ? "↘ Falling" : "→ Steady"} (${current.pressure_trend > 0 ? "+" : ""}${current.pressure_trend.toFixed(1)} hPa / 3h)`
          : undefined}>
        <Value value={convertPressure(current.pressure, metricUnits.pressure) ?? "—"} unit={metricUnits.pressure || "hPa"} />
      </Card>

      <Card title="Visibility"
        sub={Number.isFinite(current.visibility)
          ? (current.visibility >= 10000 ? "Clear views" : current.visibility >= 4000 ? "Moderate haze" : "Poor visibility")
          : "Visibility data unavailable"}>
        <Value value={metricUnits.visibility === "mi"
          ? `${convertVisibility(current.visibility, "mi") ?? "—"} mi`
          : formatVisibility(current.visibility)} />
        <Gauge percent={Number.isFinite(current.visibility) ? (current.visibility / 24000) * 100 : null}
          label={`Visibility ${formatVisibility(current.visibility)}`} />
      </Card>

      <AirQuality airQuality={airQuality} />

      <Card title="Precipitation now"
        sub={Number.isFinite(current.precipitation)
          ? (current.precipitation > 0 ? "Falling in the last hour" : "None in the last hour")
          : "Precipitation data unavailable"}>
        <Value value={convertPrecip(current.precipitation, metricUnits.precip) ?? "—"} unit={metricUnits.precip || "mm"} />
      </Card>

      {moon && (
        <article className="h-card">
          <h3 className="h-title">Moon</h3>
          <div className="moon-visual" role="img"
            aria-label={`${moon.name}, about ${moon.illumination}% illuminated (approximate)`}>
            <span className="moon-disc" />
            <span className={`moon-shadow${moon.waxing ? " waxing" : ""}`}
              style={{ transform: `translateX(${moon.waxing ? (1 - moon.illumination / 100) * -62 : (1 - moon.illumination / 100) * 62}%)` }} />
          </div>
          <p className="h-category">{moon.name}</p>
          <p className="h-sub">~{moon.illumination}% illuminated · {moon.ageDays} days old (approx.)</p>
        </article>
      )}

      {golden && (
        <Card title="Golden hour"
          sub="Approximate — the hour after sunrise and before sunset.">
          <div className="golden-times">
            <span>{formatLocalTime(golden.morning.start, timezone)}–{formatLocalTime(golden.morning.end, timezone)}</span>
            <span>{formatLocalTime(golden.evening.start, timezone)}–{formatLocalTime(golden.evening.end, timezone)}</span>
          </div>
        </Card>
      )}
    </div>
  );
}
