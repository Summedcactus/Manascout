const exactNavigation = require('./helpers/exact-navigation.cjs');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { canonicalPath } = require('../assets/js/analytics.js');
const resource = 'original-mtg-printings';
const read = path => readFileSync(path, 'utf8');
const page = read(resource + '/index.html');

test('the indexable collector resource has a canonical, static archive entry and a single sitemap record', () => {
  const path = '/' + resource + '/';
  const canonical = 'https://manascout.co.uk' + path;
  assert.ok(page.includes(`rel="canonical" href="${canonical}"`));
  assert.match(page, /index,follow,max-image-preview:large/);
  assert.doesNotMatch(page, /noindex|FAQPage|infolinks\.js/);
  assert.ok(read('card/index.html').includes(`href="${path}"`));
  assert.equal(read('sitemap.xml').split(`<loc>${canonical}</loc>`).length - 1, 1);
  assert.equal(canonicalPath(path), path);
});

test('static reference pairs distinguish release, catalogue number and physical evidence', () => {
  const examples = [
    ['sol-ring', 'Sol Ring', 'lea/269', '1993-08-05', 'Mark Tedin'],
    ['black-lotus', 'Black Lotus', 'lea/232', '1993-08-05', 'Christopher Rush'],
    ['brainstorm', 'Brainstorm', 'ice/61', '1995-06-03', 'Christopher Rush'],
    ['force-of-will', 'Force of Will', 'all/28', '1996-06-10', 'Terese Nielsen'],
    ['arcane-signet', 'Arcane Signet', 'eld/331', '2019-10-04', 'Dan Murayama Scott']
  ];
  for (const [slug, name, number, date, artist] of examples) {
    const [detail] = [...page.matchAll(/<dt>.*?<\/dd>/gs)].map(m => m[0]).filter(example => example.split('</dt>')[0].includes(name));
    assert.ok(detail);
    const [set, collector] = number.split('/');
    const {url, card} = exactNavigation.linkedPrinting(detail, '/original-mtg-printings/', set, collector);
    assert.equal(url.pathname, `/card/${slug}/`);
    assert.equal(card.name, name);
    assert.equal(card.artist, artist);
    assert.equal(url.searchParams.get('finish'), 'nonfoil');
    assert.match(page, new RegExp(`https://scryfall.com/card/${number}"`));
    for (const value of [`datetime="${date}"`, artist, 'Nonfoil']) {
      assert.ok(detail.includes(value), `${slug}: ${value}`);
    }
    assert.ok(read(`card/${slug}/index.html`).includes(artist));
  }
  assert.match(page, /no expansion symbol or printed collector number/);
  assert.match(page, /Brawl decks/);
  assert.match(page, /Schematic examples/);
  assert.equal((page.match(/<figcaption>/g) || []).length, 2);
  const links = [...page.matchAll(/href="\/card\/([a-z-]+)\/"/g)].map(match => match[1]);
  assert.deepEqual(links, ['black-lotus', 'brainstorm', 'force-of-will', 'dark-ritual', 'swords-to-plowshares']);
});

test('Smaug explicitly distinguishes the headliner production estimate from discovered copies', () => {
  const smaug = read('card/smaug-the-magnificent/index.html');
  assert.match(smaug, /approximately 500 describes the HOB #249 headliners produced/);
  assert.match(smaug, /do not establish how many copies have been opened or publicly reported/);
  assert.match(smaug, /estimate applies to HOB #249 alone/);
});
