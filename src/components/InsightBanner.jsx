import { buildInsights } from "../utils/insights.js";

export default function InsightBanner({ weather, unit, windUnit }) {
  const insights = buildInsights(weather, { unit, windUnit });
  if (!insights) return null;
  return (
    <section className="insight-banner" aria-label="Today at a glance">
      <div className="insight-head">
        <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
        <h2>Today at a glance</h2>
      </div>
      <p className="insight-headline">{insights.headline}</p>
      {insights.lines.length > 0 && (
        <ul className="insight-lines">
          {insights.lines.map(line => <li key={line}>{line}</li>)}
        </ul>
      )}
      <p className="insight-note">Forecast insight from Open-Meteo data — not an official weather alert.</p>
    </section>
  );
}
