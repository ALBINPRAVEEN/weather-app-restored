import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles/dashboard.css", import.meta.url), "utf8");

// Last declaration wins in the cascade for equal specificity, so
// read the final z-index assigned to a selector.
function finalZ(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [...css.matchAll(new RegExp(`${escaped}\\s*\\{[^}]*z-index:\\s*(\\d+)`, "g"))];
  assert.ok(matches.length, `no z-index rule for ${selector}`);
  return Number(matches.at(-1)[1]);
}

test("search dropdown stacks above chips, hero icon, sky and sticky header", () => {
  assert.ok(finalZ(".col-left > .search-wrapper") > finalZ(".col-left > .saved-places"));
  assert.ok(finalZ(".search-results") >= 70);
  assert.ok(finalZ(".col-left") > 40, "left panel above sticky header (40)");
  assert.match(css, /\.weather-icon \{[^}]*pointer-events: none/);
  assert.ok(finalZ(".weather-icon") < finalZ(".search-results"));
});

test("world-clock autocomplete stacks above clock cards", () => {
  assert.ok(finalZ(".world-clock-tools") > finalZ(".world-clock-strip"));
  assert.ok(finalZ(".world-clock-results") >= 70);
});

test("overlay scale: dropdowns below modal/palette below kiosk", () => {
  assert.ok(finalZ(".search-results") < finalZ(".modal-backdrop"));
  assert.ok(finalZ(".modal-backdrop") < finalZ(".kiosk"));
  assert.ok(finalZ(".chart-tooltip") >= 10);
});
