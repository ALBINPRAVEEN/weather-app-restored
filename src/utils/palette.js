// One cohesive palette: accent presets are curated hues at matched
// saturation/lightness (all pass 4.5:1 with white text); everything
// else derives from --accent or the neutral sky family. Semantic
// scales (UV/AQI/temp) stay meaning-colored but harmonized in CSS.
export const ACCENT_PRESETS = [
  { name: "Sky blue", value: "#1f6fd0" },
  { name: "Teal", value: "#0b7a79" },
  { name: "Violet", value: "#6d4fc4" },
  { name: "Sunset", value: "#b95a1f" },
  { name: "Rose", value: "#c23a63" },
  { name: "Forest", value: "#23734a" },
  { name: "Slate", value: "#4f6072" },
];

// Pre-palette preset values migrate to their curated replacements.
const LEGACY_ACCENTS = {
  "#287ce0": "#1f6fd0", "#0e9594": "#0b7a79", "#7c5cd6": "#6d4fc4",
  "#e06a28": "#b95a1f", "#d64570": "#c23a63", "#2e8b57": "#23734a",
  "#5a6b7d": "#4f6072",
};

export function normalizeAccent(value) {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value))
    return ACCENT_PRESETS[0].value;
  return LEGACY_ACCENTS[value.toLowerCase()] || value.toLowerCase();
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channel = v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colors. */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Readable text color on top of an accent (custom colors included). */
export function onAccentColor(accent) {
  return contrastRatio(accent, "#ffffff") >= contrastRatio(accent, "#14202e")
    ? "#ffffff" : "#14202e";
}
