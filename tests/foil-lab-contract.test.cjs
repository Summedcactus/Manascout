const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const lab = require('../assets/js/foil-lab.js');
const renderer = require('../assets/js/printing-presentation.js');
const config = require('../data/foil-lab.json');
const guides = require('../data/guides.json');
const { examples } = require('../docs/research/collector-evidence-v1.json');
examples.push(...require("../docs/research/materials-2026.json").examples);
const html = readFileSync('foil-lab/index.html', 'utf8');
const payload = JSON.parse(html.match(/<script type="application\/json" id="foil-lab-data">([^]*?)<\/script>/)[1]);
const origin = 'https://manascout.co.uk';

const presets = new Map(payload.presets.map(preset => [preset.id, preset]));
const guideRegistry = new Map(guides.map(guide => [guide.name, guide.slug]));

test('the comparison hub keeps one canonical route with copy, exact links and all treatment anchors in source', () => {
  assert.match(html, /<title>MTG Foil Types and Comparisons \| ManaScout Foil Lab<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/manascout\.co\.uk\/foil-lab\/">/);
  assert.match(html, /<h1 id="foil-heading"[^>]*>MTG Foil Laboratory<\/h1>/);
  assert.match(html, /<meta name="robots" content="index,follow,max-image-preview:large">/);
  assert.match(html, /Digital lighting simulation/);
  for (const treatment of config.treatments) {
    assert.ok(html.includes(`id="${treatment.id}"`), treatment.id);
    assert.ok(html.includes(`href="#${treatment.id}"`), treatment.id);
  }
  assert.equal((readFileSync('sitemap.xml', 'utf8').match(/<loc>https:\/\/manascout\.co\.uk\/foil-lab\/<\/loc>/g) || []).length, 1);
});

test('published Lab content and versioned assets are reproducible from reviewed input', () => {
  const check = spawnSync('python3', ['scripts/sync-foil-lab.py', '--check'], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr || check.error?.message);
  for (const path of ['assets/css/foil-lab.css', 'assets/js/foil-lab.js', 'assets/js/printing-presentation.js', 'assets/css/printing-presentation.css']) {
    const hash = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16);
    assert.ok(html.includes(`/${path}?v=${hash}`), path);
  }
});

test('every example is backed by one exact verified record and a supported physical finish', () => {
  for (const [key, sample] of Object.entries(payload.examples)) {
    const entry = examples.find(example => example.key === key.split(':')[0]);
    assert.ok(entry, key);
    const record = entry.printing;
    assert.equal(sample.card.id, record.id, key);
    assert.equal(sample.oracle, record.oracleId, key);
    assert.equal(sample.illustration, record.illustration.id, key);
    assert.equal(sample.card.lang, record.language, key);
    assert.equal(sample.scan, record.illustration.scan, key);
    assert.equal(sample.card.artist, record.illustration.artist, key);
    assert.ok(record.finishes.includes(sample.finish), key);
    assert.ok(lab.validExample(sample, renderer), key);
    assert.ok(!lab.validExample({ ...sample, finish: 'galaxyfoil' }, renderer));
    assert.ok(!lab.validExample({ ...sample, card: { ...sample.card, id: 'missing' } }, renderer));
    assert.ok(!lab.validExample({ ...sample, url: 'https://example.test' + sample.url }, renderer));
    const link = new URL(sample.url, origin);
    const slug = guideRegistry.get(record.name);
    assert.equal(link.origin, origin, key);
    assert.equal(link.pathname, slug ? `/card/${slug}/` : '/', key);
    assert.equal(link.searchParams.get('q'), slug ? null : record.name, key);
    assert.equal(link.searchParams.get('printing'), record.id, key);
    assert.equal(link.searchParams.get('finish'), sample.finish, key);
  }
});

test('the Sol Ring, Island and Enduring Innocence controls share verified artwork and language', () => {
  assert.equal(payload.default, 'surge');
  assert.deepEqual(presets.get(payload.default).examples.map(key => payload.examples[key].card.collector_number), ['245', '836']);
  for (const preset of presets.values()) {
    const [left, right] = preset.examples.map(key => payload.examples[key]);
    assert.equal(left.illustration === right.illustration, preset.kind === 'matched', preset.id);
    if (preset.kind === 'matched') {
      assert.equal(left.oracle, right.oracle, preset.id);
      assert.equal(left.card.lang, right.card.lang, preset.id);
      if (JSON.stringify(left.frame) !== JSON.stringify(right.frame)) assert.match(preset.note, /border/i, preset.id);
    } else assert.match(preset.note, /different/i, preset.id);
  }
  const samePrinting = presets.get('nonfoil').examples.map(key => payload.examples[key]);
  assert.equal(samePrinting[0].card.id, samePrinting[1].card.id);
  assert.deepEqual(samePrinting.map(example => example.finish), ['foil', 'nonfoil']);
});

