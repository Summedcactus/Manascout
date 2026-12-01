"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { winterActive } = require("../assets/js/printing-presentation.js");

test("winter follows the December 2026 calendar in London", () => {
  for (const [instant, expected] of [
    ["2026-11-30T23:59:59.999Z", false],
    ["2026-12-01T00:00:00.000Z", true],
    ["2026-12-31T23:59:59.999Z", true],
    ["2027-01-01T00:00:00.000Z", false],
    ["2027-12-20T12:00:00.000Z", false],
  ]) {
    assert.equal(winterActive(Date.parse(instant)), expected, instant);
  }
});

test("the central override can force the seasonal state in either direction", () => {
  assert.equal(winterActive(Date.UTC(2026, 10, 30), "on"), true);
  assert.equal(winterActive(Date.UTC(2026, 11, 15), "off"), false);
});
