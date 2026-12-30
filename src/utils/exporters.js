// Export helpers: forecast CSV/JSON, calendar .ics, settings
// export/import sanitization, greeting microcopy, unit conversions.

export function forecastCSV(weather) {
  const rows = [["timestamp_iso", "temp_c", "feels_like_c", "precip_probability_pct",
    "precipitation_mm", "wind_ms", "wind_gusts_ms", "humidity_pct", "uv_index",
    "pressure_hpa", "condition"]];
  for (const h of weather?.hourly || []) {
    rows.push([
      new Date(h.dt * 1000).toISOString(),
      h.temp ?? "", h.feels_like ?? "", h.precipProbability ?? "",
      h.precipitation ?? "", h.wind_speed ?? "", h.wind_gusts ?? "",
      h.humidity ?? "", h.uvi ?? "", h.pressure ?? "",
      `"${(h.weather?.[0]?.description || "").replaceAll('"', '""')}"`,
    ]);
  }
  return rows.map(row => row.join(",")).join("\n");
}

export function forecastJSON(weather, location) {
  return JSON.stringify({
    location, exportedAt: new Date().toISOString(),
    timezone: weather?.timezone, current: weather?.current,
    hourly: weather?.hourly, daily: weather?.daily,
  }, null, 2);
}

const icsDate = dt => new Date(dt * 1000).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
const escapeICS = text => String(text).replace(/\\/g, "\\\\")
  .replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** Calendar events: [{title, start, end, description}] epoch seconds. */
export function calendarICS(events, now = Date.now()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0",
    "PRODID:-//Weather Alive//EN", "CALSCALE:GREGORIAN"];
  events.filter(e => Number.isFinite(e.start) && Number.isFinite(e.end))
    .forEach((event, i) => {
      lines.push("BEGIN:VEVENT",
        `UID:weather-alive-${now}-${i}@local`,
        `DTSTAMP:${icsDate(now / 1000)}`,
        `DTSTART:${icsDate(event.start)}`,
        `DTEND:${icsDate(event.end)}`,
        `SUMMARY:${escapeICS(event.title)}`,
        ...(event.description ? [`DESCRIPTION:${escapeICS(event.description)}`] : []),
        "END:VEVENT");
    });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadText(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Validate imported settings JSON; returns null when unusable. */
export function sanitizeImportedSettings(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const out = {};
  if (["auto", "light", "dark", "amoled"].includes(data.theme)) out.theme = data.theme;
  if (["km/h", "mph", "m/s"].includes(data.windUnit)) out.windUnit = data.windUnit;
  if ([7, 14].includes(data.outlookDays)) out.outlookDays = data.outlookDays;
  if (["comfortable", "compact"].includes(data.density)) out.density = data.density;
  if (typeof data.animations === "boolean") out.animations = data.animations;
  if (typeof data.accent === "string" && /^#[0-9a-f]{6}$/i.test(data.accent)) out.accent = data.accent;
  if (["en", "fr", "ml"].includes(data.lang)) out.lang = data.lang;
  if (["simple", "all"].includes(data.viewMode)) out.viewMode = data.viewMode;
  if (data.layout && typeof data.layout === "object") out.layout = data.layout;
  if (data.calc && typeof data.calc === "object") out.calc = data.calc;
  if (data.alerts && typeof data.alerts === "object") out.alerts = data.alerts;
  for (const key of ["highContrast", "largeText", "colorblind"]) {
    if (typeof data[key] === "boolean") out[key] = data[key];
  }
  for (const key of ["glass", "radius", "fontScale"]) {
    if (Number.isFinite(data[key])) out[key] = data[key];
  }
  if (["12h", "24h"].includes(data.timeFormat)) out.timeFormat = data.timeFormat;
  if (["short", "long", "iso"].includes(data.dateFormat)) out.dateFormat = data.dateFormat;
  if (data.metricUnits && typeof data.metricUnits === "object") out.metricUnits = data.metricUnits;
  return Object.keys(out).length ? out : null;
}

export function greeting(hourLocal, description) {
  const base = hourLocal < 5 ? "Up late"
    : hourLocal < 12 ? "Good morning"
    : hourLocal < 17 ? "Good afternoon"
    : hourLocal < 22 ? "Good evening" : "Good night";
  return description ? `${base} — ${description} right now.` : `${base}.`;
}

export function convertPressure(hpa, unit = "hPa") {
  if (!Number.isFinite(hpa)) return null;
  return unit === "inHg" ? Math.round(hpa * 0.02953 * 100) / 100 : Math.round(hpa);
}

export function convertPrecip(mm, unit = "mm") {
  if (!Number.isFinite(mm)) return null;
  return unit === "in" ? Math.round(mm / 25.4 * 100) / 100 : Math.round(mm * 10) / 10;
}

export function convertVisibility(meters, unit = "km") {
  if (!Number.isFinite(meters)) return null;
  const km = meters / 1000;
  return unit === "mi" ? Math.round(km * 0.621371 * 10) / 10
    : Math.round(km * 10) / 10;
}