test('share state accepts only curated presets, and only one query parameter', () => {
  assert.deepEqual(lab.readPreset('', presets, 'surge'), { id: 'surge', invalid: false });
  assert.deepEqual(lab.readPreset('?preset=fracture', presets, 'surge'), { id: 'fracture', invalid: false });
  for (const invalid of ['?preset=__proto__', '?preset=https://example.test', '?preset=galaxy&preset=surge', '?preset=fracture&view=999', '?preset=%ZZ']) {
    assert.deepEqual(lab.readPreset(invalid, presets, 'surge'), { id: 'surge', invalid: true });
  }
  assert.equal(lab.sharePath('surge', 'surge'), '/foil-lab/');
  assert.equal(lab.sharePath('galaxy', 'surge'), '/foil-lab/?preset=galaxy');
});

test('directory routes are explicit and Confetti compares matched verified printings', () => {
  const pairs = new Set();
  for (const preset of presets.values()) {
    const subjects = preset.examples.map(key => payload.examples[key]);
    assert.ok(lab.validPair(subjects, renderer), preset.id);
    const identity = subjects.map(entry => entry.card.id + ':' + entry.finish).sort().join(' ');
    assert.ok(!pairs.has(identity), preset.id);
    pairs.add(identity);
    assert.ok(!lab.validPair([subjects[0], subjects[0]], renderer));
  }
  for (const treatment of config.treatments) {
    const tile = html.match(new RegExp(`<article class="foil-treatment" id="${treatment.id}">([^]*?)</article>`))[1];
    assert.match(tile, /<details name="foil-treatment-details">/);
    assert.equal(tile.includes('data-preset='), Boolean(treatment.example));
    if (!treatment.example) continue;
    const preferred = presets.get(treatment.preferredComparison);
    const key = treatment.comparisonExample || treatment.example;
    assert.ok(preferred.examples.includes(key), treatment.id);
    assert.equal(payload.examples[key].label, treatment.name);
    assert.ok(tile.includes(`data-preset="${preferred.id}"`), treatment.id);
  }
  const matched = presets.get('confetti').examples.map(key => payload.examples[key]);
  assert.deepEqual(matched.map(entry => [entry.card.id, entry.finish, entry.profile]), [
    ['e6a06aad-6073-465b-89d0-8c4ae4307aff', 'foil', 'foil'],
    ['8f7f8d7a-e5ad-4c03-8ab3-e9af9c2927b7', 'foil', 'confettifoil']
  ]);
  assert.deepEqual(matched[0].frame, matched[1].frame);
  assert.ok(matched.every(entry => entry.illustration === '450c8b78-49b4-4b80-b9b7-c5d390b4eeb3'));
  assert.ok(presets.has('halo-confetti'));
});

test('the shared path is bounded, deterministic and separate from treatment matching', () => {
  assert.deepEqual(lab.motionPose(4500), lab.motionPose(4500));
  assert.notDeepEqual(lab.motionPose(4500), lab.motionPose(8500));
  for (let ms = 0; ms < 30000; ms += 57) {
    const tuple = lab.motionPose(ms);
    assert.ok([...tuple.view, ...tuple.light].every(value => Math.abs(value) <= 1));
  }
  assert.equal(lab.directoryMatches('foil etched', 'Etched Foil', ['foil etched']), true);
  assert.equal(lab.directoryMatches('galaxy', 'Raised Foil', ['raised']), false);
});

test('the directory describes plain and unresolved finishes without assigning an unsupported model', () => {
  for (const treatment of config.treatments) {
    if (treatment.status === 'plain') {
      const sample = payload.examples[treatment.example];
      assert.equal(sample.profile, 'unavailable');
      assert.equal(sample.status, 'Plain preview');
      assert.equal(sample.finish, 'foil');
    }
  }
  assert.equal(config.treatments.find(treatment => treatment.id === 'rainbow').example, 'sld-1620');
  assert.ok(Object.values(payload.examples).some(example => example.profile === 'rainbowfoil'));
  assert.ok(!html.includes('/assets/js/analytics.js'));
});
