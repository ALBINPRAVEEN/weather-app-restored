import { formatLocalTime, isWetCode, precipKindLabel } from "./formatWeather.js";

// Summarize Open-Meteo minutely_15 precipitation for the next ~2 hours.
// A 15-minute slot counts as wet at >= 0.1 mm. Returns null when there is
// no minutely data for the location so the UI can hide the card.
export function summarizeNowcast(minutely, timezone) {
  if (!Array.isArray(minutely) || !minutely.length) return null;
  const slots = minutely.slice(0, 8);
  if (!slots.some(s => Number.isFinite(s.precipitation) ||
      Number.isFinite(s.weather?.[0]?.code))) return null;
  const wet = slots.map(s =>
    (Number.isFinite(s.precipitation) && s.precipitation >= 0.1) ||
    isWetCode(s.weather?.[0]?.code));
  // Most severe kind present wins the label: hail > freezing > storm >
  // snow > rain > drizzle. Snowfall amount is the fallback signal.
  const kinds = slots.map(s => precipKindLabel(s.weather?.[0]?.code));
  const kind = ["Hail", "Freezing rain", "Thunderstorm", "Snow", "Rain", "Drizzle"]
    .find(label => kinds.includes(label)) ||
    (slots.some(s => Number.isFinite(s.snowfall) && s.snowfall > 0) ? "Snow" : "Rain");
  const total = slots.reduce((sum, s) => sum + (Number.isFinite(s.precipitation) ? s.precipitation : 0), 0);

  let summary;
  let startsAt = null;
  if (!wet.some(Boolean)) {
    summary = `No ${kind.toLowerCase()} expected in the next 2 hours.`;
  } else if (wet[0]) {
    const stopIndex = wet.findIndex((w, i) => i > 0 && !w);
    summary = stopIndex > 0
      ? `${kind} now, easing around ${formatLocalTime(slots[stopIndex].dt, timezone)}.`
      : `${kind} continuing through the next 2 hours.`;
    startsAt = slots[0].dt;
  } else {
    const startIndex = wet.findIndex(Boolean);
    startsAt = slots[startIndex].dt;
    summary = `${kind} starting around ${formatLocalTime(startsAt, timezone)} (within ${startIndex * 15}–${(startIndex + 1) * 15} min).`;
  }

  return {
    slots,
    summary,
    startsAt,
    wetNow: wet[0],
    totalMm: Math.round(total * 10) / 10,
    kind,
  };
}
