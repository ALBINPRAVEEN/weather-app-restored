import { useMemo } from "react";
import {
  degreeDays, exposureGuidance, extraScores, rainCatchmentLitres,
  roadRisks, solarYieldKwh, sunPosition, uvBurnMinutes,
} from "../utils/derived.js";
import { moonPhase } from "../utils/astro.js";
import { precipitationTotals } from "../utils/comfort.js";
import { formatLocalTime, polarPhase } from "../utils/formatWeather.js";

// Calculators + extra scores. Inputs (panel size, roof area, skin type)
// persist in settings; formulas are shown so nothing is a black box.

function MoonCalendar({ timezone }) {
  const days = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const count = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => {
      const date = new Date(Date.UTC(year, month, i + 1, 12));
      const phase = moonPhase(date.getTime() / 1000);
      return { day: i + 1, ...phase, today: i + 1 === now.getDate() };
    });
  }, [timezone]);
  const glyph = d => d.illumination < 6 ? "🌑" : d.illumination > 94 ? "🌕"
    : d.waxing ? (d.illumination < 50 ? "🌒" : "🌔") : (d.illumination < 50 ? "🌘" : "🌖");
  return (
    <article className="activity-card moon-calendar-card">
      <h3><i className="fa-solid fa-moon" aria-hidden="true" /> Moon calendar (approx.)</h3>
      <div className="moon-calendar" role="img"
        aria-label={`Moon phases this month. Today: ${days.find(d => d.today)?.name}, about ${days.find(d => d.today)?.illumination}% illuminated.`}>
        {days.map(d => (
          <span key={d.day} className={d.today ? "today" : ""}
            title={`${d.day}: ${d.name}, ~${d.illumination}%`}>
            <i aria-hidden="true">{glyph(d)}</i><small>{d.day}</small>
          </span>
        ))}
      </div>
    </article>
  );
}

export default function Calculators({ weather, location, unit, calc, onCalcChange }) {
  const { current, daily, hourly, timezone } = weather;
  const today = daily?.[0];
  const dd = degreeDays(today?.temp?.max, today?.temp?.min);
  const totals = precipitationTotals(hourly);
  const solar = solarYieldKwh(today?.shortwave_sum, calc.panelKw);
  const catchment24 = rainCatchmentLitres(totals.precip24, calc.roofM2);
  const catchment48 = rainCatchmentLitres(totals.precip48, calc.roofM2);
  const burn = uvBurnMinutes(Math.max(current.uvi ?? 0, today?.uv_max ?? 0), calc.skinType);
  const risks = roadRisks(current, hourly);
  const scores = extraScores(weather);
  const sun = location ? sunPosition(current.dt, location.lat, location.lon) : null;
  const guidance = exposureGuidance(current);
  const set = patch => onCalcChange({ ...calc, ...patch });

  return (
    <>
      <div className="activity-grid planner-grid">
        {scores.map(({ name, icon, score, label, factors }) => (
          <article key={name} className="activity-card">
            <h3><i className={`fa-solid ${icon}`} aria-hidden="true" /> {name}</h3>
            <div className="activity-score"><strong>{score}</strong><span>/10 · {label}</span></div>
            <div className="gauge" role="img" aria-label={`${name} score ${score} out of 10, ${label}`}>
              <span style={{ width: `${score * 10}%` }} />
            </div>
            <p className="h-sub">{factors.join(" · ")}</p>
          </article>
        ))}

        <article className="activity-card">
          <h3><i className="fa-solid fa-calculator" aria-hidden="true" /> Calculators</h3>
          <div className="calc-inputs">
            <label>Solar panels (kW)
              <input type="number" min="0.1" step="0.1" key={`kw-${calc.panelKw}`} defaultValue={calc.panelKw}
                onBlur={e => set({ panelKw: Number(e.target.value) > 0 ? Number(e.target.value) : calc.panelKw })} />
            </label>
            <label>Roof area (m²)
              <input type="number" min="1" step="1" key={`roof-${calc.roofM2}`} defaultValue={calc.roofM2}
                onBlur={e => set({ roofM2: Number(e.target.value) > 0 ? Number(e.target.value) : calc.roofM2 })} />
            </label>
            <label>Skin type (1–6)
              <input type="number" min="1" max="6" step="1" key={`skin-${calc.skinType}`} defaultValue={calc.skinType}
                onBlur={e => set({ skinType: Math.min(6, Math.max(1, Number(e.target.value) || calc.skinType)) })} />
            </label>
          </div>
          <ul className="planner-lines">
            {solar !== null &&
              <li>☀ Solar yield today: ~{solar} kWh ({calc.panelKw} kW, rough estimate)</li>}
            {catchment24 !== null &&
              <li>🌧 Rain catchment: ~{catchment24} L / 24h · ~{catchment48 ?? "—"} L / 48h ({calc.roofM2} m² roof, 85% capture)</li>}
            {burn !== null &&
              <li>🧴 Sunburn time at peak UV: ~{burn} min unprotected (skin type {calc.skinType}, rough guide — not medical advice)</li>}
            {dd && <li>🌡 Degree days today: {dd.heating} heating · {dd.cooling} cooling (base 18°C, mean {dd.mean}°C)</li>}
          </ul>
        </article>

        {risks && (
          <article className="activity-card">
            <h3><i className="fa-solid fa-road" aria-hidden="true" /> Road risks</h3>
            <ul className="planner-lines">
              <li>🧊 Black-ice risk: <strong>{risks.blackIce}</strong>
                {Number.isFinite(risks.minTempNext6) &&
                  ` (coldest next 6h ${Math.round(risks.minTempNext6)}°C)`}</li>
              <li>🌫 Fog risk: <strong>{risks.fog}</strong></li>
            </ul>
            <p className="h-sub">Derived from forecast temp/dew point/visibility — not an official road report.</p>
            <ul className="planner-lines">
              {guidance.map(line => <li key={line}>{line}</li>)}
            </ul>
          </article>
        )}

        {sun && (
          <article className="activity-card">
            <h3><i className="fa-solid fa-compass" aria-hidden="true" /> Sun position</h3>
            <ul className="planner-lines">
              <li>Elevation: {sun.elevation}° {sun.elevation <= 0 ? "(below horizon)" : ""}</li>
              <li>Azimuth: {sun.azimuth}° from north</li>
              {sun.shadowPerMeter !== null &&
                <li>Shadow length: {sun.shadowPerMeter} m per metre of height</li>}
              <li>{(() => {
                const polar = polarPhase(current.sunrise, current.sunset, current.is_day);
                return polar === "polar-day" ? "Polar day — no sunset today"
                  : polar === "polar-night" ? "Polar night — no sunrise today"
                  : `Sunrise ${formatLocalTime(current.sunrise, timezone)} · sunset ${formatLocalTime(current.sunset, timezone)}`;
              })()}</li>
            </ul>
          </article>
        )}

        <MoonCalendar timezone={timezone} />
      </div>
    </>
  );
}
