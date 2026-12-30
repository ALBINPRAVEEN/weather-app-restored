// Activity scores derived transparently from real forecast values.
// Scores are coarse 0–10 guides, not precise measurements: each comes
// with the factors that produced it so the reasoning is visible.

function clampScore(value) {
  return Math.max(0, Math.min(10, Math.round(value)));
}

function label(score) {
  if (score >= 8) return "Great";
  if (score >= 6) return "Good";
  if (score >= 4) return "Fair";
  if (score >= 2) return "Poor";
  return "Avoid";
}

export function activityScores(weather) {
  if (!weather?.current) return [];
  const { current, hourly } = weather;
  const next3 = (hourly || []).slice(0, 3);
  const feels = Number.isFinite(current.feels_like) ? current.feels_like : current.temp;
  const precipChance = Math.max(0, ...next3.map(h => h.precipProbability ?? 0),
    Number.isFinite(current.precipitation) && current.precipitation > 0 ? 90 : 0);
  const gustsKmh = Number.isFinite(current.wind_gusts) ? current.wind_gusts * 3.6 : 0;
  const windKmh = Number.isFinite(current.wind_speed) ? current.wind_speed * 3.6 : 0;
  const uv = Number.isFinite(current.uvi) ? current.uvi : 0;
  const visibilityKm = Number.isFinite(current.visibility) ? current.visibility / 1000 : null;
  const code = current.weather?.[0]?.code;
  const stormy = Number.isFinite(code) && code >= 95;
  const snowy = /snow/.test(current.weather?.[0]?.description || "");

  const tempPenalty = ideal => {
    const [lo, hi] = ideal;
    if (feels >= lo && feels <= hi) return 0;
    const distance = feels < lo ? lo - feels : feels - hi;
    return Math.min(6, distance / 4);
  };

  function make(name, icon, base, factors) {
    const score = clampScore(base);
    return { name, icon, score, label: label(score), factors };
  }

  const rainFactor = precipChance >= 50
    ? `${Math.round(precipChance)}% precipitation chance in the next 3h`
    : precipChance >= 20 ? `${Math.round(precipChance)}% precipitation chance` : "Dry next 3h";
  const windFactor = gustsKmh >= 40
    ? `Gusts ${Math.round(gustsKmh)} km/h`
    : `Wind ${Math.round(windKmh)} km/h`;
  const tempFactor = `Feels ${Math.round(feels)}°C`;

  return [
    make("Running", "fa-person-running",
      10 - tempPenalty([2, 18]) - precipChance / 18 - Math.max(0, gustsKmh - 30) / 15
        - (stormy ? 6 : 0) - (uv >= 8 ? 1.5 : 0),
      [tempFactor, rainFactor, ...(uv >= 6 ? [`UV ${uv.toFixed(0)}`] : [])]),
    make("Cycling", "fa-bicycle",
      10 - tempPenalty([6, 24]) - precipChance / 15 - Math.max(0, windKmh - 15) / 8
        - Math.max(0, gustsKmh - 35) / 12 - (stormy ? 6 : 0) - (snowy ? 4 : 0),
      [tempFactor, windFactor, rainFactor]),
    make("Driving", "fa-car",
      10 - precipChance / 22 - (visibilityKm !== null && visibilityKm < 2 ? 4 : visibilityKm !== null && visibilityKm < 5 ? 2 : 0)
        - (snowy ? 3 : 0) - (stormy ? 3 : 0) - Math.max(0, gustsKmh - 50) / 15,
      [rainFactor,
        visibilityKm !== null ? `Visibility ${visibilityKm >= 10 ? Math.round(visibilityKm) : visibilityKm.toFixed(1)} km` : "Visibility unknown",
        ...(snowy ? ["Snow falling"] : [])]),
    make("Outdoors", "fa-tree",
      10 - tempPenalty([12, 26]) - precipChance / 16 - (uv >= 8 ? 2 : uv >= 6 ? 1 : 0)
        - (stormy ? 6 : 0),
      [tempFactor, rainFactor, ...(uv >= 3 ? [`UV ${uv.toFixed(0)}`] : ["Low UV"])]),
  ];
}
