// Deep links: the current view lives in the URL (?lat&lon&name&unit&
// theme&lang) so it can be shared/bookmarked; ?embed=1 renders a compact
// widget for embedding elsewhere. Parsing is strict — bad params are
// ignored rather than breaking the app.

export const THEMES = ["auto", "light", "dark", "amoled"];
export const LANGS = ["en", "fr", "ml"];

export function parseDeepLink(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  const name = (params.get("name") || "").trim().slice(0, 80);
  const region = (params.get("region") || "").trim().slice(0, 80);
  const countryName = (params.get("countryName") || "").trim().slice(0, 80);
  const location = name && params.has("lat") && params.has("lon") &&
      Number.isFinite(lat) && Math.abs(lat) <= 90 &&
      Number.isFinite(lon) && Math.abs(lon) <= 180
    ? { name, country: (params.get("country") || "").trim().slice(0, 8), lat, lon,
        ...(region ? { region } : {}), ...(countryName ? { countryName } : {}) }
    : null;
  return {
    location,
    unit: ["C", "F"].includes(params.get("unit")) ? params.get("unit") : null,
    theme: THEMES.includes(params.get("theme")) ? params.get("theme") : null,
    lang: LANGS.includes(params.get("lang")) ? params.get("lang") : null,
    embed: params.get("embed") === "1",
    view: ["simple", "all"].includes(params.get("view")) ? params.get("view") : null,
  };
}

export function buildDeepLink(baseUrl, { location, unit, theme, lang, embed = false, view }) {
  const url = new URL(baseUrl);
  url.searchParams.delete("kiosk");
  if (!location) {
    url.searchParams.delete("lat"); url.searchParams.delete("lon");
    url.searchParams.delete("name"); url.searchParams.delete("country");
    url.searchParams.delete("region"); url.searchParams.delete("countryName");
  }
  if (location && Number.isFinite(location.lat) && Number.isFinite(location.lon)) {
    url.searchParams.set("lat", location.lat.toFixed(4));
    url.searchParams.set("lon", location.lon.toFixed(4));
    url.searchParams.set("name", location.name || "");
    if (location.country) url.searchParams.set("country", location.country);
    else url.searchParams.delete("country");
    if (location.region) url.searchParams.set("region", location.region);
    else url.searchParams.delete("region");
    if (location.countryName) url.searchParams.set("countryName", location.countryName);
    else url.searchParams.delete("countryName");
  }
  if (unit) url.searchParams.set("unit", unit);
  if (theme) url.searchParams.set("theme", theme);
  if (lang) url.searchParams.set("lang", lang);
  if (view) url.searchParams.set("view", view);
  if (embed) url.searchParams.set("embed", "1");
  else url.searchParams.delete("embed");
  return url.toString();
}

export function embedCode(baseUrl, view) {
  const src = buildDeepLink(baseUrl, { ...view, embed: true });
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const title = view.location?.name ? `Weather in ${view.location.name}` : "Weather";
  return `<iframe src="${esc(src)}" title="${esc(title)}" width="360" height="480" ` +
    `style="border:0;border-radius:16px" loading="lazy"></iframe>`;
}
