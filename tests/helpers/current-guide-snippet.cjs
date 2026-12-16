const { cohort } = require("../fixtures/ctr-experiment.json");

// Overlay the current CTR experiment while retaining the historical research fixture.
const remediation = require("../../docs/research/growth-32-snippets.json").cohort;

const acquisition = require("../../docs/research/growth-44-snippets.json");

const editorial = require("../../docs/research/growth-46-editorial-ledger.json").pages;

module.exports = (slug, historical) => {
  if (editorial[slug]) return { ...historical, ...editorial[slug].after };
  const current = { ...historical, ...cohort[slug]?.new };
  const updated = remediation[slug]?.after;
  if (acquisition[slug]) return { ...current, ...acquisition[slug].after };
  return updated ? { ...current, title: updated.document_title, description: updated.description } : current;
};
