const { test } = require('node:test');
const assert = require('node:assert/strict');
const presentation = require('../assets/js/printing-presentation.js');
const comparison = require('../assets/js/comparisons.js');
const deckData = require('../assets/js/deck-data.js');
const deckClient = require('../assets/js/deck-client.js');

// Synthetic reference amounts on one printing make accidental finish substitution visible.
const record = {
  object: 'card',
  id: '11111111-1111-4111-8111-111111111111',
  oracle_id: '22222222-2222-4222-8222-222222222222',
  name: 'Fixture',
  games: ['paper'],
  finishes: ['nonfoil', 'foil', 'etched'],
  promo_types: ['surgefoil'],
  prices: { eur: '3.10', usd: '0', eur_foil: null, usd_foil: '9.20', eur_etched: '7.50', usd_etched: '12.35' }
};

test('reference prices distinguish all finishes on the exact printing', () => {
  assert.deepEqual(presentation.prices(record, 'nonfoil'), ['€3.10 EUR']);
  assert.deepEqual(presentation.prices(record, 'foil'), ['$9.20 USD']);
  assert.deepEqual(presentation.prices(record, 'etched'), ['€7.50 EUR', '$12.35 USD']);
  assert.equal(presentation.finishLabel('foil', record), 'Surge Foil');
  assert.equal(presentation.referencePrice(record, 'foil', 'EUR'), null);
  assert.equal(presentation.referencePrice(record, 'nonfoil', 'GBP'), null);
  assert.deepEqual(presentation.prices({...record, finishes: ['nonfoil']}, 'foil'), []);
});

test('missing and invalid prices stay missing and very small prices remain visibly positive', () => {
  for (const value of [null, undefined, '', '0.00', 'NaN', 'Infinity', ' £5 ', '1e2', -1, Infinity, []]) {
    const card = {...record, prices: { eur: value }};
    assert.equal(presentation.referencePrice(card, 'nonfoil', 'EUR'), null);
    assert.deepEqual(presentation.prices(card, 'nonfoil'), []);
  }
  assert.deepEqual(presentation.prices({...record, prices: { eur: '0.003' }}, 'nonfoil'), ['<€0.01 EUR']);
});

test('comparison CSV and saved snapshot retain source EUR and USD and identify cached provenance', () => {
  const live = comparison.add(comparison.add([], record, 'etched'), record, 'foil');
  const parsed = comparison.decode(comparison.encode('Fixture versions', live)).items;
  assert.equal(parsed[0].card.prices.usd, null);
  assert.equal(parsed[0].card.prices.eur_etched, '7.50');
  const [, etched, foil] = comparison.csv(parsed).split('\r\n');
  const priceFields = row => row.split(',').slice(10,12);
  assert.deepEqual(priceFields(etched), ['"7.50"', '"12.35"']);
  assert.deepEqual(priceFields(foil), ['""', '"9.20"']);
  assert.match(etched, /Cached Scryfall snapshot/);
  assert.doesNotMatch(comparison.csv(live).split('\r\n')[1], /Cached Scryfall snapshot/);
});

test('Deck budget inputs use supported exact EUR values and never use the USD amount', () => {
  const selected = deckData.normaliseCard(record, {id: record.id, requestedFinish: 'foil'});
  assert.equal(selected.finish, 'foil');
  assert.deepEqual(selected.pricesEUR, { nonfoil: 3.1, foil: null, etched: 7.5 });
  const unavailable = deckData.normaliseCard({...record, finishes: ['nonfoil']}, {id: record.id});
  assert.equal(unavailable.pricesEUR.etched, null);
});

test('an unavailable budget exchange rate is recoverable and identified as EUR/GBP', async () => {
  let requests = 0;
  const client = deckClient.createClient({interval: 0, fetchImpl: async () => {
    requests++;
    return {ok: false, status: 503};
  }});
  await assert.rejects(client.euroRate(), error => error.retryable && /EUR\/GBP reference rate is unavailable/.test(error.message));
  assert.equal(requests, 1);
});
