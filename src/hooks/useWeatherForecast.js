import { useEffect, useState } from "react";
import { DEFAULT_LOCATION, REFRESH_INTERVAL_MS } from "../config/defaults.js";
import getWeather from "../services/weatherApi.js";

export default function useWeatherForecast() {
  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  function refresh() {
    setRevision(previous => previous + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    getWeather(location.lon, location.lat, controller.signal)
      .then(weather => {
        if (!controller.signal.aborted) {
          setResult({ weather, location });
          setLoading(false);
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setError(error.message);
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [location, revision]);

  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  return {
    location,
    result,
    loading,
    error,
    selectLocation: setLocation,
    refresh,
  };
}
