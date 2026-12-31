// Derived planning calculations. Every formula is transparent and
// labeled approximate in the UI; inputs are real forecast values.

const clamp10 = v => Math.max(0, Math.min(10, Math.round(v)));

/** Heating/cooling degree days (base 18°C) from today's high/low. */
export function degreeDays(maxC, minC, base = 18) {
  if (!Number.isFinite(maxC) || !Number.isFinite(minC)) return null;
  const mean = (maxC + minC) / 2;
  return {
    mean: Math.round(mean * 10) / 10,
    heating: Math.round(Math.max(0, base - mean) * 10) / 10,
    cooling: Math.round(Math.max(0, mean - base) * 10) / 10,
  };
}

/**
 * Rough solar yield: shortwave radiation sum (MJ/m²/day) -> kWh/m²,
 * times panel area implied by rated kW (~5 m²/kW) and ~20% module
 * efficiency with 0.85 system losses. Order-of-magnitude guide only.
 */
export function solarYieldKwh(shortwaveMjPerM2, panelKw) {
  if (!Number.isFinite(shortwaveMjPerM2) || !Number.isFinite(panelKw) || panelKw <= 0) return null;
  const kwhPerM2 = shortwaveMjPerM2 / 3.6;
  const areaM2 = panelKw * 5;
  return Math.round(kwhPerM2 * areaM2 * 0.2 * 0.85 * 10) / 10;
}

/** Rain catchment: 1 mm over 1 m² = 1 litre (before losses; 85% capture). */
export function rainCatchmentLitres(precipMm, roofM2) {
  if (!Number.isFinite(precipMm) || !Number.isFinite(roofM2) || roofM2 <= 0) return null;
  return Math.round(precipMm * roofM2 * 0.85);
}

// Minutes to sunburn for unprotected skin by Fitzpatrick type at a UV
// index, from standard MED values (J/m²). Rough guide, not medical advice.
const MED = { 1: 200, 2: 250, 3: 350, 4: 450, 5: 600, 6: 800 };
export function uvBurnMinutes(uv, skinType = 3) {
  if (!Number.isFinite(uv) || uv <= 0 || !MED[skinType]) return null;
  // UV index 1 ≈ 25 mW/m² erythemal irradiance.
  const seconds = MED[skinType] / (uv * 0.025);
  return Math.max(1, Math.round(seconds / 60));
}

/** Black-ice and fog driving risk from temp/dew-point/visibility/precip. */
export function roadRisks(current, hourly) {
  if (!current) return null;
  const next6 = (hourly || []).slice(0, 6);
  const temps = [current.temp, ...next6.map(h => h.temp)].filter(Number.isFinite);
  const minTemp = temps.length ? Math.min(...temps) : null;
  const wet = (Number.isFinite(current.precipitation) && current.precipitation > 0) ||
    next6.some(h => Number.isFinite(h.precipitation) && h.precipitation > 0);
  const dewSpread = Number.isFinite(current.dew_point)
    ? current.temp - current.dew_point : null;
  const code = current.weather?.[0]?.code;
  const freezingPrecip = [48, 56, 57, 66, 67].includes(code) ||
    next6.some(h => [48, 56, 57, 66, 67].includes(h.weather?.[0]?.code));
  const blackIce = freezingPrecip ? "High"
    : minTemp !== null && minTemp <= 1 && wet ? "High"
    : minTemp !== null && minTemp <= 2 && (wet || (dewSpread !== null && dewSpread <= 1.5)) ? "Moderate"
    : minTemp <= 3 ? "Low" : "Minimal";
  const vis = current.visibility;
  const fog = code === 45 || code === 48 ? (Number.isFinite(vis) && vis >= 4000 ? "Moderate" : "High")
    : Number.isFinite(vis) && vis < 1000 ? "High"
    : Number.isFinite(vis) && vis < 4000 ? "Moderate"
    : dewSpread !== null && dewSpread <= 1 && (current.humidity ?? 0) >= 95 ? "Moderate"
    : "Low";
  return { blackIce, fog, minTempNext6: Number.isFinite(minTemp) ? minTemp : null };
}

