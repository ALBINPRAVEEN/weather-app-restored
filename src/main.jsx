import { Component, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles/dashboard.css";

class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
        <h1>Weather hit a snag</h1>
        <p>Something went wrong displaying the forecast. Reloading usually fixes it;
          your saved places and settings are kept.</p>
        <button type="button" onClick={() => {
          try { localStorage.removeItem("weather-alive:last-forecast"); } catch { /* ignore */ }
          window.location.reload();
        }}>Reload</button>
      </main>
    );
  }
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// Installable PWA: register the app-shell service worker in production
// only, so Vite dev/HMR is never served stale files. BASE_URL keeps this
// correct under the /weather/ subpath build too.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => { /* PWA is an enhancement; the app works without it. */ });
  });
}
