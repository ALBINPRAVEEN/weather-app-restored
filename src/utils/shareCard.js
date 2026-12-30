import { conditionKind, formatTemperature } from "./formatWeather.js";
import { buildInsights } from "./insights.js";

// Render a downloadable PNG weather card on a canvas — no dependencies,
// data straight from the current forecast.
export function downloadShareCard(weather, location, { unit = "C", windUnit = "km/h", accent = "#287ce0" } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  const isDay = weather.current.is_day !== 0;

  const kind = conditionKind(weather.current.weather[0].code);
  const skies = {
    clear: ["#bfe0f5", "#fdf6e3"], cloud: ["#dbe4ec", "#f4f6f8"],
    fog: ["#d5dbde", "#eef0f1"], drizzle: ["#ccd9e2", "#edf2f5"],
    rain: ["#bccdd9", "#e6edf3"], freezing: ["#b9cfdd", "#e8f1f6"],
    snow: ["#dde9f2", "#f7fafc"], storm: ["#a9b4c8", "#d9dee8"],
    hail: ["#9fadc4", "#d5dbe8"],
  };
  const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
  if (isDay) { gradient.addColorStop(0, skies[kind][0]); gradient.addColorStop(1, skies[kind][1]); }
  else { gradient.addColorStop(0, "#141c2c"); gradient.addColorStop(1, "#2a3852"); }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1200, 14);

  const ink = isDay ? "#16324a" : "#f2f6fb";
  const muted = isDay ? "#4a6a82" : "#b9c9dc";
  ctx.fillStyle = ink;
  ctx.font = "600 54px Poppins, Arial, sans-serif";
  ctx.fillText([location.name, location.country].filter(Boolean).join(", "), 72, 120, 1056);

  ctx.font = "300 220px Poppins, Arial, sans-serif";
  ctx.fillText(`${formatTemperature(weather.current.temp, unit)}°${unit}`, 64, 360, 1056);

  ctx.font = "500 48px Poppins, Arial, sans-serif";
  const description = weather.current.weather[0].description;
  ctx.fillText(description.charAt(0).toUpperCase() + description.slice(1), 72, 440);

  ctx.fillStyle = muted;
  ctx.font = "400 38px Poppins, Arial, sans-serif";
  const today = weather.daily?.[0];
  const lineParts = [];
  if (Number.isFinite(weather.current.feels_like)) {
    lineParts.push(`Feels like ${formatTemperature(weather.current.feels_like, unit)}°${unit}`);
  }
  if (today && Number.isFinite(today.temp?.max) && Number.isFinite(today.temp?.min)) {
    lineParts.push(`High ${formatTemperature(today.temp.max, unit)}° / Low ${formatTemperature(today.temp.min, unit)}°`);
  }
  const lines = lineParts.length ? [lineParts.join(" · ")] : [];
  const insights = buildInsights(weather, { unit, windUnit });
  if (insights?.headline) lines.push(insights.headline);
  lines.forEach((line, i) => ctx.fillText(line, 72, 510 + i * 52, 1056));

  ctx.font = "400 28px Poppins, Arial, sans-serif";
  ctx.fillText("Forecast via Open-Meteo · albinpraveen.com", 72, 596);

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error("Could not create the image.")); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `weather-${location.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve();
    }, "image/png");
  });
}
