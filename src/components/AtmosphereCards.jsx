import { auroraChance } from "../utils/derived.js";
import { formatTemperature, windDirectionLabel } from "../utils/formatWeather.js";

// Atmosphere / earth / space cards from Batch-3 data. Each card renders
// only when its real data exists (marine hides inland, etc.).

function Card({ title, icon, children, sub }) {
  return (
    <article className="activity-card">
      <h3><i className={`fa-solid ${icon}`} aria-hidden="true" /> {title}</h3>
      {children}
      {sub && <p className="h-sub">{sub}</p>}
    </article>
  );
}

const lines = items => (
  <ul className="planner-lines">
    {items.filter(Boolean).map(item => <li key={item}>{item}</li>)}
  </ul>
);

export default function AtmosphereCards({ weather, location, unit }) {
  const { current, daily, extras, airQuality } = weather;
  const today = daily?.[0];
  const kp = extras?.kp;
  const aurora = kp && location
    ? auroraChance(kp.forecastMaxKp ?? kp.currentKp, location.lat) : null;
  const marine = extras?.marine;
  const river = extras?.river;

  return (
    <div className="activity-grid planner-grid">
      {(Number.isFinite(current.cloud_low) || Number.isFinite(current.cloud_mid) ||
        Number.isFinite(current.cloud_high)) && (
        <Card title="Cloud layers" icon="fa-cloud"
          sub="Low / mid / high cloud cover right now.">
          <div className="cloud-layers" role="img"
            aria-label={`Low cloud ${Math.round(current.cloud_low ?? 0)}%, mid ${Math.round(current.cloud_mid ?? 0)}%, high ${Math.round(current.cloud_high ?? 0)}%`}>
            {[["High", current.cloud_high], ["Mid", current.cloud_mid], ["Low", current.cloud_low]]
              .map(([label, value]) => (
                <div key={label} className="cloud-layer-row">
                  <span>{label}</span>
                  <div className="gauge"><span style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }} /></div>
                  <strong>{Number.isFinite(value) ? `${Math.round(value)}%` : "—"}</strong>
                </div>
              ))}
          </div>
        </Card>
      )}

      {(() => { const items = [
          Number.isFinite(current.freezing_level) &&
            `Freezing level: ${Math.round(current.freezing_level)} m`,
          Number.isFinite(current.cape) &&
            `Storm energy (CAPE): ${Math.round(current.cape)} J/kg${current.cape >= 1000 ? " — thunderstorms possible" : current.cape >= 300 ? " — some instability" : " — stable"}`,
          Number.isFinite(current.lifted_index) &&
            `Lifted index: ${current.lifted_index.toFixed(1)}${current.lifted_index < 0 ? " (unstable)" : " (stable)"}`,
          Number.isFinite(current.boundary_layer) &&
            `Boundary layer: ${Math.round(current.boundary_layer)} m`,
          Number.isFinite(current.vpd) &&
            `Vapour pressure deficit: ${current.vpd.toFixed(2)} kPa`,
          Number.isFinite(current.snow_depth) &&
            `Snow depth: ~${Math.round(current.snow_depth * 100)} cm`,
          Number.isFinite(today?.daylight_duration) &&
            `Daylight today: ${Math.floor(Math.round(today.daylight_duration / 60) / 60)}h ${Math.round(today.daylight_duration / 60) % 60}m`,
          Number.isFinite(today?.precip_hours) &&
            `Precipitation hours today: ${today.precip_hours}`,
          Number.isFinite(today?.wind_direction_dominant) &&
            `Dominant wind today: from ${windDirectionLabel(today.wind_direction_dominant)}`,
          ].filter(Boolean);
        return items.length ? (
          <Card title="Atmosphere" icon="fa-wind">{lines(items)}</Card>
        ) : null;
      })()}

      {(() => { const items = [
          Number.isFinite(current.direct_radiation) &&
            `Direct radiation: ${Math.round(current.direct_radiation)} W/m²`,
          Number.isFinite(current.diffuse_radiation) &&
            `Diffuse radiation: ${Math.round(current.diffuse_radiation)} W/m²`,
          Number.isFinite(today?.uv_clear_sky_max) &&
            `Clear-sky UV max today: ${today.uv_clear_sky_max.toFixed(1)}`,
          Number.isFinite(current.soil_temp) &&
            `Soil temp 0 cm: ${formatTemperature(current.soil_temp, unit)}°${unit}`,
          Number.isFinite(current.soil_temp_6) &&
            `Soil temp 6 cm: ${formatTemperature(current.soil_temp_6, unit)}°${unit}`,
          Number.isFinite(current.soil_temp_18) &&
            `Soil temp 18 cm: ${formatTemperature(current.soil_temp_18, unit)}°${unit}`,
          Number.isFinite(current.soil_moisture_3_9) &&
            `Soil moisture 3–9 cm: ${Math.round(current.soil_moisture_3_9 * 100)}%`,
          ].filter(Boolean);
        return items.length ? (
          <Card title="Radiation & soil profile" icon="fa-sun">{lines(items)}</Card>
        ) : null;
      })()}

      {airQuality && (Number.isFinite(airQuality.european_aqi) ||
        Number.isFinite(airQuality.ozone)) && (
        <Card title="Air pollutants" icon="fa-smog"
          sub={airQuality.pollenPeak
            ? `Pollen peak next 24h: ${airQuality.pollenPeak.species} ${airQuality.pollenPeak.value} grains/m³`
            : undefined}>
          {lines([
            Number.isFinite(airQuality.european_aqi) &&
              `European AQI: ${Math.round(airQuality.european_aqi)}`,
            Number.isFinite(airQuality.ozone) &&
              `Ozone (O₃): ${Math.round(airQuality.ozone)} µg/m³`,
            Number.isFinite(airQuality.nitrogen_dioxide) &&
              `NO₂: ${airQuality.nitrogen_dioxide.toFixed(1)} µg/m³`,
            Number.isFinite(airQuality.sulphur_dioxide) &&
              `SO₂: ${airQuality.sulphur_dioxide.toFixed(1)} µg/m³`,
            Number.isFinite(airQuality.carbon_monoxide) &&
              `CO: ${Math.round(airQuality.carbon_monoxide)} µg/m³`,
            Number.isFinite(airQuality.dust) &&
              `Dust: ${airQuality.dust.toFixed(1)} µg/m³`,
            Number.isFinite(airQuality.aerosol_optical_depth) &&
              `Aerosol optical depth: ${airQuality.aerosol_optical_depth.toFixed(2)}`,
            Number.isFinite(airQuality.ammonia) &&
              `Ammonia: ${airQuality.ammonia.toFixed(1)} µg/m³`,
          ])}
        </Card>
      )}

      {marine && (
        <Card title="Marine" icon="fa-water"
          sub="Open-Meteo marine model for the nearest sea grid point.">
          {lines([
            Number.isFinite(marine.waveHeight) &&
              `Waves: ${marine.waveHeight.toFixed(1)} m${Number.isFinite(marine.wavePeriod) ? ` every ${marine.wavePeriod.toFixed(0)}s` : ""}${Number.isFinite(marine.waveDirection) ? ` from ${windDirectionLabel(marine.waveDirection)}` : ""}`,
            Number.isFinite(marine.swellHeight) &&
              `Swell: ${marine.swellHeight.toFixed(1)} m${Number.isFinite(marine.swellPeriod) ? ` every ${marine.swellPeriod.toFixed(0)}s` : ""}`,
            Number.isFinite(marine.seaSurfaceTemp) &&
              `Sea surface: ${formatTemperature(marine.seaSurfaceTemp, unit)}°${unit}`,
            Number.isFinite(marine.currentVelocity) &&
              `Ocean current: ${marine.currentVelocity.toFixed(1)} km/h${Number.isFinite(marine.currentDirection) ? ` toward ${windDirectionLabel(marine.currentDirection)}` : ""}`,
            Number.isFinite(marine.seaLevel) &&
              `Sea level vs mean: ${marine.seaLevel > 0 ? "+" : ""}${marine.seaLevel.toFixed(2)} m`,
          ])}
        </Card>
      )}

      {river?.length > 0 && (
        <Card title="River discharge" icon="fa-droplet"
          sub="Modelled flow for the nearest river grid point (GloFAS via Open-Meteo) — not a flood warning.">
          {lines(river.slice(0, 4).map(day =>
            `${day.date}: ${day.discharge.toFixed(1)} m³/s`))}
        </Card>
      )}

      {kp && (
        <Card title="Aurora / space weather" icon="fa-meteor"
          sub={aurora ? `${aurora.label} (approx., needs dark clear skies)` : undefined}>
          {lines([
            Number.isFinite(kp.currentKp) && `Planetary Kp now: ${kp.currentKp.toFixed(1)}`,
            Number.isFinite(kp.forecastMaxKp) &&
              `Kp forecast max (next ~24h): ${kp.forecastMaxKp.toFixed(1)}`,
            "Source: NOAA Space Weather Prediction Center",
          ])}
        </Card>
      )}

      {location && (
        <Card title="Place details" icon="fa-location-dot">
          {lines([
            `Coordinates: ${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`,
            Number.isFinite(extras?.elevation) &&
              `Elevation: ${Math.round(extras.elevation)} m`,
            `Timezone: ${weather.timezone}`,
          ])}
          <button type="button" className="pill-button"
            onClick={() => navigator.clipboard?.writeText(
              `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`)}>
            Copy coordinates
          </button>
        </Card>
      )}
    </div>
  );
}
