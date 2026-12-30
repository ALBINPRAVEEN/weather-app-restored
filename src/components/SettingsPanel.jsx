import { WIND_UNITS } from "../utils/formatWeather.js";
import { LANGUAGES, t } from "../utils/i18n.js";

export const ACCENTS = [
  { name: "Sky blue", value: "#287ce0" },
  { name: "Teal", value: "#0e9594" },
  { name: "Violet", value: "#7c5cd6" },
  { name: "Sunset", value: "#e06a28" },
  { name: "Rose", value: "#d64570" },
  { name: "Forest", value: "#2e8b57" },
  { name: "Slate", value: "#5a6b7d" },
];

function ChoiceRow({ label, options, value, onChange }) {
  return (
    <div className="settings-row">
      <span id={`settings-${label}`}>{label}</span>
      <div className="segmented" role="group" aria-labelledby={`settings-${label}`}>
        {options.map(option => (
          <button key={option.value} type="button"
            aria-pressed={value === option.value}
            className={value === option.value ? "active" : ""}
            onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function SettingsPanel({ settings, onChange, notificationState, onToggleNotifications, installPrompt, onInstall }) {
  const lang = settings.lang || "en";
  const alerts = settings.alerts || {};
  const setAlert = (key, raw) => {
    const value = raw === "" ? null : Number(raw);
    set({ alerts: { ...alerts, [key]: Number.isFinite(value) ? value : null } });
  };
  const set = patch => onChange({ ...settings, ...patch });
  return (
    <section className="settings-panel" aria-label="Settings">
      <ChoiceRow label={t(lang, "theme")} value={settings.theme}
        options={[{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]}
        onChange={theme => set({ theme })} />
      <ChoiceRow label={t(lang, "windUnit")} value={settings.windUnit}
        options={WIND_UNITS.map(u => ({ value: u, label: u }))}
        onChange={windUnit => set({ windUnit })} />
      <ChoiceRow label={t(lang, "outlook")} value={settings.outlookDays}
        options={[{ value: 7, label: "7 days" }, { value: 14, label: "14 days" }]}
        onChange={outlookDays => set({ outlookDays })} />
      <ChoiceRow label={t(lang, "density")} value={settings.density}
        options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]}
        onChange={density => set({ density })} />
      <ChoiceRow label={t(lang, "animations")} value={settings.animations ? "on" : "off"}
        options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]}
        onChange={v => set({ animations: v === "on" })} />

      <ChoiceRow label={t(lang, "language")} value={lang}
        options={LANGUAGES}
        onChange={lang => set({ lang })} />

      <div className="settings-row">
        <span id="settings-accent">{t(lang, "accent")}</span>
        <div className="accent-row" role="group" aria-labelledby="settings-accent">
          {ACCENTS.map(accent => (
            <button key={accent.value} type="button" className="accent-swatch"
              style={{ background: accent.value }}
              aria-label={`Accent ${accent.name}`}
              aria-pressed={settings.accent === accent.value}
              onClick={() => set({ accent: accent.value })} />
          ))}
          <label className="accent-custom">
            <span className="visually-hidden">Custom accent color</span>
            <input type="color" value={settings.accent}
              onChange={e => set({ accent: e.target.value })} />
          </label>
        </div>
      </div>

      <div className="settings-row settings-notify">
        <span>{t(lang, "alerts")}</span>
        <button type="button" className="pill-button" onClick={onToggleNotifications}
          aria-pressed={settings.notifications}>
          {settings.notifications ? t(lang, "alertsOn") : t(lang, "notifyMe")}
        </button>
      </div>
      <div className="settings-row settings-alerts">
        <span>{t(lang, "customAlerts")}</span>
        <div className="alert-inputs">
          <label>{t(lang, "alertTempBelow")}
            <input type="number" inputMode="decimal" value={alerts.tempBelow ?? ""}
              onChange={e => setAlert("tempBelow", e.target.value)} placeholder="—" />
          </label>
          <label>{t(lang, "alertTempAbove")}
            <input type="number" inputMode="decimal" value={alerts.tempAbove ?? ""}
              onChange={e => setAlert("tempAbove", e.target.value)} placeholder="—" />
          </label>
          <label>{t(lang, "alertRainChance")}
            <input type="number" inputMode="numeric" min="0" max="100" value={alerts.rainChance ?? ""}
              onChange={e => setAlert("rainChance", e.target.value)} placeholder="—" />
          </label>
        </div>
      </div>
      {installPrompt && (
        <div className="settings-row">
          <span>{t(lang, "install")}</span>
          <button type="button" className="pill-button" onClick={onInstall}>
            <i className="fa-solid fa-download" aria-hidden="true" /> {t(lang, "install")}
          </button>
        </div>
      )}
      <p className="settings-note">
        {notificationState === "denied"
          ? "Notifications are blocked in your browser settings, so alerts can't be shown."
          : notificationState === "unsupported"
            ? "This browser doesn't support notifications."
            : "Alerts only work while this app is open in a tab — there's no background push. Permission is asked only when you tap Notify me."}
        {" "}Animations also respect your system's reduced-motion setting.
      </p>
    </section>
  );
}
