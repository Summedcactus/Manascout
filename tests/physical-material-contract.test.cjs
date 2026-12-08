const assert = require('node:assert/strict');
const { test } = require('node:test');
const renderer = require('../assets/js/printing-presentation.js');
const { examples } = require('../docs/research/collector-evidence-v1.json');

function fixture(key) {
  const { printing, finish } = examples.find(example => example.key === key);
  return [{ id: printing.id, set: printing.set, collector_number: printing.collectorNumber, lang: printing.language,
    finishes: printing.finishes, promo_types: printing.promo.types, frame_effects: printing.frame.effects }, finish];
}

test('material verification does not alter exact selected finish or serialized and scene identity', () => {
  const cases = {
    wildfire: ['nonfoil', 'nonfoil', null], 'spider-week-nine': ['foil', 'foil', null],
    'sol-surge': ['foil', 'surgefoil', 'surgefoil'], 'lotus-etched': ['etched', 'etched', null],
    'smaug-gleaming': ['foil', 'gleaminggold', 'gleaminggold'], 'enduring-fracture': ['foil', 'fracturefoil', 'fracturefoil'],
    'facet-colossus': ['foil', 'facetfoil', 'facetfoil'], 'soul-stone-cosmic': ['foil', 'cosmicfoil', 'cosmicfoil'],
    'ulamog-double-rainbow': ['foil', 'doublerainbow', 'doublerainbow'], 'ring-one-of-one': ['foil', 'foil', null]
  };
  for (const [key, expected] of Object.entries(cases)) {
    const received = renderer.material(...fixture(key));
    assert.deepEqual([received.finish, received.profile, received.token], expected, key);
    assert.equal(renderer.surface(...fixture(key)), received.profile, key);
    assert.equal(renderer.finishLabel(fixture(key)[1], fixture(key)[0]), received.label, key);
    assert.ok(['illustrative', 'unavailable', 'control'].includes(received.optics), key);
  }
  assert.equal(renderer.material(...fixture('wildfire')).optics, 'control');
  assert.equal(renderer.material(...fixture('soul-stone-cosmic')).label, 'Cosmic Foil');
  assert.equal(renderer.material(...fixture('soul-stone-cosmic')).optics, 'illustrative');
});

test('unresolved and conflicting material data retains honest names and no speculative foil map', () => {
  const [card] = fixture('sol-surge');
  assert.equal(renderer.material({ ...card, finishes: ['nonfoil', 'foil'] }, 'nonfoil').profile, 'nonfoil');
  assert.equal(renderer.material(card, 'surgefoil').profile, 'unavailable');
  for (const promo_types of [['unmappedfoil'], ['galaxyfoil', 'surgefoil'], ['halofoil', 'unmappedfoil']]) {
    const ambiguous = { ...card, promo_types };
    const material = renderer.material(ambiguous, 'foil');
    assert.equal(material.profile, 'unavailable');
    assert.match(material.notice, /Specialist preview unavailable/);
    assert.notEqual(renderer.finishLabel('foil', ambiguous), 'Traditional Foil');
  }
});

test('Mana Foil is identified without a coverage claim, and reviewed masks require exact identity', () => {
  const [exact, finish] = fixture('abyssal-mana');
  assert.equal(renderer.material(exact, finish).label, 'Mana Foil');
  assert.equal(renderer.material(exact, finish).profile, 'manafoil');
  assert.match(renderer.material(exact, finish).notice, /Exact placement is unverified/);
  const [control] = fixture('rhystic-regular');
  const mask = { version: 1, kind: 'border', printingId: control.id, finish: 'foil', language: 'en', inset: [7, 4, 7, 4] };
  assert.equal(renderer.borderMask(control, 'foil', mask), '7% 4% 7% 4%');
  assert.equal(renderer.borderMask(control, 'nonfoil', mask), '');
  assert.equal(renderer.borderMask(exact, 'foil', { ...mask, printingId: exact.id }), '');
  for (const override of [{ printingId: 'different-id' }, { language: 'ja' }, { version: 0 }, { inset: [9, -1, 5, 9] }]) {
    assert.equal(renderer.borderMask(control, 'foil', { ...mask, ...override }), '');
  }
});

test('independent manual viewing and lighting inputs share a bounded response', () => {
  const pose = [0.7, -0.6];
  assert.notDeepEqual(renderer.lightResponse(pose, [0, -.8]), renderer.lightResponse(pose, [.6, 0]));
  assert.deepEqual(renderer.lightResponse([null, Infinity], ['0', undefined]), renderer.lightResponse());
  assert.deepEqual(renderer.lightResponse([-99, 99], [-99, 99]), { x: 7, y: 93, incidence: 1 });
  const [card, finish] = fixture('smaug-gleaming');
  const src = 'https://cards.scryfall.io/normal/front/4/3/' + card.id + '.jpg';
  const html = renderer.markup({ card, finish, src });
  assert.match(html, /data-surface="gleaminggold" data-optics="illustrative"/);
  assert.doesNotMatch(renderer.markup({ card, finish, src: '' }), /ms-physical-reflection/);
});

test('decoded cached artwork enables the face, while failures and obsolete sources hide it', () => {
  const attributes = new Map();
  const image = {
    complete: true,
    naturalWidth: 488,
    src: 'https://cards.scryfall.io/normal/front/exact.jpg',
    currentSrc: 'https://cards.scryfall.io/normal/front/exact.jpg',
    closest: () => ({ toggleAttribute: (name, value) => attributes.set(name, value) })
  };
  assert.equal(renderer.artworkReady(image), true);
  assert.equal(attributes.get('data-art-ready'), true);
  image.src = 'https://cards.scryfall.io/normal/front/other.jpg';
  assert.equal(renderer.artworkReady(image), false);
  assert.equal(attributes.get('data-art-ready'), false);
  image.currentSrc = image.src;
  image.naturalWidth = 0;
  assert.equal(renderer.artworkReady(image), false);
  image.naturalWidth = 488;
  assert.equal(renderer.artworkReady(image), true);
});
