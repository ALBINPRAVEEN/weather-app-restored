// Approximate moon phase from the synodic month, anchored on the known
// new moon of 2000-01-06 18:14 UTC. Labeled approximate in the UI —
// good to about a day, which is all a phase name needs.

const SYNODIC_DAYS = 29.53058867;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 86400000;

const PHASES = [
  "New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
  "Full moon", "Waning gibbous", "Last quarter", "Waning crescent",
];

export function moonPhase(timestampSeconds) {
  if (!Number.isFinite(timestampSeconds)) return null;
  const days = timestampSeconds / 86400 - KNOWN_NEW_MOON;
  const age = ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
  const fraction = age / SYNODIC_DAYS; // 0 new, 0.5 full
  const illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
  const index = Math.floor(((fraction * 8) + 0.5)) % 8;
  return {
    name: PHASES[index],
    illumination: Math.round(illumination * 100),
    ageDays: Math.round(age * 10) / 10,
    waxing: fraction < 0.5,
    fraction,
  };
}

/**
 * Golden hour approximated as the hour after sunrise and the hour before
 * sunset (the real window varies with latitude/season; labeled approx).
 */
export function goldenHours(sunrise, sunset) {
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset) ||
      sunset <= sunrise || sunset - sunrise >= 86340) return null;
  return {
    morning: { start: sunrise, end: sunrise + 3600 },
    evening: { start: sunset - 3600, end: sunset },
  };
}
