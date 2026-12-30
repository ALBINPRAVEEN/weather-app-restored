import { activityScores } from "../utils/scores.js";

// Coarse, transparent activity guides — every score lists its factors.
export default function ActivityScores({ weather }) {
  const scores = activityScores(weather);
  if (!scores.length) return null;
  return (
    <div className="activity-grid">
      {scores.map(({ name, icon, score, label, factors }) => (
        <article key={name} className="activity-card">
          <h3><i className={`fa-solid ${icon}`} aria-hidden="true" /> {name}</h3>
          <div className="activity-score">
            <strong>{score}</strong><span>/10 · {label}</span>
          </div>
          <div className="gauge" role="img" aria-label={`${name} score ${score} out of 10, ${label}`}>
            <span style={{ width: `${score * 10}%` }} />
          </div>
          <p className="h-sub">{factors.join(" · ")}</p>
        </article>
      ))}
    </div>
  );
}
