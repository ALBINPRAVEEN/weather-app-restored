import { bestWindow, photographyLight, splitTodayTomorrow, stargazing } from "../utils/planner.js";
import { frostHeadsUp, precipitationTotals, temperatureDelta } from "../utils/comfort.js";
import { formatLocalTime, formatTemperature } from "../utils/formatWeather.js";
import { t } from "../utils/i18n.js";

// Batch-2 planning cards: best outdoor window, stargazing + photography
// light, solar & garden, rain/snow totals + frost. Every number comes
// from the forecast already loaded; missing data hides its card.

function WindowCard({ label, window, timezone }) {
  if (!window) return null;
  return (
    <article className="activity-card">
      <h3><i className="fa-solid fa-person-walking" aria-hidden="true" /> {label}</h3>
      <div className="activity-score">
        <strong>{formatLocalTime(window.start, timezone)}</strong>
        <span> – {formatLocalTime(window.end, timezone)} · {window.score}/10</span>
      </div>
      <div className="gauge" role="img" aria-label={`Score ${window.score} out of 10`}>
        <span style={{ width: `${window.score * 10}%` }} />
      </div>
      <p className="h-sub">{window.reasons.join(" · ")}</p>
    </article>
  );
}

export function HistoryChips({ weather, unit, lang }) {
  const history = weather?.history;
  if (!history) return null;
  const chips = [];
  const yesterday = temperatureDelta(weather.current.temp, history.yesterdayTemp, unit);
  const lastYear = temperatureDelta(weather.current.temp, history.lastYearTemp, unit);
  const describe = delta => delta === null ? null
    : delta === 0 ? `same as`
    : `${Math.abs(delta)}°${unit} ${delta > 0 ? "warmer" : "colder"} than`;
  if (yesterday !== null) {
    chips.push(`${describe(yesterday)} ${t(lang, "yesterday")} (${formatTemperature(history.yesterdayTemp, unit)}°${unit})`);
  }
  if (lastYear !== null) {
    chips.push(`${describe(lastYear)} ${t(lang, "lastYear")} (${formatTemperature(history.lastYearTemp, unit)}°${unit})`);
  }
  if (!chips.length) return null;
  return (
    <div className="history-chips" aria-label={t(lang, "compareHistory")}>
      {chips.map(chip => <span key={chip} className="history-chip">{chip}</span>)}
    </div>
  );
}

export default function PlannerCards({ weather, unit, lang }) {
  const { hourly, daily, timezone, current } = weather;
  const { today, tomorrow } = splitTodayTomorrow(hourly, timezone);
  const todayWindow = bestWindow(today);
  const tomorrowWindow = bestWindow(tomorrow);
  const stars = stargazing(weather);
  const light = photographyLight(current.sunrise, current.sunset);
  const totals = precipitationTotals(hourly);
  const frost = frostHeadsUp(hourly);
  const todayDaily = daily?.[0];
  const sunshineHours = Number.isFinite(todayDaily?.sunshine_duration)
    ? Math.round(todayDaily.sunshine_duration / 360) / 10 : null;
  const hasSolar = sunshineHours !== null || Number.isFinite(todayDaily?.shortwave_sum) ||
    Number.isFinite(current.soil_temp) || Number.isFinite(current.soil_moisture);
  const hasTotals = [totals.rain24, totals.snow24, totals.precip24].some(Number.isFinite);

  return (
    <div className="activity-grid planner-grid">
      <WindowCard label={`${t(lang, "bestWindow")} — ${t(lang, "today")}`}
        window={todayWindow} timezone={timezone} />
      <WindowCard label={`${t(lang, "bestWindow")} — ${t(lang, "tomorrow")}`}
        window={tomorrowWindow} timezone={timezone} />

      {stars && (
        <article className="activity-card">
          <h3><i className="fa-solid fa-star" aria-hidden="true" /> {t(lang, "stargazing")}</h3>
          <div className="activity-score">
            <strong>{stars.score}</strong><span>/10 · {stars.label}</span>
          </div>
          <div className="gauge" role="img" aria-label={`Stargazing score ${stars.score} out of 10, ${stars.label}`}>
            <span style={{ width: `${stars.score * 10}%` }} />
          </div>
          <p className="h-sub">
            Clearest around {formatLocalTime(stars.bestHour, timezone)} ({stars.bestCloud}% cloud)
            {stars.moonName ? ` · ${stars.moonName.toLowerCase()}, ~${stars.moonIllumination}% lit` : ""}
          </p>
        </article>
      )}

      {light && (
        <article className="activity-card">
          <h3><i className="fa-solid fa-camera" aria-hidden="true" /> {t(lang, "photography")}</h3>
          <ul className="planner-lines">
            <li>Blue hour {formatLocalTime(light.blueMorning.start, timezone)}–{formatLocalTime(light.blueMorning.end, timezone)}</li>
            <li>Golden hour {formatLocalTime(light.goldenMorning.start, timezone)}–{formatLocalTime(light.goldenMorning.end, timezone)}</li>
            <li>Golden hour {formatLocalTime(light.goldenEvening.start, timezone)}–{formatLocalTime(light.goldenEvening.end, timezone)}</li>
            <li>Blue hour {formatLocalTime(light.blueEvening.start, timezone)}–{formatLocalTime(light.blueEvening.end, timezone)}</li>
          </ul>
          <p className="h-sub">Approximate windows around sunrise/sunset.</p>
        </article>
      )}

      {hasSolar && (
        <article className="activity-card">
          <h3><i className="fa-solid fa-solar-panel" aria-hidden="true" /> {t(lang, "solarGarden")}</h3>
          <ul className="planner-lines">
            {sunshineHours !== null && <li>Sunshine today: ~{sunshineHours} h</li>}
            {Number.isFinite(todayDaily?.shortwave_sum) &&
              <li>Solar energy today: {todayDaily.shortwave_sum.toFixed(1)} MJ/m²</li>}
            {Number.isFinite(current.soil_temp) &&
              <li>Soil temperature: {formatTemperature(current.soil_temp, unit)}°{unit}</li>}
            {Number.isFinite(current.soil_moisture) &&
              <li>Soil moisture: {Math.round(current.soil_moisture * 100)}%</li>}
            {Number.isFinite(todayDaily?.evapotranspiration) &&
              <li>Evapotranspiration: {todayDaily.evapotranspiration.toFixed(1)} mm today</li>}
          </ul>
        </article>
      )}

      {hasTotals && (
        <article className="activity-card">
          <h3><i className="fa-solid fa-cloud-rain" aria-hidden="true" /> {t(lang, "totals")}</h3>
          <ul className="planner-lines">
            {Number.isFinite(totals.rain24) && <li>Rain: {totals.rain24} mm / 24h · {totals.rain48 ?? "—"} mm / 48h</li>}
            {Number.isFinite(totals.snow24) && totals.snow48 > 0 &&
              <li>Snow: {totals.snow24} cm / 24h · {totals.snow48} cm / 48h</li>}
            {Number.isFinite(totals.precip24) &&
              <li>All precipitation: {totals.precip24} mm / 24h · {totals.precip48 ?? "—"} mm / 48h</li>}
          </ul>
          {frost && (
            <p className="h-sub frost-note">
              ❄ Frost heads-up: at/below 0°{unit === "F" ? "C (32°F)" : "C"} from{" "}
              {formatLocalTime(frost.firstAt, timezone)}, coldest{" "}
              {formatTemperature(frost.coldestTemp, unit)}°{unit} — cover tender plants,
              expect icy patches. (Forecast insight, not an official warning.)
            </p>
          )}
        </article>
      )}
    </div>
  );
}
