import { useEffect, useState } from "react";
import { searchPlaces } from "../services/weatherApi.js";
import geoCoords from "../utils/geolocation.js";

export default function LocationSearch({ onSelect }) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState([]);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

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
    <div className="search-wrapper">
      <form className="input-group" onSubmit={(e) => { e.preventDefault(); if (places.length) choose(places[0]); else setOpen(true); }}>
        <button className="location-button" type="button" onClick={locate} disabled={locating} aria-label="Use my location" title="Use my location">
          <i className="fa-solid fa-location-crosshairs location-icon" aria-hidden="true" />
        </button>
        <i className="fa-solid fa-magnifying-glass search-icon" aria-hidden="true" />
        <input type="search" value={query} aria-label="Search for places" autoComplete="off"
          placeholder="Search for places ..."
          onFocus={() => { if (query.trim().length >= 2) setOpen(true); }}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onKeyDown={e => { if (e.key === "Escape") setOpen(false); }} />
      </form>
      {open && query.trim().length >= 2 && (
        <div className="search-results" aria-label="Matching places">
          {searching && <p role="status">Searching…</p>}
          {places.map(place => <button type="button" key={place.id} onClick={() => choose(place)}>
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
