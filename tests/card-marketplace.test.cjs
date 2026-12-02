const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const retailers = require('../assets/js/retailers.js');
const app = fs.readFileSync('assets/js/app.js', 'utf8');
const context = { URL, window: { ManaScoutRetailers: retailers },
  esc: value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;') };
vm.runInNewContext(app.slice(app.indexOf('  function retailerActions('), app.indexOf('  function stat(')), context);

test('catalogue purchase links produce no retail UI while source verification remains available', () => {
  const card = {
    name: 'Sol Ring', purchase_uris: { cardmarket: 'https://www.cardmarket.com/en/Magic/Products/Singles/Test/Card' },
    scryfall_uri: 'https://scryfall.com/card/lea/269/sol-ring?utm_source=api#other'
  };
  assert.equal(context.retailerActions(card), '');
  const evidence = context.catalogueEvidence(card);
  assert.match(evidence, /<summary>Catalogue source<\/summary>/);
  assert.match(evidence, /href="https:\/\/scryfall.com\/card\/lea\/269\/sol-ring" target="_blank" rel="noopener noreferrer">Verify on Scryfall/);
  assert.doesNotMatch(evidence, /data-ms-merchant|affiliate|sponsored|cardmarket|Purchase options/i);
});

test('verification stays available independently of retailer configuration', () => {
  const independent = { ...context, window: {} };
  vm.runInNewContext(app.slice(app.indexOf('  function retailerActions('), app.indexOf('  function stat(')), independent);
  const card = { name: 'Fixture', scryfall_uri: 'https://scryfall.com/card/trk/535' };
  assert.equal(independent.retailerActions(card), '');
  assert.match(independent.catalogueEvidence(card), /Verify on Scryfall/);
});

for (const url of ['javascript:alert(1)', 'http://scryfall.com/card/lea/269',
  'https://scryfall.com.example.org/card/lea/269', 'https://user:secret@scryfall.com/card/lea/269',
  'https://scryfall.com:444/card/lea/269', 'https://scryfall.com/search?q=Sol+Ring', 'https://']) {
  test(`invalid catalogue sources produce no navigation (${url})`, () => {
    assert.equal(context.catalogueEvidence({ scryfall_uri: url }), '');
  });
}

test('all repository site, test and research files are free of the previously removed marketplace name', () => {
  const forbidden = new RegExp('tcg' + '[ ]?player', 'i'), found = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(?:html|js|cjs|py|css|json|xml|md|txt)$/i.test(entry.name) &&
               forbidden.test(fs.readFileSync(file, 'utf8'))) found.push(file);
    }
  }
  walk('.');
  assert.deepEqual(found, []);
});

test('public disclosures reflect disabled purchases and representative research citations are retained', () => {
  for (const file of ['about/index.html', 'terms/index.html', 'privacy/index.html']) {
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /Retailer purchase links are currently disabled/);
    assert.doesNotMatch(html, /Cardmarket/);
  }
  assert.match(fs.readFileSync('privacy/index.html', 'utf8'), /you leave ManaScout/);
  for (const [slug, url] of [
    ['mana-vault', 'https://mtg.wtf/card/availability/5ed/388'],
    ['mana-drain', 'https://magic.wizards.com/en/news/card-image-gallery/iconic-masters'],
    ['demonic-consultation', 'https://mtg.wtf/card/mb2/181/Demonic-Consultation']
  ]) {
    const html = fs.readFileSync(`card/${slug}/index.html`, 'utf8');
    assert.ok(html.includes(url), slug);
    assert.match(html, /Source links updated/);
  }
});
