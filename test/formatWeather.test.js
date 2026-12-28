import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTemperature, formatNumber, formatLocalDay, formatLocalTime } from "../src/utils/formatWeather.js";

test("temperatures convert correctly and missing values remain unavailable", () => {
  assert.equal(formatTemperature(0, "F"), "32");
  assert.equal(formatTemperature(-40, "F"), "-40");
  assert.equal(formatTemperature(20.4), "20");
  assert.equal(formatTemperature(null), "—");
});

test("highlights handle zero and missing data", () => {
  assert.equal(formatNumber(0, 1), "0.0");
  assert.equal(formatNumber(null), "—");
});

test("date and time use the selected location's timezone", () => {
  const timestamp = Date.parse("2026-12-28T02:00:00Z") / 1000;
  assert.equal(formatLocalDay(timestamp, "America/Toronto"), "Sunday");
  assert.equal(formatLocalDay(timestamp, "Asia/Kolkata"), "Monday");
  assert.match(formatLocalTime(timestamp, "America/Toronto"), /9:00 PM/);
});
