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

const { MemoryStorage } = require('./helpers/memory-storage.cjs');
const generator = require('../assets/js/deck-generator.js');
const rates = {EUR: .80, USD: .75};
const unavailable = 'Price unavailable';

test('exact finish first, native GBP then EUR then USD, never a neighbouring finish', () => {
  assert.equal(presentation.priceText(record, 'nonfoil', rates), 'Est. £2.48');
  assert.equal(presentation.priceText(record, 'foil', rates), 'Est. £6.90');
  assert.equal(presentation.priceText(record, 'etched', rates), 'Est. £6.00');
  assert.equal(presentation.priceText(record, 'etched', {USD:.75}), 'Est. £9.26');
  assert.equal(presentation.finishLabel('foil', record), 'Surge Foil');
  assert.equal(presentation.referencePrice(record, 'foil', 'EUR'), null);
  assert.equal(presentation.priceText({...record, finishes:['nonfoil']}, 'foil', rates), unavailable);
  const gbp = {...record, prices:{...record.prices, gbp_foil:'1234.565'}};
  for (const fx of [rates, {}]) assert.equal(presentation.priceText(gbp,'foil',fx), 'Est. £1,234.57');
  assert.equal(presentation.priceText(gbp,'etched',{}), unavailable);
  assert.equal(presentation.priceText({...record,prices:{usd_foil:'2.10'}},'foil',rates),'Est. £1.58');
});

test('invalid prices, invalid rates and sub-penny amounts are never misrepresented', () => {
  for (const value of [null, undefined, '', '0.00', 0, 'NaN', 'Infinity', ' £5 ', '1e2', '$1', '€1', -1, Infinity, [], true]) {
    const card = {...record, prices: { eur: value }};
    assert.equal(presentation.referencePrice(card, 'nonfoil', 'EUR'), null);
    assert.equal(presentation.priceText(card, 'nonfoil', rates), unavailable);
    assert.equal(presentation.priceText(record, 'nonfoil', {EUR:value}), unavailable);
  }
  assert.equal(presentation.priceText({...record, prices:{eur:'0.003'}},'nonfoil',rates),'Est. <£0.01');
});

test('CSV exports estimates, JSON retains unconverted per-printing sources across repeated saves', () => {
  const live = comparison.add(comparison.add([], record, 'etched'), record, 'foil');
  const roundTrip = items => comparison.decode(comparison.encode('Fixture versions', items)).items;
  const parsed = roundTrip(roundTrip(live));
  assert.equal(parsed[0].card.prices.usd, null);
  assert.equal(parsed[0].card.prices.eur_etched, '7.50');
  const csv = comparison.csv(parsed, rates);
  assert.doesNotMatch(csv, /EUR|USD|€|\$/);
  assert.match(csv, /GBP estimate/);
  assert.match(csv, /Cached Scryfall snapshot/);
  assert.match(csv, /Est\. £6\.00/);
  assert.match(csv, /Est\. £6\.90/);
  assert.match(comparison.csv(parsed, {}), /Price unavailable/);
  assert.doesNotMatch(comparison.csv(live, rates), /Cached Scryfall snapshot/);
});

test('deck budgets use the same source and finish with mixed currencies and missing pairs', () => {
  const card = deckData.normaliseCard(record, {id: record.id, requestedFinish: 'foil'});
  assert.deepEqual(card.pricesEUR, {nonfoil:3.1, foil:null, etched:7.5});
  assert.equal(card.pricesUSD.foil, 9.2);
  const deck = { cards:{[card.id]: card}, entries:record.finishes.map(finish => ({printingId:card.id,finish,quantity:2})) };
  assert.deepEqual(generator.estimate(deck, rates), {total:30.76, unknown:0});
  assert.deepEqual(generator.estimate(deck, {EUR:.8}), {total:16.96, unknown:2});
  assert.deepEqual(generator.estimate(deck, {}), {total:0, unknown:6});
});

const start = Date.parse('2026-12-16T12:00:00Z');
const pair = base => ({base, quote:'GBP', date:'2026-12-16', rate:rates[base]});
const ok = json => ({ok:true, json:async () => json});

test('parallel requests share rates, refresh hourly, survive reload and fail closed at seven days', async () => {
  let now = start, calls = 0;
  const storage = new MemoryStorage();
  const client = () => presentation.createRateClient({storage:()=>storage, now:()=>now, fetchImpl:async url => {
    calls++;
    if (now !== start) throw Error('offline');
    return ok(pair(url.split('/').at(-2)));
  }});
  const first = client();
  const expected = {...rates,date:'2026-12-16'};
  const pending = await Promise.all([first.load(),first.load()]);
  assert.deepEqual(pending,[expected,expected]);
  assert.equal(JSON.parse(storage.getItem('manascout.fx.v1.EUR')).checkedAt,start);
  now += 3599999;
  assert.deepEqual(await client().load(),expected);
  assert.equal(calls,2);
  now++;
  assert.deepEqual(await client().load(),expected);
  assert.equal(calls,4);
  now = Date.parse('2026-12-23T00:00:00Z');
  assert.equal(presentation.priceText(record,'foil',pending[0]), unavailable);
  assert.deepEqual(await first.load(),{date:''});
  assert.equal(presentation.priceText(record,'foil',await client().load()), unavailable);
});

test('corrupt storage, wrong pairs, bad dates and API failures cannot supply a rate', async () => {
  for (const bad of [{base:'GBP'},{quote:'USD'},{date:'2026-02-30'},{date:'2026-12-17'},
    {date:'2026-12-09'},{rate:0},{rate:'0.8'},{rate:Infinity},{rate:-1}]) {
    const client = presentation.createRateClient({now:()=>start,storage:()=>({getItem:()=>'{'}),
      fetchImpl:async url => ok({...pair(url.split('/').at(-2)),...bad})});
    assert.deepEqual(await client.load(), {date:''});
  }
  const client = deckClient.createClient({now:()=>start,fetchImpl:async () => ({ok:false,status:503})});
  assert.deepEqual(await client.exchangeRates(),{date:''});
});

test('one timed out pair and blocked storage leave the other usable', async () => {
  const client = presentation.createRateClient({now:()=>start,timeout:5,storage:()=>{throw Error('blocked');},
    fetchImpl:async (url,{signal}) => url.includes('/USD/') ? ok(pair('USD')) :
      new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('timeout'))))});
  assert.deepEqual(await client.load(),{USD:.75,date:'2026-12-16'});
});

test('published pages have no foreign monetary literals or structured offers', () => {
  const fs = require('node:fs');
  const pages = fs.globSync('**/*.html', {exclude:['tests/**','docs/**','.git/**']});
  assert.ok(pages.length > 90);
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /(?:€|\$|&(?:euro|dollar);)\s*\d|\d\s*(?:USD|EUR)\b|"(?:Offer|AggregateOffer|priceCurrency|price|lowPrice|highPrice)"/i, file);
  }
  for (const file of fs.globSync('assets/js/*.js')) {
    assert.doesNotMatch(fs.readFileSync(file,'utf8'), /€|\$\$\{|currency:\s*["'](?:USD|EUR)["']/, file);
  }
});
