import { useEffect, useMemo, useRef, useState } from "react";
import { getRadarFrames } from "../services/weatherApi.js";
import {
  baseTileUrl, BASEMAP_ATTRIBUTION, radarTileUrl, tileGrid,
  satelliteSourceFor, gibsSatelliteTileUrl, SATELLITE_ATTRIBUTION,
} from "../utils/radar.js";
import { formatLocalTime } from "../utils/formatWeather.js";
import { t } from "../utils/i18n.js";

// Animated precipitation radar (RainViewer) and satellite (NASA
// GIBS: GOES-East GeoColor hourly over the Americas, VIIRS daily
// true-color elsewhere — RainViewer's satellite feed has no frames).
// Base map: Esri World Gray Canvas. Tiles are gridded to the actual
// container size so the map always fills its card at any width.
// Failed tiles hide cleanly — never a wall of error images.
const TILE = 256;

export default function RadarMap({ location, timezone, lang, animations, isDark = false }) {
  const [radar, setRadar] = useState(null);
  const [failed, setFailed] = useState(false);
  const [radarIndex, setRadarIndex] = useState(0);
  const [satIndex, setSatIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(7);
  const [layer, setLayer] = useState("radar");
  const [size, setSize] = useState({ width: 1280, height: 340 });
  const mapRef = useRef(null);
  const [failedTiles, setFailedTiles] = useState(() => new Set());
  const markFailed = key => setFailedTiles(prev =>
    prev.has(key) ? prev : new Set(prev).add(key));
  useEffect(() => { setFailedTiles(new Set()); },
    [zoom, isDark, layer, location?.lat, location?.lon]);
  const reducedMotion = useRef(
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  // Measure the real card size (and on every resize) so the tile
  // grid covers the full width — no blank strip on wide screens.
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setSize({ width: rect.width, height: rect.height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [radar, failed]);

  useEffect(() => {
    const controller = new AbortController();
    getRadarFrames(controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        if (data) {
          setRadar(data);
          setRadarIndex(data.frames.length - 1);
          setPlaying(animations && !reducedMotion.current);
        } else setFailed(true);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
    // Fetch once; frames are global, location only recenters tiles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const satellite = useMemo(
    () => satelliteSourceFor(location?.lon), [location?.lon]);
  useEffect(() => { setSatIndex(satellite.frames.length - 1); }, [satellite]);

  const activeFrames = layer === "satellite" ? satellite.frames : (radar?.frames || []);
  const frameIndex = layer === "satellite" ? satIndex : radarIndex;
  const setFrameIndex = layer === "satellite" ? setSatIndex : setRadarIndex;

  useEffect(() => {
    if (!playing || !activeFrames.length) return undefined;
    const timer = setInterval(
      () => setFrameIndex(i => (i + 1) % activeFrames.length),
      layer === "satellite" ? 900 : 700);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, layer, activeFrames.length]);

  const grids = useMemo(() => {
    if (!location) return null;
    const base = tileGrid({ ...size, lon: location.lon, lat: location.lat, zoom });
    // Satellite sources cap at zoom 7 (GOES) / 9 (VIIRS): render
    // their tiles scaled up so coverage still fills the card.
    const satZoom = Math.min(zoom, satellite.maxZoom);
    const satSize = TILE * 2 ** (zoom - satZoom);
    const sat = tileGrid({
      ...size, lon: location.lon, lat: location.lat,
      zoom: satZoom, tileSize: satSize,
    });
    return { base, sat, satZoom };
  }, [location, zoom, size, satellite]);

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
  if (!radar || !location || !grids) {
    return (
      <section className="radar-card" aria-label={t(lang, "radar")}>
        <h3>{t(lang, "radar")}</h3>
        <p role="status" className="forecast-unavailable">Loading radar…</p>
      </section>
    );
  }

  const frame = activeFrames[Math.min(frameIndex, activeFrames.length - 1)];
  const frameLabel = layer === "satellite"
    ? (satellite.kind === "goes"
      ? `Satellite ${formatLocalTime(frame.time, timezone)}`
      : `Satellite ${new Date(frame.time * 1000).toLocaleDateString("en",
          { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })} (daily imagery)`)
    : `${formatLocalTime(frame.time, timezone)}${frame.forecast ? " (forecast)" : ""}`;

  const tileImg = (key, src, tile, className) => src && !failedTiles.has(key) && (
    <img key={key} className={className} src={src} alt="" draggable="false"
      loading="lazy" onError={() => markFailed(key)}
      style={{
        left: `${tile.left}px`, top: `${tile.top}px`,
        width: `${tile.size}px`, height: `${tile.size}px`,
      }} />
  );

  const failedBase = [...failedTiles].filter(k => k.startsWith("base:")).length;
  const failedSat = [...failedTiles].filter(k => k.startsWith("sat:")).length;

  return (
    <section className="radar-card" aria-label={t(lang, "radar")}>
      <div className="chart-head">
        <h3>{layer === "satellite" ? "Satellite" : t(lang, "radar")}</h3>
        <span className="radar-time" role="status">{frameLabel}</span>
      </div>
      <div className="radar-map" ref={mapRef} role="img"
        aria-label={`${layer === "satellite" ? "Satellite imagery" : "Precipitation radar"} centered on ${location.name}, ${frameLabel}`}>
        <div className="radar-tiles">
          {layer === "radar" && grids.base.map(tile => {
            const base = baseTileUrl(zoom, tile.tx, tile.ty, { dark: isDark });
            const overlay = radarTileUrl(radar.host, frame.path, zoom, tile.tx, tile.ty);
            const labels = baseTileUrl(zoom, tile.tx, tile.ty, { dark: isDark, labels: true });
            return (
              <span key={`${tile.tx},${tile.ty}`}>
                {tileImg(`base:${zoom}:${tile.tx},${tile.ty}:${isDark}`, base, tile, "radar-tile")}
                {tileImg(`overlay:${frame.path}:${zoom}:${tile.tx},${tile.ty}`, overlay, tile, "radar-tile radar-overlay")}
                {tileImg(`labels:${zoom}:${tile.tx},${tile.ty}:${isDark}`, labels, tile, "radar-tile radar-labels")}
              </span>
            );
          })}
          {layer === "satellite" && (
            <>
              {grids.sat.map(tile => tileImg(
                `sat:${frame.stamp}:${grids.satZoom}:${tile.tx},${tile.ty}`,
                gibsSatelliteTileUrl(satellite, frame, grids.satZoom, tile.tx, tile.ty),
                tile, "radar-tile radar-satellite"))}
              {grids.base.map(tile => tileImg(
                `labels:${zoom}:${tile.tx},${tile.ty}:${isDark}`,
                baseTileUrl(zoom, tile.tx, tile.ty, { dark: isDark, labels: true }),
                tile, "radar-tile radar-labels"))}
            </>
          )}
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
        {layer === "radar" && failedBase >= 5 && (
          <p className="radar-basemap-note" role="status">
            Base map unavailable right now — radar overlay still shown.
          </p>
        )}
        {layer === "satellite" && failedSat >= 5 && (
          <p className="radar-basemap-note" role="status">
            Satellite imagery unavailable right now — try Precipitation.
          </p>
        )}
        <p className="radar-attribution">
          {layer === "satellite" ? (
            <>{SATELLITE_ATTRIBUTION} · {satellite.label} · {BASEMAP_ATTRIBUTION}</>
          ) : (
            <>Radar © <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>
            {" · "}{BASEMAP_ATTRIBUTION}</>
          )}
        </p>
      </div>
      <div className="chart-tabs" role="group" aria-label="Radar layer">
        <button type="button" aria-pressed={layer === "radar"}
          className={layer === "radar" ? "active" : ""}
          onClick={() => setLayer("radar")}>
          Precipitation
        </button>
        <button type="button" aria-pressed={layer === "satellite"}
          className={layer === "satellite" ? "active" : ""}
          title={satellite.label}
          onClick={() => setLayer("satellite")}>
          Satellite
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
          value={frameIndex}
          aria-label={layer === "satellite" ? "Satellite frame time" : "Radar frame time"}
          onChange={e => { setPlaying(false); setFrameIndex(Number(e.target.value)); }} />
        <span className="radar-frame-count">{frameIndex + 1}/{activeFrames.length}</span>
      </div>
    </section>
  );
}