export function extraScores(weather) {
  if (!weather?.current) return [];
  const { current, hourly, daily } = weather;
  const feels = Number.isFinite(current.feels_like) ? current.feels_like : current.temp;
  const windKmh = (current.wind_speed ?? 0) * 3.6;
  const gustKmh = (current.wind_gusts ?? current.wind_speed ?? 0) * 3.6;
  const precipChance = Math.max(0, ...(hourly || []).slice(0, 6)
    .map(h => h.precipProbability ?? 0));
  const uv = current.uvi ?? 0;
  const snowDepthCm = Number.isFinite(current.snow_depth) ? current.snow_depth * 100 : null;
  const code = current.weather?.[0]?.code;
  const stormy = code === 95;
  const hail = code === 96 || code === 99;
  const freezing = [48, 56, 57, 66, 67].includes(code);
  const foggy = code === 45 || code === 48;
  const make = (name, icon, score, factors) => ({
    name, icon, score: clamp10(score),
    label: score >= 8 ? "Great" : score >= 6 ? "Good" : score >= 4 ? "Fair"
      : score >= 2 ? "Poor" : "Avoid",
    factors,
  });
  return [
    make("Drone flying", "fa-helicopter",
      10 - Math.max(0, windKmh - 15) / 4 - Math.max(0, gustKmh - 30) / 6
        - precipChance / 12 - (hail || stormy ? 8 : freezing ? 6 : foggy ? 4 : 0)
        - (Number.isFinite(current.visibility) && current.visibility < 3000 ? 3 : 0),
      [`Wind ${Math.round(windKmh)} km/h, gusts ${Math.round(gustKmh)}`,
        precipChance >= 20 ? `${Math.round(precipChance)}% precip chance` : "Dry",
        ...(hail ? ["Hail — do not fly"] : stormy ? ["Thunderstorm — do not fly"] : freezing ? ["Freezing precipitation — icing risk"] : foggy ? ["Fog — low visibility"] : [])]),
    make("Ski / snow", "fa-person-skiing",
      (snowDepthCm === null ? 3 : Math.min(6, snowDepthCm / 8))
        + (feels <= -2 && feels >= -18 ? 3 : feels < -25 ? -2 : 0)
        - Math.max(0, gustKmh - 45) / 10,
      [snowDepthCm === null ? "Snow depth unknown" : `Snow depth ~${Math.round(snowDepthCm)} cm`,
        `Feels ${Math.round(feels)}°C`]),
    make("Beach", "fa-umbrella-beach",
      10 - Math.max(0, 22 - feels) / 2.5 - Math.max(0, feels - 33)
        - precipChance / 12 - Math.max(0, windKmh - 25) / 6 - (uv >= 9 ? 2 : 0)
        - (hail || stormy ? 8 : freezing ? 6 : 0),
      [`Feels ${Math.round(feels)}°C`, uv >= 3 ? `UV ${uv.toFixed(0)}` : "Low UV",
        precipChance >= 20 ? `${Math.round(precipChance)}% precip chance` : "Dry"]),
    make("Fishing", "fa-fish",
      8 - precipChance / 18 - Math.max(0, windKmh - 25) / 7
        - (hail || stormy ? 8 : freezing ? 4 : 0)
        + (Number.isFinite(current.pressure_trend) && current.pressure_trend < -1 ? 1 : 0),
      [`Wind ${Math.round(windKmh)} km/h`,
        Number.isFinite(current.pressure_trend)
          ? `Pressure ${current.pressure_trend > 0 ? "rising" : current.pressure_trend < 0 ? "falling" : "steady"}`
          : "Pressure trend unknown"]),
  ];
}

/** Hydration / cold-exposure guidance lines from feels-like + UV. */
export function exposureGuidance(current) {
  if (!current) return [];
  const feels = Number.isFinite(current.feels_like) ? current.feels_like : current.temp;
  const lines = [];
  if (feels >= 30) lines.push("Heat: drink water regularly (~500 ml/hour outdoors), shade breaks, watch for dizziness.");
  else if (feels >= 24) lines.push("Warm: carry water; ~250–500 ml/hour if active outdoors.");
  if ((current.uvi ?? 0) >= 6) lines.push("UV is high: sunscreen, hat, and reapply after sweating/swimming.");
  if (feels <= -20) lines.push("Extreme cold: exposed skin can frostbite in minutes — cover up, limit time out.");
  else if (feels <= -10) lines.push("Very cold: layers, hat and gloves; take warming breaks.");
  else if (feels <= 0) lines.push("Freezing: warm layers; watch for icy surfaces.");
  const code = current.weather?.[0]?.code;
  if (code === 96 || code === 99) lines.push("Hail: stay indoors away from windows until the storm passes.");
  else if (code === 95) lines.push("Thunderstorm: stay indoors, away from open water and tall trees.");
  else if ([48, 56, 57, 66, 67].includes(code)) lines.push("Freezing precipitation: ice on surfaces — grippy footwear, extra travel time.");
  else if (code === 45) lines.push("Fog: slow down and use lights when driving or cycling.");
  if (!lines.length) lines.push("No special heat/cold precautions beyond normal clothing and water.");
  return lines;
}

