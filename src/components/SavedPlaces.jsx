import { placeKey } from "../utils/storage.js";

// Favorite + recent place chips under the search box. Favorites can be
// removed from their chip; the current place can be favorited from App.
export default function SavedPlaces({ favorites, recents, currentPlace, onSelect, onRemoveFavorite }) {
  const currentKey = placeKey(currentPlace);
  const recentChips = recents.filter(p => placeKey(p) !== currentKey &&
    !favorites.some(f => placeKey(f) === placeKey(p)));
  if (!favorites.length && !recentChips.length) return null;

  return (
    <div className="saved-places">
      {favorites.length > 0 && (
        <div className="chip-row" aria-label="Favorite places">
          {favorites.map(place => (
            <span key={placeKey(place)} className={`place-chip favorite${placeKey(place) === currentKey ? " current" : ""}`}>
              <button type="button" onClick={() => onSelect(place)}
                aria-current={placeKey(place) === currentKey ? "true" : undefined}>
                <i className="fa-solid fa-star" aria-hidden="true" /> {place.name}
              </button>
              <button type="button" className="chip-remove"
                aria-label={`Remove ${place.name} from favorites`}
                onClick={() => onRemoveFavorite(place)}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      {recentChips.length > 0 && (
        <div className="chip-row" aria-label="Recent places">
          {recentChips.map(place => (
            <span key={placeKey(place)} className="place-chip">
              <button type="button" onClick={() => onSelect(place)}>
                <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> {place.name}
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
