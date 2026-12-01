const { cohort } = require("../fixtures/ctr-experiment.json");

// Overlay the current CTR experiment while retaining the historical research fixture.
const remediation = require("../../docs/research/growth-32-snippets.json").cohort;

module.exports = (slug, historical) => {
  const current = { ...historical, ...cohort[slug]?.new };
  const updated = remediation[slug]?.after;
  return updated ? { ...current, title: updated.document_title, description: updated.description } : current;
};