/**
 * Sun azimuth/elevation (NOAA approximation) + shadow length of a
 * vertical object of given height. Azimuth degrees clockwise from north.
 */
export function sunPosition(timestampSeconds, lat, lon) {
  if (![timestampSeconds, lat, lon].every(Number.isFinite)) return null;
  const rad = Math.PI / 180;
  const date = new Date(timestampSeconds * 1000);
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((date - start) / 86400000);
  const hourUtc = date.getUTCHours() + date.getUTCMinutes() / 60;
  const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (hourUtc - 12) / 24);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma)
    - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma)
    - 0.040849 * Math.sin(2 * gamma));
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const timeOffset = eqTime + 4 * lon;
  const trueSolarTime = ((hourUtc * 60 + timeOffset) % 1440 + 1440) % 1440;
  const hourAngle = (trueSolarTime / 4 - 180) * rad;
  const latRad = lat * rad;
  const cosZenith = Math.sin(latRad) * Math.sin(decl)
    + Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngle);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)));
  const elevation = 90 - zenith / rad;
  const azimuth = ((Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(latRad) - Math.tan(decl) * Math.cos(latRad),
  ) / rad) + 180 + 360) % 360;
  return {
    elevation: Math.round(elevation * 10) / 10,
    azimuth: Math.round(azimuth),
    shadowPerMeter: elevation > 0
      ? Math.round((1 / Math.tan(elevation * rad)) * 100) / 100 : null,
  };
}

/** Rough aurora visibility from Kp + latitude (labeled approximate). */
export function auroraChance(kp, lat) {
  if (!Number.isFinite(kp) || !Number.isFinite(lat)) return null;
  // Auroral oval equatorward edge ~66° at Kp 0, moving ~3° equatorward
  // per Kp step (Kp 5 ≈ 51°, Kp 7 ≈ 45°, Kp 9 ≈ 39°; very rough,
  // geographic latitude used instead of magnetic).
  const edgeLat = 66 - kp * 3;
  const margin = Math.abs(lat) - edgeLat;
  const label = margin >= 3 ? "Likely overhead if dark and clear"
    : margin >= 0 ? "Possible overhead / high in the sky"
    : margin >= -5 ? "Possible low on the northern horizon"
    : "Unlikely at this latitude tonight";
  return { label, edgeLat: Math.round(edgeLat * 10) / 10 };
}

/** Percentiles across ensemble members for each timestamp. */
export function ensembleBand(hourly) {
  if (!hourly?.time?.length) return null;
  const memberKeys = Object.keys(hourly)
    .filter(k => k.startsWith("temperature_2m_member"));
  if (memberKeys.length < 3) return null;
  const pct = (sorted, q) => sorted[Math.min(sorted.length - 1,
    Math.max(0, Math.floor(q * sorted.length)))];
  return hourly.time.map((dt, i) => {
    const values = memberKeys.map(k => hourly[k][i]).filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (values.length < 3) return null;
    return { dt, p10: pct(values, 0.1), p50: pct(values, 0.5), p90: pct(values, 0.9),
      members: values.length };
  }).filter(Boolean);
}

/** Model agreement: spread of model temps at each hour + mean spread. */
export function modelAgreement(models) {
  // models: [{name, temps: [...]}] aligned by index
  const valid = (models || []).filter(m => m.temps?.some(Number.isFinite));
  if (valid.length < 2) return null;
  const length = Math.min(...valid.map(m => m.temps.length));
  const spreads = [];
  for (let i = 0; i < length; i += 1) {
    const values = valid.map(m => m.temps[i]).filter(Number.isFinite);
    if (values.length >= 2) spreads.push(Math.max(...values) - Math.min(...values));
  }
  if (!spreads.length) return null;
  const meanSpread = spreads.reduce((a, b) => a + b, 0) / spreads.length;
  return {
    meanSpread: Math.round(meanSpread * 10) / 10,
    maxSpread: Math.round(Math.max(...spreads) * 10) / 10,
    label: meanSpread <= 1.5 ? "Models agree well"
      : meanSpread <= 3 ? "Moderate model agreement"
      : "Models disagree — treat details with caution",
  };
}
