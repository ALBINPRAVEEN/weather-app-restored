import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LOCATION } from "../src/config/defaults.js";
import { DEFAULT_LOCATION_VERSION, resolveInitialLocation }
  from "../src/utils/defaultLocation.js";
import { buildDeepLink, parseDeepLink } from "../src/utils/deepLink.js";

const SYDNEY = { name: "Sydney", region: "New South Wales", country: "AU",
  countryName: "Australia", lat: -33.8688, lon: 151.2093 };
const KOLLAM = { name: "Kollam", region: "Kerala", country: "IN",
  countryName: "India", lat: 8.8932, lon: 76.6141 };

test("default location is London, Ontario, Canada (not London, UK)", () => {
  assert.equal(DEFAULT_LOCATION.name, "London");
  assert.equal(DEFAULT_LOCATION.region, "Ontario");
  assert.equal(DEFAULT_LOCATION.countryName, "Canada");
  assert.equal(DEFAULT_LOCATION.timezone, "America/Toronto");
  assert.ok(Math.abs(DEFAULT_LOCATION.lat - 42.9849) < 0.01);
  assert.ok(Math.abs(DEFAULT_LOCATION.lon - -81.2453) < 0.01);
});

test("new visitor opens on London, Ontario", () => {
  const resolved = resolveInitialLocation({});
  assert.deepEqual(resolved.location, DEFAULT_LOCATION);
  assert.equal(resolved.migrated, true);
  assert.equal(resolved.version, DEFAULT_LOCATION_VERSION);
});

test("one-time migration resets a saved place and an auto-synced URL place", () => {
  for (const storedVersion of [null, 0, "junk"]) {
    const resolved = resolveInitialLocation({
      deepLinkLocation: KOLLAM, savedLocation: SYDNEY, storedVersion,
    });
    assert.deepEqual(resolved.location, DEFAULT_LOCATION);
    assert.equal(resolved.migrated, true);
  }
});

test("after migration, chosen places persist and deep links win", () => {
  const saved = resolveInitialLocation({
    savedLocation: SYDNEY, storedVersion: DEFAULT_LOCATION_VERSION,
  });
  assert.deepEqual(saved.location, SYDNEY);
  assert.equal(saved.migrated, false);

  const linked = resolveInitialLocation({
    deepLinkLocation: KOLLAM, savedLocation: SYDNEY,
    storedVersion: DEFAULT_LOCATION_VERSION,
  });
  assert.deepEqual(linked.location, KOLLAM);
  assert.equal(linked.migrated, false);
});

test("invalid saved/deep-link places fall back to London, Ontario", () => {
  const resolved = resolveInitialLocation({
    deepLinkLocation: { name: "Nowhere", lat: 999, lon: 0 },
    savedLocation: { name: "", lat: 1, lon: 2 },
    storedVersion: DEFAULT_LOCATION_VERSION,
  });
  assert.deepEqual(resolved.location, DEFAULT_LOCATION);
});

test("embed keeps its explicit place and does not consume the migration", () => {
  const resolved = resolveInitialLocation({
    deepLinkLocation: SYDNEY, savedLocation: KOLLAM, storedVersion: null, embed: true,
  });
  assert.deepEqual(resolved.location, SYDNEY);
  assert.equal(resolved.migrated, false);
});

test("deep link round-trips region and country name for the label", () => {
  const url = buildDeepLink("https://weather.albinpraveen.com/", {
    location: DEFAULT_LOCATION, unit: "C", view: "all",
  });
  const parsed = parseDeepLink(new URL(url).search);
  assert.equal(parsed.location.name, "London");
  assert.equal(parsed.location.region, "Ontario");
  assert.equal(parsed.location.countryName, "Canada");
  assert.equal(parsed.location.country, "CA");
  assert.ok(Math.abs(parsed.location.lat - DEFAULT_LOCATION.lat) < 0.001);
});
