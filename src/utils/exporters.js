// Export helpers: forecast CSV/JSON, calendar .ics, settings
// export/import sanitization, greeting microcopy, unit conversions.

export function forecastCSV(weather) {
  const rows = [["timestamp_iso", "temp_c", "feels_like_c", "precip_probability_pct",
    "precipitation_mm", "wind_ms", "wind_gusts_ms", "humidity_pct", "uv_index",
    "pressure_hpa", "condition"]];
  const num = v => Number.isFinite(v) ? v : "";
  for (const h of weather?.hourly || []) {
    if (!Number.isFinite(h?.dt)) continue;
    rows.push([
      new Date(h.dt * 1000).toISOString(),
      num(h.temp), num(h.feels_like), num(h.precipProbability),
      num(h.precipitation), num(h.wind_speed), num(h.wind_gusts),
      num(h.humidity), num(h.uvi), num(h.pressure),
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
  .replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
const foldICS = line => {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts = []; let current = "";
  for (const ch of line) {
    if (new TextEncoder().encode(current + ch).length > 74) { parts.push(current); current = " " + ch; }
    else current += ch;
  }
  parts.push(current);
  return parts.join("\r\n");
};

/** Calendar events: [{title, start, end, description}] epoch seconds. */
export function calendarICS(events, now = Date.now()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0",
    "PRODID:-//Weather Alive//EN", "CALSCALE:GREGORIAN"];
  events.filter(e => e && Number.isFinite(e.start) && Number.isFinite(e.end) && e.end > e.start)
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
  return lines.map(foldICS).join("\r\n");
}

export function downloadText(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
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
  if (data.layout && typeof data.layout === "object" && !Array.isArray(data.layout)) {
    out.layout = {
      order: Array.isArray(data.layout.order) ? data.layout.order.filter(id => typeof id === "string") : [],
      hidden: Array.isArray(data.layout.hidden) ? data.layout.hidden.filter(id => typeof id === "string") : [],
    };
  }
  if (data.calc && typeof data.calc === "object") {
    out.calc = {
      panelKw: Number.isFinite(data.calc.panelKw) && data.calc.panelKw > 0 ? Math.min(1000, data.calc.panelKw) : 5,
      roofM2: Number.isFinite(data.calc.roofM2) && data.calc.roofM2 > 0 ? Math.min(100000, data.calc.roofM2) : 100,
      skinType: [1,2,3,4,5,6].includes(data.calc.skinType) ? data.calc.skinType : 3,
    };
  }
  if (data.alerts && typeof data.alerts === "object") {
    const num = v => Number.isFinite(v) ? v : null;
    out.alerts = { tempBelow: num(data.alerts.tempBelow), tempAbove: num(data.alerts.tempAbove),
      rainChance: Number.isFinite(data.alerts.rainChance)
        ? Math.min(100, Math.max(0, data.alerts.rainChance)) : null };
  }
  if (typeof data.notifications === "boolean") out.notifications = data.notifications;
  for (const key of ["highContrast", "largeText", "colorblind"]) {
    if (typeof data[key] === "boolean") out[key] = data[key];
  }
  const ranges = { glass: [0, 100], radius: [0, 32], fontScale: [85, 125] };
  for (const [key, [lo, hi]] of Object.entries(ranges)) {
    if (Number.isFinite(data[key])) out[key] = Math.min(hi, Math.max(lo, data[key]));
  }
  if (["12h", "24h"].includes(data.timeFormat)) out.timeFormat = data.timeFormat;
  if (["short", "long", "iso"].includes(data.dateFormat)) out.dateFormat = data.dateFormat;
  if (data.metricUnits && typeof data.metricUnits === "object") {
    out.metricUnits = {
      pressure: data.metricUnits.pressure === "inHg" ? "inHg" : "hPa",
      precip: data.metricUnits.precip === "in" ? "in" : "mm",
      visibility: data.metricUnits.visibility === "mi" ? "mi" : "km",
    };
  }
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
