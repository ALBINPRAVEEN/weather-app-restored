export function formatTemperature(value, unit = "C") {
  if (!Number.isFinite(value)) return "—";
  return Math.round(unit === "F" ? value * 9 / 5 + 32 : value).toString();
}

export function formatNumber(value, digits = 0) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

export function formatLocalTime(timestamp, timeZone) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("en", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(timestamp * 1000);
}

export function formatLocalDay(timestamp, timeZone) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("en", {
    timeZone,
    weekday: "long",
  }).format(timestamp * 1000);
}

export function weatherIcon(name) {
  return `${import.meta.env.BASE_URL}weather_icons/${name}.png`;
}
