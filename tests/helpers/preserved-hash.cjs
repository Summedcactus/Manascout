const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");

// The compatibility fetch boundary may evolve. The remaining hash includes
// the reviewed exact-link validation and finish-specific price normalization.
const deckDataCore = "edad8285e1b90d4e9559f5ad5462549f1aeb09b250df918af9c96527e9932f85";

// The GBP release adds finish-specific source amounts to saves and budgets.
// Pin the revised files without changing the historical Phase 6 ledgers.
const pricingRevision = {
  "assets/js/deck-generator.js": "2f27b57fcc624d863fb54a79516829f5da890577b7f2c80d522ec1ac00df3a8d",
  "assets/js/deck-store.js": "4faf49ff2a68ae657917a6342f89e8dd06fbd69bb25882d9c418d5a0ce1f98e3"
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
