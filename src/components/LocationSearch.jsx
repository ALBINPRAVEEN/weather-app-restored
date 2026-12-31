import { useEffect, useState } from "react";
import { searchPlaces } from "../services/weatherApi.js";
import geoCoords from "../utils/geolocation.js";
import { t } from "../utils/i18n.js";

export default function LocationSearch({ onSelect, inputRef, lang = "en" }) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState([]);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (activeIndex >= 0 && places[activeIndex]) {
      document.getElementById(`place-option-${places[activeIndex].id}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, places]);

  useEffect(() => {
    setPlaces([]);
    setMessage("");
    setSearching(false);
    if (!open || query.trim().length < 2) return;
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchPlaces(query, controller.signal);
        if (controller.signal.aborted) return;
        setPlaces(results);
        if (!results.length) setMessage("No matching places. Try a different city.");
      } catch (err) {
        if (!controller.signal.aborted) setMessage(err.message);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, open]);

  function choose(place) {
    setOpen(false);
    setActiveIndex(-1);
    setQuery("");
    setPlaces([]);
    setMessage("");
    onSelect(place);
  }

  async function locate() {
    setLocating(true);
    setMessage("");
    setOpen(false);
    try {
      const { longitude, latitude } = await geoCoords();
      choose({ name: "Current location", country: "", lon: longitude, lat: latitude });
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="search-wrapper"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <form className="input-group" onSubmit={(e) => { e.preventDefault(); if (places.length) choose(places[0]); else setOpen(true); }}>
        <button className="location-button" type="button" onClick={locate} disabled={locating} aria-label="Use my location" title="Use my location">
          <i className="fa-solid fa-location-crosshairs location-icon" aria-hidden="true" />
        </button>
        <i className="fa-solid fa-magnifying-glass search-icon" aria-hidden="true" />
        <input ref={inputRef} type="search" value={query} aria-label="Search for places" autoComplete="off"
          role="combobox" aria-expanded={open && places.length > 0}
          aria-controls="place-search-results"
          aria-activedescendant={activeIndex >= 0 && places[activeIndex] ? `place-option-${places[activeIndex].id}` : undefined}
          placeholder={t(lang, "searchPlaceholder")}
          onFocus={() => { if (query.trim().length >= 2) setOpen(true); }}
          onChange={e => { setQuery(e.target.value); setOpen(true); setActiveIndex(-1); }}
          onKeyDown={e => {
            if (e.key === "Escape") { setOpen(false); setActiveIndex(-1); }
            else if (e.key === "ArrowDown" && places.length) {
              e.preventDefault();
              setOpen(true);
              setActiveIndex(i => (i + 1) % places.length);
            } else if (e.key === "ArrowUp" && places.length) {
              e.preventDefault();
              setActiveIndex(i => (i <= 0 ? places.length - 1 : i - 1));
            } else if (e.key === "Enter" && activeIndex >= 0 && places[activeIndex]) {
              e.preventDefault();
              choose(places[activeIndex]);
            }
          }} />
      </form>
      {open && query.trim().length >= 2 && (
        <div className="search-results" id="place-search-results" role="listbox" aria-label="Matching places">
          {searching && <p role="status">Searching…</p>}
          {places.map((place, index) => <button type="button" key={place.id}
            id={`place-option-${place.id}`} role="option"
            aria-selected={index === activeIndex}
            className={index === activeIndex ? "active-option" : ""}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(place)}>
            <strong>{place.name}</strong><small>{[place.region, place.countryName].filter(Boolean).join(", ")}</small>
          </button>)}
          {message && <p role="status">{message}</p>}
        </div>
      )}
      {!open && message && <p role="alert" className="location-status">{message}</p>}
      {locating && <p role="status" className="location-status">Finding your location…</p>}
    </div>
  );
}
