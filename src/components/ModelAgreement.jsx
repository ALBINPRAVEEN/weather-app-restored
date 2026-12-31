import { modelAgreement } from "../utils/derived.js";
import { convertTemperature, formatLocalTime } from "../utils/formatWeather.js";

// Multi-model comparison (Best match / GEM Canada / GFS / ECMWF / ICON)
// + GFS ensemble uncertainty band. Real model output, agreement labeled
// from the actual spread — disagreement is shown, not hidden.
// Curated palette family (same hues as accent presets, matched saturation).
const COLORS = ["#1f6fd0", "#c23a63", "#23734a", "#b95a1f", "#6d4fc4"];
const COLORS_CB = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7"];
const W = 720, H = 200, PAD = { top: 18, right: 16, bottom: 30, left: 16 };

function scale(values) {
  if (!values.length) return { lo: 0, hi: 4 };
  const min = Math.min(...values), max = Math.max(...values);
  const span = Math.max(4, max - min);
  return { lo: min - span * 0.15, hi: max + span * 0.2 };
}

export default function ModelAgreement({ weather, unit, colorblind = false }) {
  const models = weather.extras?.models;
  const ensemble = weather.extras?.ensemble;
  if (!models && !ensemble) return null;
  const agreement = models ? modelAgreement(models) : null;

  let modelChart = null;
  if (models) {
    const allTemps = models.flatMap(m => m.temps
      .map(v => convertTemperature(v, unit)).filter(Number.isFinite));
    const { lo, hi } = scale(allTemps);
    const n = models[0].temps.length;
    const x = i => PAD.left + (n > 1 ? i / (n - 1) : 0.5) * (W - PAD.left - PAD.right);
    const y = v => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
    modelChart = (
      <>
        <svg viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={`Model temperature comparison next 48 hours. ${agreement?.label || ""}, mean spread ${Number.isFinite(agreement?.meanSpread) ? agreement.meanSpread : "unknown"} degrees.`}>
          {models.map((model, mi) => {
            const pts = model.temps.map((v, i) => {
              const c = convertTemperature(v, unit);
              return Number.isFinite(c) ? `${x(i).toFixed(1)},${y(c).toFixed(1)}` : null;
            }).filter(Boolean);
            return <polyline key={model.id} points={pts.join(" ")} fill="none"
              stroke={(colorblind ? COLORS_CB : COLORS)[mi % COLORS.length]} strokeWidth={model.id === "best_match" ? 3 : 1.8}
              opacity={model.id === "best_match" ? 1 : 0.75} />;
          })}
          {[0, 12, 24, 36, 47].filter(i => i < n).map(i => (
            <text key={i} className="chart-axis" x={x(i)} y={H - 10} textAnchor="middle">
              {formatLocalTime(models[0].times[i], weather.timezone).replace(":00 ", " ")}
            </text>
          ))}
        </svg>
        <div className="model-legend">
          {models.map((model, mi) => (
            <span key={model.id}>
              <i style={{ background: (colorblind ? COLORS_CB : COLORS)[mi % COLORS.length] }} aria-hidden="true" />
              {model.name}
              {Number.isFinite(model.temps[0]) &&
                ` ${Math.round(convertTemperature(model.temps[0], unit))}°${unit}`}
            </span>
          ))}
        </div>
        {agreement && (
          <p className="h-sub">
            {agreement.label} — mean spread {agreement.meanSpread}°C,
            max {agreement.maxSpread}°C over 48h.
          </p>
        )}
      </>
    );
  }

  let ensembleChart = null;
  if (ensemble?.length > 1) {
    const values = ensemble.flatMap(b => [b.p10, b.p90]
      .map(v => convertTemperature(v, unit)));
    const { lo, hi } = scale(values);
    const n = ensemble.length;
    const x = i => PAD.left + (i / (n - 1)) * (W - PAD.left - PAD.right);
    const y = v => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
    const bandTop = ensemble.map((b, i) => `${x(i).toFixed(1)},${y(convertTemperature(b.p90, unit)).toFixed(1)}`);
    const bandBottom = ensemble.map((b, i) => `${x(i).toFixed(1)},${y(convertTemperature(b.p10, unit)).toFixed(1)}`).reverse();
    const median = ensemble.map((b, i) =>
      `${x(i).toFixed(1)},${y(convertTemperature(b.p50, unit)).toFixed(1)}`).join(" ");
    const width24 = ensemble[23]
      ? Math.round((ensemble[23].p90 - ensemble[23].p10) * 10) / 10 : null;
    ensembleChart = (
      <>
        <h4 className="model-subtitle">
          Ensemble uncertainty (GFS, {ensemble[0].members} members)
        </h4>
        <svg viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={`Ensemble temperature band, 10th to 90th percentile, next 48 hours${width24 ? `, spread ${width24} degrees in 24 hours` : ""}.`}>
          <polygon points={[...bandTop, ...bandBottom].join(" ")} className="ensemble-band" />
          <polyline points={median} fill="none" className="chart-line" />
          {[0, 12, 24, 36, 47].filter(i => i < n).map(i => (
            <text key={i} className="chart-axis" x={x(i)} y={H - 10} textAnchor="middle">
              {formatLocalTime(ensemble[i].dt, weather.timezone).replace(":00 ", " ")}
            </text>
          ))}
        </svg>
        <p className="h-sub">
          Shaded band = middle 80% of ensemble members; line = median.
          {width24 !== null && ` Spread in 24h: ${width24}°C — ${width24 <= 2 ? "high confidence" : width24 <= 4 ? "moderate confidence" : "low confidence, plan flexibly"}.`}
        </p>
      </>
    );
  }

  return (
    <section className="hourly-chart-card" aria-label="Forecast model comparison">
      <div className="chart-head"><h3>Forecast models</h3></div>
      {modelChart}
      {ensembleChart}
    </section>
  );
}
