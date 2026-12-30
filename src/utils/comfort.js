// Canadian comfort indices + precipitation totals, from real forecast
// values only. Each index is returned only inside its valid range —
// outside it, the honest answer is "not applicable", not a fake number.

/**
 * Environment Canada humidex: T + 0.5555*(e - 10), where e is vapour
 * pressure (hPa) from dew point. Meaningful in warm weather (T >= 20°C
 * is the usual reporting range; we show from 18°C with humidity present).
 */
export function humidex(tempC, dewPointC) {
  if (!Number.isFinite(tempC) || !Number.isFinite(dewPointC) || tempC < 18) return null;
  const e = 6.11 * Math.exp(5417.753 * (1 / 273.16 - 1 / (dewPointC + 273.15)));
  const value = Math.round(tempC + 0.5555 * (e - 10));
  const category = value < 30 ? "Comfortable"
    : value < 40 ? "Some discomfort"
    : value < 46 ? "Great discomfort — avoid exertion"
    : "Dangerous — heat stroke possible";
  return { value, category };
}

/**
 * Environment Canada wind chill: 13.12 + 0.6215T - 11.37*v^0.16 +
 * 0.3965*T*v^0.16 (v in km/h). Valid for T <= 10°C and wind >= 5 km/h.
 */
export function windChill(tempC, windMs) {
  if (!Number.isFinite(tempC) || !Number.isFinite(windMs)) return null;
  const v = windMs * 3.6;
  if (tempC > 10 || v < 5) return null;
  const value = Math.round(
    13.12 + 0.6215 * tempC - 11.37 * v ** 0.16 + 0.3965 * tempC * v ** 0.16);
  const category = value > -10 ? "Low risk — dress warmly"
    : value > -28 ? "Moderate risk — exposed skin cools fast"
    : value > -40 ? "High risk — frostbite in 10–30 min"
    : value > -48 ? "Very high risk — frostbite in 5–10 min"
    : "Extreme risk — frostbite in under 2 min";
  return { value, category };
}

/** Rain (mm) and snow (cm, as Open-Meteo reports snowfall) totals. */
export function precipitationTotals(hourly) {
  const hours = Array.isArray(hourly) ? hourly : [];
  const sum = (list, key) => {
    const values = list.map(h => h?.[key]).filter(Number.isFinite);
    return values.length ? Math.round(values.reduce((a, b) => a + b, 0) * 10) / 10 : null;
  };
  return {
    rain24: sum(hours.slice(0, 24), "rain"),
    rain48: sum(hours.slice(0, 48), "rain"),
    snow24: sum(hours.slice(0, 24), "snowfall"),
    snow48: sum(hours.slice(0, 48), "snowfall"),
    precip24: sum(hours.slice(0, 24), "precipitation"),
    precip48: sum(hours.slice(0, 48), "precipitation"),
  };
}

/**
 * Frost heads-up from hourly temps: first hour at/below 0°C in the next
 * 48h, plus the coldest point. Null when it stays above freezing.
 */
export function frostHeadsUp(hourly) {
  const hours = (Array.isArray(hourly) ? hourly : []).slice(0, 48)
    .filter(h => Number.isFinite(h?.temp));
  const freezing = hours.filter(h => h.temp <= 0);
  if (!freezing.length) return null;
  const coldest = hours.reduce((a, b) => (b.temp < a.temp ? b : a));
  return { firstAt: freezing[0].dt, coldestTemp: coldest.temp, coldestAt: coldest.dt,
    hoursBelowZero: freezing.length };
}

/** Signed temperature delta vs a reference, in display units. */
export function temperatureDelta(currentC, referenceC, unit = "C") {
  if (!Number.isFinite(currentC) || !Number.isFinite(referenceC)) return null;
  const deltaC = currentC - referenceC;
  const delta = unit === "F" ? deltaC * 9 / 5 : deltaC;
  return Math.round(delta * 10) / 10;
}
