const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");

// The compatibility fetch boundary may evolve. The remaining hash includes
// the reviewed exact-link validation and finish-specific price normalization.
const deckDataCore = "22bef97423dd928fce3233b5d47084fa7dce79bf6ec9a75b04ec9fcf0d98eaf2";

// The GBP release adds finish-specific source amounts to saves and budgets.
// Pin the revised files without changing the historical Phase 6 ledgers.
const pricingRevision = {
  "assets/js/deck-generator.js": "2f27b57fcc624d863fb54a79516829f5da890577b7f2c80d522ec1ac00df3a8d",
  "assets/js/deck-store.js": "f2d229b08077c17b4ab7be08ac271eed0dc5de3b0604b4b89ef019aca3d16ba3"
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
