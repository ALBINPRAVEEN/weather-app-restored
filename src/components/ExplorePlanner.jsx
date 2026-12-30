import { useEffect, useRef, useState } from "react";
import { getArchiveDay, getArchiveMonth } from "../services/extrasApi.js";
import getWeather, { searchPlaces } from "../services/weatherApi.js";
import { bestWindow } from "../utils/planner.js";
import { loadJSON, saveJSON } from "../utils/storage.js";
import { formatLocalTime, formatTemperature } from "../utils/formatWeather.js";

// Explore & plan: historical day explorer, climate month summary
// (cached), trip planner (destination forecast at arrival), and
// commute departure planner. All real archive/forecast data.

export default function ExplorePlanner({ weather, location, unit }) {
  const [date, setDate] = useState("");
  const [history, setHistory] = useState(null);
  const [month, setMonth] = useState("");
  const [climate, setClimate] = useState(null);
  const [destQuery, setDestQuery] = useState("");
  const [destPlaces, setDestPlaces] = useState([]);
  const [trip, setTrip] = useState(null);
  const [travelHours, setTravelHours] = useState(3);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function run(fn) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true); setMessage("");
    try {
      await fn(controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) {
        setMessage("That lookup failed — the archive/forecast service may be busy. Try again.");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const lookupDay = () => date && run(async signal => {
    const result = await getArchiveDay(location.lon, location.lat, date, signal);
    setHistory(result);
    if (!result) setMessage("No archive data for that date/place.");
  });

  const lookupMonth = () => {
    if (!month) return;
    const [year, mon] = month.split("-").map(Number);
    const cacheKey = `climate:${location.lat.toFixed(2)},${location.lon.toFixed(2)}:${month}`;
    const cached = loadJSON(cacheKey, null);
    if (cached) { setClimate(cached); return; }
    run(async signal => {
      const result = await getArchiveMonth(location.lon, location.lat, year, mon, signal);
      setClimate(result);
      if (result) saveJSON(cacheKey, result);
      else setMessage("No archive data for that month/place.");
    });
  };

  useEffect(() => {
    if (destQuery.trim().length < 2) { setDestPlaces([]); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(destQuery, controller.signal)
        .then(setDestPlaces).catch(() => {});
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [destQuery]);

  const planTrip = place => run(async signal => {
    const dest = await getWeather(place.lon, place.lat, signal, { extras: false });
    const arrivalIndex = Math.min(dest.hourly.length - 1, Math.max(0, travelHours));
    setTrip({ place, dest, arrival: dest.hourly[arrivalIndex], travelHours });
    setDestPlaces([]);
    setDestQuery("");
  });

  // Commute: best 1-hour departure window in the next 12 hours.
  const commute = bestWindow((weather.hourly || []).slice(0, 12));

  return (
    <div className="activity-grid planner-grid">
      <article className="activity-card">
        <h3><i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> Historical explorer</h3>
        <div className="calc-inputs">
          <label>Past date
            <input type="date" value={date} max={new Date().toISOString().slice(0, 10)}
              onChange={e => setDate(e.target.value)} />
          </label>
          <button type="button" className="pill-button" disabled={!date || busy}
            onClick={lookupDay}>Look up</button>
        </div>
        {history && (
          <ul className="planner-lines">
            <li>{location.name} on {history.date}: high {formatTemperature(history.max, unit)}°{unit},
              low {formatTemperature(history.min, unit)}°{unit}</li>
            {Number.isFinite(history.precipSum) &&
              <li>Precipitation: {history.precipSum.toFixed(1)} mm</li>}
            <li>Hourly: {history.hourlyTemps.filter((_, i) => i % 3 === 0)
              .map(v => Number.isFinite(v) ? `${formatTemperature(v, unit)}°` : "—").join(" · ")}</li>
          </ul>
        )}
        <div className="calc-inputs">
          <label>Climate month
            <input type="month" value={month} onChange={e => setMonth(e.target.value)} />
          </label>
          <button type="button" className="pill-button" disabled={!month || busy}
            onClick={lookupMonth}>Summarize</button>
        </div>
        {climate && (
          <ul className="planner-lines">
            <li>{climate.year}-{String(climate.month).padStart(2, "0")} ({climate.days} days):
              mean {formatTemperature(climate.meanTemp, unit)}°{unit},
              highs ~{formatTemperature(climate.meanHigh, unit)}°,
              lows ~{formatTemperature(climate.meanLow, unit)}°</li>
            <li>Warmest {formatTemperature(climate.warmest, unit)}° · coldest {formatTemperature(climate.coldest, unit)}°</li>
            {Number.isFinite(climate.totalPrecip) &&
              <li>Precipitation: {climate.totalPrecip} mm over {climate.wetDays} wet days (≥1 mm)</li>}
          </ul>
        )}
      </article>

      <article className="activity-card">
        <h3><i className="fa-solid fa-route" aria-hidden="true" /> Trip planner</h3>
        <div className="calc-inputs">
          <label>Destination
            <input type="search" value={destQuery} placeholder="Search destination…"
              onChange={e => setDestQuery(e.target.value)} />
          </label>
          <label>Travel (hours)
            <input type="number" min="0" max="48" value={travelHours}
              onChange={e => setTravelHours(Math.min(48, Math.max(0, Number(e.target.value) || 0)))} />
          </label>
        </div>
        {destPlaces.length > 0 && (
          <div className="trip-places">
            {destPlaces.map(place => (
              <button key={place.id} type="button" className="chip"
                onClick={() => planTrip(place)}>
                {place.name}{place.region ? `, ${place.region}` : ""} {place.country}
              </button>
            ))}
          </div>
        )}
        {trip && (
          <ul className="planner-lines">
            <li>Leaving {location.name} now: {formatTemperature(weather.current.temp, unit)}°{unit},
              {" "}{weather.current.weather[0].description}</li>
            <li>Arriving {trip.place.name} in ~{trip.travelHours}h
              ({formatLocalTime(trip.arrival.dt, trip.dest.timezone)} local):{" "}
              {formatTemperature(trip.arrival.temp, unit)}°{unit},
              {" "}{trip.arrival.weather[0].description}
              {Number.isFinite(trip.arrival.precipProbability) &&
                `, ${Math.round(trip.arrival.precipProbability)}% precipitation chance`}</li>
            <li>Destination today: high {formatTemperature(trip.dest.daily[0]?.temp?.max, unit)}° /
              low {formatTemperature(trip.dest.daily[0]?.temp?.min, unit)}°</li>
          </ul>
        )}
        {commute && (
          <>
            <h3 className="model-subtitle">
              <i className="fa-solid fa-car" aria-hidden="true" /> Commute departure
            </h3>
            <p className="h-sub">
              Best 2-hour window to be out in the next 12h:{" "}
              {formatLocalTime(commute.start, weather.timezone)}–
              {formatLocalTime(commute.end, weather.timezone)} ({commute.score}/10,{" "}
              {commute.reasons.join(" · ")}).
            </p>
          </>
        )}
        {busy && <p role="status" className="h-sub">Loading…</p>}
        {message && <p role="alert" className="h-sub">{message}</p>}
      </article>
    </div>
  );
}
