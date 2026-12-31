import { DEFAULT_LOCATION } from "../config/defaults.js";
import { isValidPlace } from "./storage.js";

// One-time migration: browsers that saved some other place (or whose URL
// still carries an auto-synced ?lat&lon&name from a previous tap) reset
// to the default, London, Ontario, on their next load. The version key
// makes it happen exactly once — after that, places the user chooses
// persist normally and explicit deep links win again. Embeds never
// consume the migration, so an embedded widget keeps its own place and
// the visitor's real visit still gets the reset.
export const DEFAULT_LOCATION_VERSION = 1;
export const DEFAULT_LOCATION_VERSION_KEY = "default-location-version";

export function resolveInitialLocation({
  deepLinkLocation = null,
  savedLocation = null,
  storedVersion = null,
  embed = false,
} = {}) {
  const migrated = !embed && !(Number(storedVersion) >= DEFAULT_LOCATION_VERSION);
  if (migrated) {
    return { location: DEFAULT_LOCATION, migrated: true, version: DEFAULT_LOCATION_VERSION };
  }
  if (isValidPlace(deepLinkLocation)) {
    return { location: deepLinkLocation, migrated: false, version: DEFAULT_LOCATION_VERSION };
  }
  if (isValidPlace(savedLocation)) {
    return { location: savedLocation, migrated: false, version: DEFAULT_LOCATION_VERSION };
  }
  return { location: DEFAULT_LOCATION, migrated: false, version: DEFAULT_LOCATION_VERSION };
}
