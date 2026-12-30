const LINKS = [
  { label: "GitHub", url: "https://github.com/ALBINPRAVEEN/weather-app-restored", icon: "fa-brands fa-github" },
  { label: "Help", url: "https://albinpraveen.com#contact", icon: "fa-solid fa-code-fork" },
  { label: "Website", url: "https://albinpraveen.com", icon: "fa-solid fa-star" },
  { label: "Instagram", url: "https://www.instagram.com/i_am_albin_praveen/", icon: "fa-brands fa-instagram" },
  { label: "Weather data: Open-Meteo", url: "https://open-meteo.com/" },
];

export default function WeatherFooter() {
  return (
    <footer className="footer">
      {LINKS.map(({ label, url, icon }) => (
        <a key={label} href={url} target="_blank" rel="noreferrer">
          {icon && <i className={icon} aria-hidden="true" />}
          <span>{label}</span>
        </a>
      ))}
      <p className="footer-shortcuts">
        Shortcuts: <kbd>/</kbd> search · <kbd>r</kbd> refresh. Forecasts are estimates, not official alerts.
      </p>
    </footer>
  );
}
