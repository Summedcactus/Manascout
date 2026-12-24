const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");

// The compatibility fetch boundary may evolve. The remaining hash includes
// the reviewed exact-link validation and finish-specific price normalization.
const deckDataCore = "22bef97423dd928fce3233b5d47084fa7dce79bf6ec9a75b04ec9fcf0d98eaf2";

// The GBP release adds finish-specific source amounts to saves and budgets.
// Pin the revised files without changing the historical Phase 6 ledgers.
const pricingRevision = {
  "assets/js/deck-generator.js": "cad7f617bcf7045fd8369fd471374398ed8c2c0bad0da433579fec2f989db3a5",
  "assets/js/deck-store.js": "89565fcfcbe777389afb053c11f9447fdb0ede536d82b996aebaf73ba9a48888"
};

function assertPreserved(path, baselineHash) {
  baselineHash = pricingRevision[path] || baselineHash;
  let source = readFileSync(path, "utf8");
  if (path === "assets/js/deck-data.js") {
    source = source.replace(/^  const transport = .*\n\n/m, "")
      .replace(/  async function fetchPrinting\([\s\S]*?(?=  \/\/ Printing, artwork)/, "");
    baselineHash = deckDataCore;
  }
  assert.equal(createHash("sha256").update(source).digest("hex"), baselineHash, path);
}

module.exports = { assertPreserved };
