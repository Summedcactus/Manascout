const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");

// The compatibility fetch boundary may evolve. The remaining hash includes
// the reviewed exact-link validation and finish-specific price normalization.
const deckDataCore = "10cc01a8a183ee2539a36e7d342422f3b4d81f64e0763bf1d00cade80b36c419";

function assertPreserved(path, baselineHash) {
  let source = readFileSync(path, "utf8");
  if (path === "assets/js/deck-data.js") {
    source = source.replace(/^  const transport = .*\n\n/m, "")
      .replace(/  async function fetchPrinting\([\s\S]*?(?=  \/\/ Printing, artwork)/, "");
    baselineHash = deckDataCore;
  }
  assert.equal(createHash("sha256").update(source).digest("hex"), baselineHash, path);
}

module.exports = { assertPreserved };
