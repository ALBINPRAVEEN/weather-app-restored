export default function LoadingIndicator({ showText = false, height }) {
  return (
    <div className={showText ? "loader center" : "loader"} style={{ height }} role="status" aria-label="Loading weather">
      <div className="spinner" aria-hidden="true" />
      {showText && <span className="loader-text">Loading…</span>}
    </div>
  );
}
