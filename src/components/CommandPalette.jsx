import { useEffect, useMemo, useRef, useState } from "react";

// Ctrl/Cmd+K command palette + shortcuts help. Commands are supplied by
// App so they always act on live state.
export function ShortcutsHelp({ onClose }) {
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const rows = [
    ["/", "Focus search"], ["r", "Refresh weather"],
    ["v", "Toggle Simple / All features"],
    ["Ctrl/⌘ + K", "Command palette"], ["?", "This shortcuts help"],
    ["Esc", "Close dialogs / exit kiosk"],
    ["↑ ↓ + Enter", "Navigate search results and palette"],
  ];
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true"
        aria-label="Keyboard shortcuts" onClick={e => e.stopPropagation()}>
        <h2>Keyboard shortcuts</h2>
        <table className="shortcuts-table"><tbody>
          {rows.map(([key, label]) => (
            <tr key={key}><td><kbd>{key}</kbd></td><td>{label}</td></tr>
          ))}
        </tbody></table>
        <button type="button" className="pill-button" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

export default function CommandPalette({ commands, onClose }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? commands.filter(c =>
      `${c.label} ${c.hint || ""}`.toLowerCase().includes(q)) : commands;
  }, [commands, query]);

  function onKey(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(i => Math.min(filtered.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(i => Math.max(0, i - 1));
    } else if (event.key === "Enter" && filtered[active]) {
      event.preventDefault();
      onClose();
      filtered[active].run();
    } else if (event.key === "Escape") {
      onClose();
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card palette-card" role="dialog" aria-modal="true"
        aria-label="Command palette" onClick={e => e.stopPropagation()}>
        <input ref={inputRef} type="search" value={query}
          placeholder="Type a command…" aria-label="Command search"
          onChange={e => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={onKey} />
        <ul className="palette-list" role="listbox" aria-label="Commands">
          {filtered.map((command, i) => (
            <li key={command.id}>
              <button type="button" role="option" aria-selected={i === active}
                className={i === active ? "active" : ""}
                onMouseEnter={() => setActive(i)}
                onClick={() => { onClose(); command.run(); }}>
                <span>{command.label}</span>
                {command.hint && <small>{command.hint}</small>}
              </button>
            </li>
          ))}
          {!filtered.length && <li className="palette-empty">No matching commands</li>}
        </ul>
      </div>
    </div>
  );
}
