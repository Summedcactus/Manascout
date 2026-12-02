const assert = require('node:assert/strict');
const urlState = require('../../assets/js/url-state.js');
const { slugs } = require('../../assets/js/guide-catalogue.js');
const ledger = require('../../docs/research/growth-34-printings.json');
const byId = new Map(ledger.map(card => [card.id, card]));
const host = 'https://manascout.co.uk';

function context(pathname = '/') {
  return {
    urlState,
    guidePath: name => urlState.guidePath(name, slugs),
    window: { location: new URL(pathname, host) }
  };
}

function linkedPrinting(markup, path, set, collector) {
  const candidates = [...markup.matchAll(/\bhref="([^"]+)"/g)]
    .map(([, href]) => new URL(href.replaceAll('&amp;', '&'), host + path))
    .filter(url => url.origin === host && url.searchParams.has('printing'));
  const result = candidates.find(url => {
    const printing = byId.get(url.searchParams.get('printing'));
    return printing?.set === set.toLowerCase() && printing.collector_number === String(collector);
  });
  assert.ok(result, `${path}: no verified internal link for ${set} #${collector}`);
  const card = byId.get(result.searchParams.get('printing'));
  assert.ok(card.oracle_id);
  assert.ok(card.games.includes('paper'));
  assert.ok(card.finishes.includes(result.searchParams.get('finish')));
  return {url: result, card};
}

module.exports = {context, linkedPrinting};
