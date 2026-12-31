import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_LOCATION, REFRESH_INTERVAL_MS } from "../config/defaults.js";
import getWeather from "../services/weatherApi.js";
import { isValidPlace, loadJSON, placeKey, saveJSON } from "../utils/storage.js";

// Loads weather for the selected place, auto-refreshes hourly, and keeps
// the last successful forecast in localStorage so a failed/offline load
// can still show it — clearly labeled stale by the UI.
export default function useWeatherForecast(initialLocation, extras = true) {
  const [location, setLocation] = useState(
    () => (isValidPlace(initialLocation) ? initialLocation : DEFAULT_LOCATION));
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const resultRef = useRef(null);
  resultRef.current = result;

  const refresh = useCallback(() => setRevision(previous => previous + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    getWeather(location.lon, location.lat, controller.signal, { extras })
      .then(weather => {
        if (controller.signal.aborted) return;
        const fresh = { weather, location, updatedAt: Date.now(), stale: false };
        setResult(fresh);
        saveJSON("last-forecast", fresh);
        setLoading(false);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        setError(err.message);
        setLoading(false);
        // No in-memory result yet (first load / offline): fall back to the
        // cached forecast, marked stale so the UI can say so honestly.
        if (!resultRef.current) {
          const cached = loadJSON("last-forecast", null);
          // Only reuse the cache for the SAME place, and only when its
          // shape is complete enough that rendering cannot crash.
          const w = cached?.weather;
          const shapeOk = w?.current && Number.isFinite(w.current.temp) &&
            Array.isArray(w.current.weather) && w.current.weather[0]?.description &&
            Array.isArray(w.hourly) && Array.isArray(w.daily) &&
            typeof w.timezone === "string";
          if (shapeOk && isValidPlace(cached.location) &&
              placeKey(cached.location) === placeKey(location)) {
            setResult({ ...cached, stale: true });
          }
        } else {
          setResult(previous => previous && { ...previous, stale: true });
        }
      });

    return () => controller.abort();
  }, [location, revision, extras]);

  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return {
    location,
    result,
    loading,
    error,
    selectLocation: setLocation,
    refresh,
  };
}
