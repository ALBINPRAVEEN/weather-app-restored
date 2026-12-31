import { useEffect, useMemo, useRef, useState } from "react";
import { getRadarFrames } from "../services/weatherApi.js";
import { lonLatToTileFraction, baseTileUrl, BASEMAP_ATTRIBUTION, radarTileUrl, satelliteTileUrl } from "../utils/radar.js";
import { formatLocalTime } from "../utils/formatWeather.js";
import { t } from "../utils/i18n.js";

// Animated precipitation radar: RainViewer frames over Esri World
// Gray Canvas base tiles (light/dark + labels), custom-rendered (no
// map library). OSM volunteer tiles block app use with 403 tiles, so
// they are not used. Failed tiles hide cleanly — never a wall of
// error images — with a note if the base map is unavailable.
const TILE = 256;
const GRID = 5; // 5x5 tiles covers wide cards at any zoom

export default function RadarMap({ location, timezone, lang, animations, isDark = false }) {
  const [radar, setRadar] = useState(null);
  const [failed, setFailed] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(7);
  const [layer, setLayer] = useState("radar");
  const [failedTiles, setFailedTiles] = useState(() => new Set());
  const markFailed = key => setFailedTiles(prev =>
    prev.has(key) ? prev : new Set(prev).add(key));
  useEffect(() => { setFailedTiles(new Set()); }, [zoom, isDark, location?.lat, location?.lon]);
  const reducedMotion = useRef(
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const controller = new AbortController();
    getRadarFrames(controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        if (data) {
          setRadar(data);
          setFrameIndex(data.frames.length - 1);
          // Autoplay only when motion is welcome.
          setPlaying(animations && !reducedMotion.current);
        } else setFailed(true);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
    // Fetch once; frames are global, location only recenters tiles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeFrames = radar
    ? (layer === "satellite" && radar.satellite?.length ? radar.satellite : radar.frames)
    : [];
  useEffect(() => {
    if (!playing || !activeFrames.length) return undefined;
    const timer = setInterval(
      () => setFrameIndex(i => (i + 1) % activeFrames.length), 700);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, radar, layer]);

  const tiles = useMemo(() => {
    if (!location) return [];
    const frac = lonLatToTileFraction(location.lon, location.lat, zoom);
    const cx = Math.floor(frac.x);
    const cy = Math.floor(frac.y);
    const half = Math.floor(GRID / 2);
    const list = [];
    for (let dy = -half; dy <= half; dy += 1) {
      for (let dx = -half; dx <= half; dx += 1) {
        list.push({ tx: cx + dx, ty: cy + dy, dx, dy });
      }
    }
    return { list, offsetX: (cx + 0.5 - frac.x) * TILE, offsetY: (cy + 0.5 - frac.y) * TILE };
  }, [location, zoom]);

  if (failed) {
    return (
      <section className="radar-card" aria-label={t(lang, "radar")}>
        <h3>{t(lang, "radar")}</h3>
        <p className="forecast-unavailable">
          Radar is unavailable right now — the forecast above still works.
        </p>
      </section>
    );
  }
  if (!radar || !location) {
    return (
      <section className="radar-card" aria-label={t(lang, "radar")}>
        <h3>{t(lang, "radar")}</h3>
        <p role="status" className="forecast-unavailable">Loading radar…</p>
      </section>
    );
  }

  const frame = activeFrames[Math.min(frameIndex, activeFrames.length - 1)];
  const frameLabel = `${formatLocalTime(frame.time, timezone)}${frame.forecast ? " (forecast)" : ""}`;

  return (
    <section className="radar-card" aria-label={t(lang, "radar")}>
      <div className="chart-head">
        <h3>{t(lang, "radar")}</h3>
        <span className="radar-time" role="status">{frameLabel}</span>
      </div>
      <div className="radar-map" role="img"
        aria-label={`Precipitation radar centered on ${location.name}, frame ${frameLabel}`}>
        <div className="radar-tiles"
          style={{ transform: `translate(calc(-50% + ${tiles.offsetX}px), calc(-50% + ${tiles.offsetY}px))` }}>
          {tiles.list.map(({ tx, ty, dx, dy }) => {
            const base = baseTileUrl(zoom, tx, ty, { dark: isDark });
            const labels = baseTileUrl(zoom, tx, ty, { dark: isDark, labels: true });
            const overlay = layer === "satellite"
              ? satelliteTileUrl(radar.host, frame.path, zoom, tx, ty)
              : radarTileUrl(radar.host, frame.path, zoom, tx, ty);
            const style = {
              left: `${(dx + Math.floor(GRID / 2)) * TILE}px`,
              top: `${(dy + Math.floor(GRID / 2)) * TILE}px`,
            };
            const baseKey = `base:${zoom}:${tx},${ty}:${isDark}`;
            const labelKey = `labels:${zoom}:${tx},${ty}:${isDark}`;
            const overlayKey = `overlay:${frame.path}:${zoom}:${tx},${ty}`;
            return (
              <span key={`${tx},${ty}`}>
                {base && !failedTiles.has(baseKey) &&
                  <img className="radar-tile" style={style} src={base} alt="" draggable="false"
                    loading="lazy" onError={() => markFailed(baseKey)} />}
                {overlay && !failedTiles.has(overlayKey) &&
                  <img className="radar-tile radar-overlay" style={style} src={overlay} alt=""
                    draggable="false" onError={() => markFailed(overlayKey)} />}
                {labels && !failedTiles.has(labelKey) &&
                  <img className="radar-tile radar-labels" style={style} src={labels} alt=""
                    draggable="false" loading="lazy" onError={() => markFailed(labelKey)} />}
              </span>
            );
          })}
        </div>
        <span className="radar-marker" aria-hidden="true">
          <i className="fa-solid fa-location-dot" />
        </span>
        <div className="radar-zoom">
          <button type="button" aria-label="Zoom in" disabled={zoom >= 10}
            onClick={() => setZoom(z => Math.min(10, z + 1))}>+</button>
          <button type="button" aria-label="Zoom out" disabled={zoom <= 5}
            onClick={() => setZoom(z => Math.max(5, z - 1))}>−</button>
        </div>
        {[...failedTiles].filter(k => k.startsWith("base:")).length >= 5 && (
          <p className="radar-basemap-note" role="status">
            Base map unavailable right now — radar overlay still shown.
          </p>
        )}
        <p className="radar-attribution">
          Radar © <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>
          {" · "}{BASEMAP_ATTRIBUTION}
        </p>
      </div>
      <div className="chart-tabs" role="group" aria-label="Radar layer">
        <button type="button" aria-pressed={layer === "radar"}
          className={layer === "radar" ? "active" : ""}
          onClick={() => { setLayer("radar"); setFrameIndex(radar.frames.length - 1); }}>
          Precipitation
        </button>
        <button type="button" aria-pressed={layer === "satellite"}
          className={layer === "satellite" ? "active" : ""}
          disabled={!radar.satellite?.length}
          title={radar.satellite?.length ? "Satellite infrared" : "Satellite layer unavailable right now"}
          onClick={() => { setLayer("satellite"); setFrameIndex(radar.satellite.length - 1); }}>
          Satellite{radar.satellite?.length ? "" : " (unavailable)"}
        </button>
      </div>
      <div className="radar-controls">
        <button type="button" className="pill-button"
          aria-label={playing ? t(lang, "pause") : t(lang, "play")}
          aria-pressed={playing}
          onClick={() => setPlaying(p => !p)}>
          <i className={`fa-solid ${playing ? "fa-pause" : "fa-play"}`} aria-hidden="true" />
        </button>
        <input type="range" min={0} max={activeFrames.length - 1} step={1}
          value={frameIndex} aria-label="Radar frame time"
          onChange={e => { setPlaying(false); setFrameIndex(Number(e.target.value)); }} />
        <span className="radar-frame-count">{frameIndex + 1}/{activeFrames.length}</span>
      </div>
    </section>
  );
}
