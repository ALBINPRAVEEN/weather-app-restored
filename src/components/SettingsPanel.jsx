import { useState } from "react";
import { WIND_UNITS } from "../utils/formatWeather.js";
import { LANGUAGES, t } from "../utils/i18n.js";
import { LAYOUT_PRESETS, MODULES, applyPreset, moveModule, sanitizeLayout, toggleModule }
  from "../utils/modules.js";
import { downloadText, sanitizeImportedSettings } from "../utils/exporters.js";

import { ACCENT_PRESETS as ACCENTS } from "../utils/palette.js";

function ChoiceRow({ label, options, value, onChange }) {
  const id = "settings-" + label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <div className="settings-row">
      <span id={id}>{label}</span>
      <div className="segmented" role="group" aria-labelledby={id}>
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

export default function SettingsPanel({ settings, onChange, notificationState, onToggleNotifications, installPrompt, onInstall, onReset }) {
  const lang = settings.lang || "en";
  const alerts = settings.alerts || {};
  const setAlert = (key, raw) => {
    let value = raw === "" ? null : Number(raw);
    if (!Number.isFinite(value)) value = null;
    if (key === "rainChance" && value !== null) value = Math.min(100, Math.max(0, value));
    set({ alerts: { ...alerts, [key]: value } });
  };
  const set = patch => onChange({ ...settings, ...patch });
  const [importMessage, setImportMessage] = useState("");
  return (
    <section className="settings-panel" aria-label="Settings">
      <ChoiceRow label={t(lang, "theme")} value={settings.theme}
        options={[{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "amoled", label: "AMOLED" }]}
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
            <input type="number" inputMode="decimal" key={`below-${alerts.tempBelow ?? ""}`} defaultValue={alerts.tempBelow ?? ""}
              onBlur={e => setAlert("tempBelow", e.target.value)} placeholder="—" />
          </label>
          <label>{t(lang, "alertTempAbove")}
            <input type="number" inputMode="decimal" key={`above-${alerts.tempAbove ?? ""}`} defaultValue={alerts.tempAbove ?? ""}
              onBlur={e => setAlert("tempAbove", e.target.value)} placeholder="—" />
          </label>
          <label>{t(lang, "alertRainChance")}
            <input type="number" inputMode="numeric" min="0" max="100" key={`rain-${alerts.rainChance ?? ""}`} defaultValue={alerts.rainChance ?? ""}
              onBlur={e => setAlert("rainChance", e.target.value)} placeholder="—" />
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

      <ChoiceRow label="Time format" value={settings.timeFormat || "12h"}
        options={[{ value: "12h", label: "12h" }, { value: "24h", label: "24h" }]}
        onChange={timeFormat => set({ timeFormat })} />
      <ChoiceRow label="Date format" value={settings.dateFormat || "short"}
        options={[{ value: "short", label: "Jan 5" }, { value: "long", label: "January 5, 2027" }, { value: "iso", label: "2027-01-05" }]}
        onChange={dateFormat => set({ dateFormat })} />
      <ChoiceRow label="Pressure unit" value={settings.metricUnits?.pressure || "hPa"}
        options={[{ value: "hPa", label: "hPa" }, { value: "inHg", label: "inHg" }]}
        onChange={pressure => set({ metricUnits: { ...settings.metricUnits, pressure } })} />
      <ChoiceRow label="Precipitation unit" value={settings.metricUnits?.precip || "mm"}
        options={[{ value: "mm", label: "mm" }, { value: "in", label: "inches" }]}
        onChange={precip => set({ metricUnits: { ...settings.metricUnits, precip } })} />
      <ChoiceRow label="Visibility unit" value={settings.metricUnits?.visibility || "km"}
        options={[{ value: "km", label: "km" }, { value: "mi", label: "miles" }]}
        onChange={visibility => set({ metricUnits: { ...settings.metricUnits, visibility } })} />
      {[["highContrast", "High contrast"], ["largeText", "Larger text"],
        ["colorblind", "Colorblind-safe charts"]].map(([key, label]) => (
        <ChoiceRow key={key} label={label} value={settings[key] ? "on" : "off"}
          options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]}
          onChange={v => set({ [key]: v === "on" })} />
      ))}
      {[["glass", "Glass intensity", 0, 100], ["radius", "Card radius", 0, 32],
        ["fontScale", "Font size", 85, 125]].map(([key, label, min, max]) => (
        <div className="settings-row" key={key}>
          <span id={`settings-${key}`}>{label}</span>
          <span className="slider-row">
            <input type="range" min={min} max={max} aria-labelledby={`settings-${key}`}
              value={settings[key] ?? (key === "glass" ? 82 : key === "radius" ? 20 : 100)}
              onChange={e => set({ [key]: Number(e.target.value) })} />
            <small>{settings[key] ?? (key === "glass" ? 82 : key === "radius" ? 20 : 100)}</small>
          </span>
        </div>
      ))}

      <div className="settings-modules">
        <div className="settings-row">
          <span>Modules (All-features layout)</span>
          <span className="preset-row">
            {Object.entries(LAYOUT_PRESETS).map(([name, preset]) => (
              <button key={name} type="button" className="pill-button"
                onClick={() => set({ layout: applyPreset(name) })}>
                {preset.label}
              </button>
            ))}
            <button type="button" className="pill-button"
              onClick={() => set({ layout: applyPreset("everything") })}>
              Reset layout
            </button>
          </span>
        </div>
        <ul className="module-list">
          {sanitizeLayout(settings.layout).order.map(id => {
            const mod = MODULES.find(m => m.id === id);
            const hidden = sanitizeLayout(settings.layout).hidden.includes(id);
            return (
              <li key={id}>
                <label>
                  <input type="checkbox" checked={!hidden}
                    onChange={() => set({ layout: toggleModule(settings.layout, id) })} />
                  {mod.label}
                </label>
                <span>
                  <button type="button" aria-label={`Move ${mod.label} up`}
                    onClick={() => set({ layout: moveModule(settings.layout, id, -1) })}>↑</button>
                  <button type="button" aria-label={`Move ${mod.label} down`}
                    onClick={() => set({ layout: moveModule(settings.layout, id, 1) })}>↓</button>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="settings-note">
          Simple view always shows just the clean dashboard; this layout
          applies in All-features view.
        </p>
      </div>

      <div className="settings-row">
        <span>Settings backup</span>
        <span className="preset-row">
          <button type="button" className="pill-button"
            onClick={() => downloadText("weather-settings.json",
              JSON.stringify(settings, null, 2), "application/json")}>
            Export
          </button>
          <label className="pill-button import-label">
            Import
            <input type="file" accept="application/json" className="visually-hidden"
              onChange={async e => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const imported = sanitizeImportedSettings(
                    JSON.parse(await file.text()));
                  if (imported) { onChange({ ...settings, ...imported });
                    setImportMessage("Settings imported."); }
                  else setImportMessage("That file didn't contain usable settings.");
                } catch { setImportMessage("Import failed — not a valid settings file."); }
                e.target.value = "";
              }} />
          </label>
          {onReset && (
            <button type="button" className="pill-button" onClick={onReset}>
              Reset all settings
            </button>
          )}
        </span>
      </div>
      {importMessage && <p className="settings-note" role="status">{importMessage}</p>}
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
