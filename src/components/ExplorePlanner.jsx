import { useEffect, useRef, useState } from "react";
import { getArchiveDay, getArchiveMonth } from "../services/extrasApi.js";
import getWeather, { searchPlaces, weatherCondition } from "../services/weatherApi.js";
import {
  bestDepartureShift, commuteBreakdown, hazardFlags, haversineKm,
  nearestHourIndex, packingHint, rankedWindows, tzDifferenceLabel,
} from "../utils/planner.js";
import { loadJSON, saveJSON, placeKey } from "../utils/storage.js";
import {
  formatLocalDate, formatLocalTime, formatTemperature, formatWind,
  uvCategory, weatherIcon, windDirectionLabel,
} from "../utils/formatWeather.js";
import { t } from "../utils/i18n.js";

// Explore & plan: historical day explorer, climate month summary,
// trip planner (From → To, departure picker, arrival details) and
// commute departure planner. All real archive/forecast data.

const pad = n => String(n).padStart(2, "0");
function localInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function defaultHistoryDate() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return d.toISOString().slice(0, 10);
}
function defaultClimateMonth() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
const placeLabel = place => place
  ? `${place.name}${place.region ? `, ${place.region}` : ""}${place.country ? ` ${place.country}` : ""}`
  : "";

function PlaceSearch({ label, placeholder, value, onSelect, lang }) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) { setPlaces([]); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(query, controller.signal)
        .then(results => { setPlaces(results); setActive(results.length ? 0 : -1); setOpen(true); })
        .catch(() => {});
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const choose = place => {
    onSelect(place);
    setQuery(""); setPlaces([]); setOpen(false); setActive(-1);
  };

  return (
    <div className="place-search">
      <label>{label}
        <input type="search" value={query} placeholder={placeholder}
          aria-label={`${label}: ${placeholder}`}
          aria-expanded={open && places.length > 0}
          onChange={e => setQuery(e.target.value)}
          onFocus={() => places.length && setOpen(true)}
          onKeyDown={e => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(a => Math.min(places.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
            else if (e.key === "Enter" && open && places[active]) { e.preventDefault(); choose(places[active]); }
            else if (e.key === "Escape") { setOpen(false); }
          }} />
      </label>
      {value && <p className="place-chosen"><i className="fa-solid fa-location-dot" aria-hidden="true" /> {placeLabel(value)}</p>}
      {open && places.length > 0 && (
        <div className="trip-places" role="listbox" aria-label={t(lang, "searchPlace")}>
          {places.map((place, i) => (
            <button key={place.id ?? `${place.lat},${place.lon}`} type="button" role="option"
              aria-selected={i === active}
              className={`chip${i === active ? " chip-active" : ""}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(place)}>
              {placeLabel(place)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function HourDetails({ title, place, hour, timezone, unit, windUnit, lang }) {
  if (!hour) return null;
  const condition = hour.weather?.[0];
  const rows = [
    [t(lang, "feelsLike"), Number.isFinite(hour.feels_like)
      ? `${formatTemperature(hour.feels_like, unit)}°${unit}` : null],
    ["Precipitation", [
      Number.isFinite(hour.precipProbability) ? `${Math.round(hour.precipProbability)}% chance` : null,
      Number.isFinite(hour.precipitation) ? `${hour.precipitation.toFixed(1)} mm` : null,
      Number.isFinite(hour.snowfall) && hour.snowfall > 0 ? `${hour.snowfall.toFixed(1)} cm snow` : null,
    ].filter(Boolean).join(" · ") || null],
    ["Wind", Number.isFinite(hour.wind_speed)
      ? `${formatWind(hour.wind_speed, windUnit)} ${windUnit}` +
        (windDirectionLabel(hour.wind_direction) ? ` ${windDirectionLabel(hour.wind_direction)}` : "") +
        (Number.isFinite(hour.wind_gusts) ? `, gusts ${formatWind(hour.wind_gusts, windUnit)} ${windUnit}` : "")
      : null],
    ["Humidity", Number.isFinite(hour.humidity) ? `${Math.round(hour.humidity)}%` : null],
    ["UV", Number.isFinite(hour.uvi) ? `${hour.uvi.toFixed(1)} (${uvCategory(hour.uvi)})` : null],
  ].filter(([, v]) => v);
  return (
    <div className="trip-leg">
      <h4>{title}: {place.name}</h4>
      <p className="trip-leg-main">
        {condition?.icon && <img src={weatherIcon(condition.icon)} alt="" width="44" height="44" />}
        <strong>{formatTemperature(hour.temp, unit)}°{unit}</strong>
        <span>{condition?.description} · {formatLocalDate(hour.dt, timezone)}{" "}
          {formatLocalTime(hour.dt, timezone)} local</span>
      </p>
      <ul className="planner-lines">
        {rows.map(([k, v]) => <li key={k}><span className="detail-key">{k}:</span> {v}</li>)}
      </ul>
    </div>
  );
}

export default function ExplorePlanner({ weather, location, unit, lang = "en", windUnit = "km/h" }) {
  const savedTrip = loadJSON("trip-plan", null);
  const [date, setDate] = useState(defaultHistoryDate);
  const [history, setHistory] = useState(null);
  const [historyState, setHistoryState] = useState("idle");
  const [month, setMonth] = useState(defaultClimateMonth);
  const [climate, setClimate] = useState(null);
  const [climateState, setClimateState] = useState("idle");
  const [fromPlace, setFromPlace] = useState(savedTrip?.from || null);
  const [toPlace, setToPlace] = useState(savedTrip?.to || null);
  const [departure, setDeparture] = useState(() => {
    const saved = savedTrip?.departure ? new Date(savedTrip.departure) : null;
    return localInputValue(saved && saved > new Date() ? saved : new Date());
  });
  const [travelHours, setTravelHours] = useState(savedTrip?.hours ?? 3);
  const [travelMinutes, setTravelMinutes] = useState(savedTrip?.minutes ?? 0);
  const [trip, setTrip] = useState(null);
  const [tripState, setTripState] = useState("idle");
  const [message, setMessage] = useState("");
  const controllerRef = useRef(null);
  const autoRanRef = useRef("");

  const from = fromPlace || location;

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function run(setState, fn) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState("loading"); setMessage("");
    try {
      const ok = await fn(controller.signal);
      if (!controller.signal.aborted) setState(ok ? "done" : "empty");
    } catch {
      if (!controller.signal.aborted) {
        setState("error");
        setMessage("That lookup failed — the archive/forecast service may be busy. Try again.");
      }
    }
  }

  const lookupDay = (forDate = date) => forDate && run(setHistoryState, async signal => {
    const result = await getArchiveDay(location.lon, location.lat, forDate, signal);
    setHistory(result);
    return Boolean(result);
  });

  const lookupMonth = (forMonth = month) => {
    if (!forMonth) return;
    const [year, mon] = forMonth.split("-").map(Number);
    const cacheKey = `climate2:${location.lat.toFixed(2)},${location.lon.toFixed(2)}:${forMonth}`;
    const cached = loadJSON(cacheKey, null);
    if (cached) { setClimate(cached); setClimateState("done"); return; }
    run(setClimateState, async signal => {
      const result = await getArchiveMonth(location.lon, location.lat, year, mon, signal);
      setClimate(result);
      if (result) saveJSON(cacheKey, result);
      return Boolean(result);
    });
  };

  const planTrip = (to = toPlace, fromOverride = from) => {
    if (!to) { setMessage("Search and choose a destination first."); return; }
    const departureDt = Math.floor(new Date(departure).getTime() / 1000);
    const travelSeconds = (Number(travelHours) || 0) * 3600 + (Number(travelMinutes) || 0) * 60;
    saveJSON("trip-plan", {
      from: fromPlace, to, departure: new Date(departureDt * 1000).toISOString(),
      hours: Number(travelHours) || 0, minutes: Number(travelMinutes) || 0,
    });
    run(setTripState, async signal => {
      const sameAsCurrent = placeKey(fromOverride) === placeKey(location);
      const [fromWeather, destWeather] = await Promise.all([
        sameAsCurrent ? Promise.resolve(weather)
          : getWeather(fromOverride.lon, fromOverride.lat, signal, { extras: false }),
        getWeather(to.lon, to.lat, signal, { extras: false }),
      ]);
      const arrivalDt = departureDt + travelSeconds;
      const depIndex = nearestHourIndex(fromWeather.hourly, departureDt);
      const arrIndex = nearestHourIndex(destWeather.hourly, arrivalDt);
      const arrivalDay = destWeather.daily.find(day =>
        formatLocalDate(day.dt, destWeather.timezone) ===
        formatLocalDate(arrivalDt, destWeather.timezone)) || destWeather.daily[0];
      setTrip({
        from: fromOverride, to, fromWeather, destWeather,
        departureDt, arrivalDt, travelSeconds,
        departureHour: fromWeather.hourly[depIndex] || null,
        arrivalHour: destWeather.hourly[arrIndex] || null,
        arrivalIndex: arrIndex,
        arrivalDay,
        hourlyAround: destWeather.hourly.slice(
          Math.max(0, arrIndex - 6), arrIndex + 7),
        beyondHourly: arrivalDt > (destWeather.hourly.at(-1)?.dt ?? 0) + 1800,
        distanceKm: haversineKm(fromOverride, to),
        tzLabel: tzDifferenceLabel(fromWeather.timezone, destWeather.timezone, arrivalDt),
        shift: bestDepartureShift({
          fromHourly: fromWeather.hourly, destHourly: destWeather.hourly,
          departureDt, travelSeconds,
          nowDt: Math.floor(Date.now() / 1000),
        }),
      });
      return true;
    });
  };

  // Prefilled defaults load once per place so the card is never dead;
  // a saved trip re-plans itself on return.
  useEffect(() => {
    const key = placeKey(location);
    if (autoRanRef.current === key) return;
    autoRanRef.current = key;
    lookupDay(defaultHistoryDate());
    if (savedTrip?.to) planTrip(savedTrip.to, savedTrip.from || location);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);

  const commuteHours = (weather.hourly || []).slice(0, 12);
  const windows = rankedWindows(commuteHours, 3);
  const breakdown = commuteBreakdown(commuteHours);
  const maxScore = Math.max(1, ...breakdown.map(b => b.score ?? 0));

  const historyCondition = history?.code !== null && history?.code !== undefined
    ? weatherCondition(history.code, true) : null;
  const todayHigh = weather.daily?.[0]?.temp?.max;

  return (
    <div className="activity-grid planner-grid">
      <article className="activity-card">
        <h3><i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> {t(lang, "historical")}</h3>
        <div className="calc-inputs">
          <label>{t(lang, "pastDate")}
            <input type="date" value={date} max={new Date().toISOString().slice(0, 10)}
              onChange={e => setDate(e.target.value)} />
          </label>
          <button type="button" className="pill-button"
            disabled={!date || historyState === "loading"}
            onClick={() => lookupDay()}>{t(lang, "lookUp")}</button>
        </div>
        {historyState === "loading" && <p role="status" className="h-sub">{t(lang, "loading")}</p>}
        {historyState === "empty" && <p className="h-sub">No archive data for that date/place.</p>}
        {history && (
          <ul className="planner-lines">
            <li><strong>{location.name} · {history.date}</strong>
              {historyCondition && <> — {historyCondition.description}</>}</li>
            <li>High {formatTemperature(history.max, unit)}°{unit} · low{" "}
              {formatTemperature(history.min, unit)}°{unit}
              {Number.isFinite(history.mean) &&
                <> · mean {formatTemperature(history.mean, unit)}°{unit}</>}
              {Number.isFinite(todayHigh) && Number.isFinite(history.max) &&
                <> · {Math.abs(Math.round(history.max - todayHigh))}°{" "}
                  {history.max >= todayHigh ? "warmer" : "colder"} than today&apos;s high</>}
            </li>
            {(Number.isFinite(history.precipSum) || Number.isFinite(history.snowfallSum)) && (
              <li>Precipitation {history.precipSum?.toFixed(1) ?? "—"} mm
                {Number.isFinite(history.rainSum) && <> · rain {history.rainSum.toFixed(1)} mm</>}
                {Number.isFinite(history.snowfallSum) && history.snowfallSum > 0 &&
                  <> · snow {history.snowfallSum.toFixed(1)} cm</>}
              </li>
            )}
            {Number.isFinite(history.windMax) && (
              <li>Wind to {Math.round(history.windMax)} km/h
                {Number.isFinite(history.gustsMax) &&
                  <>, gusts {Math.round(history.gustsMax)} km/h</>}</li>
            )}
            {Number.isFinite(history.sunrise) && Number.isFinite(history.sunset) &&
              history.sunset > history.sunrise && (
              <li>Sunrise {formatLocalTime(history.sunrise, history.timezone || weather.timezone)} ·
                sunset {formatLocalTime(history.sunset, history.timezone || weather.timezone)}</li>
            )}
            <li>Hourly: {history.hourlyTemps.filter((_, i) => i % 3 === 0)
              .map(v => Number.isFinite(v) ? `${formatTemperature(v, unit)}°` : "—").join(" · ")}</li>
          </ul>
        )}
        <div className="calc-inputs">
          <label>{t(lang, "climateMonth")}
            <input type="month" value={month} onChange={e => setMonth(e.target.value)} />
          </label>
          <button type="button" className="pill-button"
            disabled={!month || climateState === "loading"}
            onClick={() => lookupMonth()}>{t(lang, "summarize")}</button>
        </div>
        {climateState === "loading" && <p role="status" className="h-sub">{t(lang, "loading")}</p>}
        {climateState === "empty" && <p className="h-sub">No archive data for that month/place.</p>}
        {climate && (
          <ul className="planner-lines">
            <li><strong>{climate.year}-{pad(climate.month)}</strong> ({climate.days} days):
              mean {formatTemperature(climate.meanTemp, unit)}°{unit},
              highs ~{formatTemperature(climate.meanHigh, unit)}°,
              lows ~{formatTemperature(climate.meanLow, unit)}°</li>
            <li>Warmest {formatTemperature(climate.warmest, unit)}°
              {climate.warmestDate && <> ({climate.warmestDate})</>} · coldest{" "}
              {formatTemperature(climate.coldest, unit)}°
              {climate.coldestDate && <> ({climate.coldestDate})</>}</li>
            {Number.isFinite(climate.totalPrecip) && (
              <li>Precipitation {climate.totalPrecip} mm · {climate.wetDays} wet days (≥1 mm)
                {climate.rainyDays > 0 && <> · {climate.rainyDays} rainy</>}
                {climate.snowyDays > 0 && <> · {climate.snowyDays} snowy
                  {Number.isFinite(climate.totalSnowfall) &&
                    <> ({climate.totalSnowfall} cm total)</>}</>}
              </li>
            )}
            {climate.wettestDay && (
              <li>Wettest day {climate.wettestDay.date}: {climate.wettestDay.value.toFixed(1)} mm</li>
            )}
            {Number.isFinite(climate.meanWindMax) && (
              <li>Typical daily max wind ~{Math.round(climate.meanWindMax)} km/h</li>
            )}
          </ul>
        )}
      </article>

      <article className="activity-card">
        <h3><i className="fa-solid fa-route" aria-hidden="true" /> {t(lang, "tripPlanner")}</h3>
        <div className="trip-form">
          <PlaceSearch label={t(lang, "from")} lang={lang} value={from}
            placeholder={`${t(lang, "searchPlace")}…`}
            onSelect={place => setFromPlace(place)} />
          <PlaceSearch label={t(lang, "to")} lang={lang} value={toPlace}
            placeholder={`${t(lang, "searchPlace")}…`}
            onSelect={place => { setToPlace(place); planTrip(place); }} />
          <div className="calc-inputs">
            <label>{t(lang, "departure")}
              <input type="datetime-local" value={departure}
                onChange={e => setDeparture(e.target.value)} />
            </label>
            <label>{t(lang, "travelTime")} · {t(lang, "hours")}
              <input type="number" min="0" max="72" value={travelHours}
                onChange={e => setTravelHours(Math.min(72, Math.max(0, Number(e.target.value) || 0)))} />
            </label>
            <label>{t(lang, "minutes")}
              <input type="number" min="0" max="59" step="5" value={travelMinutes}
                onChange={e => setTravelMinutes(Math.min(59, Math.max(0, Number(e.target.value) || 0)))} />
            </label>
            <button type="button" className="pill-button"
              disabled={!toPlace || tripState === "loading"}
              onClick={() => planTrip()}>{t(lang, "planTrip")}</button>
          </div>
        </div>
        {tripState === "loading" && <p role="status" className="h-sub">{t(lang, "loading")}</p>}
        {!trip && tripState !== "loading" && (
          <p className="h-sub">Choose a destination to see departure and arrival weather,
            distance, timezone change and a packing hint.</p>
        )}
        {trip && (
          <>
            <ul className="planner-lines">
              <li><strong>{trip.from.name} → {trip.to.name}</strong>
                {Number.isFinite(trip.distanceKm) &&
                  <> · {trip.distanceKm.toLocaleString()} km ({t(lang, "straightLine")})</>}
                {trip.tzLabel && <> · {trip.tzLabel}</>}</li>
              <li>{t(lang, "arrival")}: {formatLocalDate(trip.arrivalDt, trip.destWeather.timezone)}{" "}
                {formatLocalTime(trip.arrivalDt, trip.destWeather.timezone)} local
                ({trip.destWeather.timezone})</li>
              {trip.beyondHourly && (
                <li>Arrival is beyond the 48-hour hourly forecast — showing the
                  closest available hour plus the destination day summary.</li>
              )}
            </ul>
            <div className="trip-legs">
              <HourDetails title={t(lang, "departure")} place={trip.from}
                hour={trip.departureHour} timezone={trip.fromWeather.timezone}
                unit={unit} windUnit={windUnit} lang={lang} />
              <HourDetails title={t(lang, "arrival")} place={trip.to}
                hour={trip.arrivalHour} timezone={trip.destWeather.timezone}
                unit={unit} windUnit={windUnit} lang={lang} />
            </div>
            {trip.arrivalDay && (
              <ul className="planner-lines">
                <li>{trip.to.name} that day: high{" "}
                  {formatTemperature(trip.arrivalDay.temp?.max, unit)}° / low{" "}
                  {formatTemperature(trip.arrivalDay.temp?.min, unit)}°
                  {Number.isFinite(trip.arrivalDay.precip_probability_max) &&
                    <>, precipitation chance to {Math.round(trip.arrivalDay.precip_probability_max)}%</>}
                  {Number.isFinite(trip.arrivalDay.sunrise) &&
                    Number.isFinite(trip.arrivalDay.sunset) &&
                    trip.arrivalDay.sunset > trip.arrivalDay.sunrise &&
                    <>, sunrise {formatLocalTime(trip.arrivalDay.sunrise, trip.destWeather.timezone)},
                      sunset {formatLocalTime(trip.arrivalDay.sunset, trip.destWeather.timezone)}</>}
                </li>
                {packingHint(trip.arrivalHour) && (
                  <li><span className="detail-key">{t(lang, "packing")}:</span>{" "}
                    {packingHint(trip.arrivalHour)}</li>
                )}
                {(() => {
                  const flags = [
                    ...hazardFlags(trip.departureHour).map(f => `departure: ${f}`),
                    ...hazardFlags(trip.arrivalHour).map(f => `arrival: ${f}`),
                  ];
                  return flags.length ? (
                    <li className="hazard-line"><span className="detail-key">{t(lang, "hazards")}:</span>{" "}
                      {flags.join(" · ")}</li>
                  ) : null;
                })()}
                {trip.shift && (
                  <li><span className="detail-key">{t(lang, "bestDeparture")}:</span>{" "}
                    leave {Math.abs(trip.shift.shiftHours)}h{" "}
                    {trip.shift.shiftHours > 0 ? "later" : "earlier"} for a better
                    score ({trip.shift.score}/10 vs {trip.shift.chosenScore}/10).</li>
                )}
              </ul>
            )}
            {trip.hourlyAround.length > 0 && (
              <>
                <h4 className="model-subtitle">{trip.to.name} around arrival</h4>
                <div className="trip-hourly" aria-label={`${trip.to.name} hourly around arrival`}>
                  {trip.hourlyAround.map(hour => (
                    <span key={hour.dt}
                      className={`trip-hour${hour.dt === trip.arrivalHour?.dt ? " trip-hour-arrival" : ""}`}
                      title={`${hour.weather?.[0]?.description || ""}` +
                        (Number.isFinite(hour.precipProbability)
                          ? ` · ${Math.round(hour.precipProbability)}% precipitation` : "")}>
                      <small>{formatLocalTime(hour.dt, trip.destWeather.timezone)}</small>
                      {hour.weather?.[0]?.icon &&
                        <img src={weatherIcon(hour.weather[0].icon)} alt="" width="30" height="30" />}
                      <strong>{formatTemperature(hour.temp, unit)}°</strong>
                      <small>{Number.isFinite(hour.precipProbability)
                        ? `${Math.round(hour.precipProbability)}%` : "—"}</small>
                    </span>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {windows.length > 0 && (
          <>
            <h3 className="model-subtitle">
              <i className="fa-solid fa-car" aria-hidden="true" /> {t(lang, "commute")}
            </h3>
            <p className="h-sub">
              Best 2-hour window in the next 12h:{" "}
              {formatLocalTime(windows[0].start, weather.timezone)}–
              {formatLocalTime(windows[0].end, weather.timezone)} ({windows[0].score}/10,{" "}
              {windows[0].reasons.join(" · ")}).
            </p>
            {windows.length > 1 && (
              <p className="h-sub">{t(lang, "runnerUp")}: {windows.slice(1).map(w =>
                `${formatLocalTime(w.start, weather.timezone)}–${formatLocalTime(w.end, weather.timezone)} (${w.score}/10)`
              ).join(" · ")}</p>
            )}
            <div className="commute-bars" aria-label="Hourly outdoor score, next 12 hours">
              {breakdown.map(hour => (
                <span key={hour.dt} className="commute-bar-wrap"
                  title={`${formatLocalTime(hour.dt, weather.timezone)} · ${hour.score}/10 · ${hour.reasons.join(" · ")}`}>
                  <span className="commute-bar"
                    style={{ height: `${Math.max(8, (hour.score / maxScore) * 100)}%` }} />
                  <small>{formatLocalTime(hour.dt, weather.timezone).replace(/:00\s?/, "")}</small>
                </span>
              ))}
            </div>
          </>
        )}
        {message && <p role="alert" className="h-sub">{message}</p>}
      </article>
    </div>
  );
}
