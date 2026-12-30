// Decorative animated sky behind the current-weather column.
// Purely visual (aria-hidden); all motion is disabled in CSS under
// prefers-reduced-motion. Particle positions are deterministic so the
// layer doesn't reshuffle on every render. Every condition family has
// its own layer: clear (sun/stars), cloud, fog banks, drizzle (fine
// drops), rain, freezing (icy pellets + flakes), snow, storm (rain +
// cloud + subtle flash), hail (bouncing pellets + cloud + flash).

function particles(count, seed) {
  return Array.from({ length: count }, (_, i) => {
    const x = ((i * 37 + seed * 13) % 100);
    const delay = -(((i * 17 + seed * 7) % 40) / 10);
    const duration = 0.9 + ((i * 11 + seed) % 10) / 12;
    const size = 0.6 + ((i * 7 + seed) % 10) / 14;
    return { left: `${x}%`, animationDelay: `${delay}s`, animationDuration: `${duration}s`, transform: `scale(${size})` };
  });
}

export default function SkyLayer({ kind, isDark }) {
  if (!kind) return null;
  return (
    <div className={`sky-layer sky-${kind}${isDark ? " sky-night" : ""}`} aria-hidden="true">
      {(kind === "rain" || kind === "storm") && particles(36, 3).map((style, i) => (
        <span key={i} className="sky-drop" style={style} />
      ))}
      {kind === "drizzle" && particles(22, 4).map((style, i) => (
        <span key={i} className="sky-drop sky-drop-fine"
          style={{ ...style, animationDuration: `${parseFloat(style.animationDuration) * 1.8}s` }} />
      ))}
      {kind === "freezing" && particles(26, 6).map((style, i) => (
        <span key={i} className={i % 2 ? "sky-pellet" : "sky-flake"}
          style={{ ...style, animationDuration: `${parseFloat(style.animationDuration) * 2.2}s` }} />
      ))}
      {kind === "hail" && particles(30, 7).map((style, i) => (
        <span key={i} className="sky-pellet" style={style} />
      ))}
      {kind === "snow" && particles(30, 5).map((style, i) => (
        <span key={i} className="sky-flake" style={{ ...style, animationDuration: `${parseFloat(style.animationDuration) * 6}s` }} />
      ))}
      {isDark && (kind === "clear" || kind === "cloud") && particles(42, 9).map((style, i) => (
        <span key={i} className="sky-star" style={{ left: style.left, top: `${(i * 29) % 70}%`, animationDelay: style.animationDelay }} />
      ))}
      {(kind === "cloud" || kind === "fog" || kind === "storm" || kind === "hail" ||
        kind === "drizzle" || kind === "freezing") && (
        <>
          <span className="sky-cloud cloud-a" />
          <span className="sky-cloud cloud-b" />
          <span className="sky-cloud cloud-c" />
        </>
      )}
      {kind === "fog" && (
        <>
          <span className="sky-fog-bank fog-a" />
          <span className="sky-fog-bank fog-b" />
        </>
      )}
      {(kind === "storm" || kind === "hail") && <span className="sky-flash" />}
      {kind === "clear" && !isDark && <span className="sky-sun-glow" />}
    </div>
  );
}
