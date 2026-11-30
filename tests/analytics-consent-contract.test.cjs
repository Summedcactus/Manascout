const assert = require('node:assert/strict');
const { test } = require('node:test');
const { startBrowserAnalytics, createPlausibleAdapter } = require('../assets/js/analytics.js');

const id = 'G-CONTRACT';
const ga4 = { enabled: true, provider: 'ga4', domain: 'manascout.co.uk', ga4MeasurementId: id };
const plausible = { ...ga4, provider: 'plausible' };
const event = () => ({ surface: 'home', exact_printing: false });
const granted = { isUserActionCompleted: true, categories: { analytics: true, advertisement: false } };
const rejected = { isUserActionCompleted: true, categories: { analytics: false, advertisement: true } };

function fixture({ state, config = ga4, navigator = {} } = {}) {
  const document = new EventTarget();
  const scripts = [];
  const requests = [];
  document.head = { append: tag => scripts.push(tag) };
  document.createElement = () => new EventTarget();
  document.referrer = 'https://example.org/private?email=private@example.org#private';
  document.querySelector = () => null;
  const window = new EventTarget();
  Object.assign(window, {
    document, navigator,
    location: new URL('https://manascout.co.uk/deck/?card=Private+Card&printing=private#draft'),
    getCkyConsent: () => state,
    fetch: (url, options) => requests.push([url, JSON.parse(options.body)])
  });
  const tracker = startBrowserAnalytics(config, window);
  const change = (value, detail = {}, type = 'cookieyes_consent_update') => {
    state = value;
    document.dispatchEvent(new CustomEvent(type, { detail }));
  };
  const commands = () => (window.dataLayer || []).map(args => [...args]);
  const events = () => commands().filter(([command]) => command === 'event');
  return { window, document, tracker, scripts, requests, change, commands, events };
}

test('disabled, missing-ID, passive, necessary-only, advertisement-only and rejected states load nothing', () => {
  const states = [undefined, rejected, { ...granted, isUserActionCompleted: false },
    { isUserActionCompleted: true, categories: { necessary: true } }];
  for (const state of states) {
    const page = fixture({ state });
    assert.equal(page.tracker.track('search_success', event()), false);
    page.change(state, {}, 'cookieyes_banner_load');
    assert.equal(page.window['ga-disable-' + id], true);
    assert.deepEqual(page.scripts, []);
    assert.deepEqual(page.commands(), []);
  }
  for (const config of [{ ...ga4, enabled: false }, { ...ga4, ga4MeasurementId: null }, { ...ga4, ga4MeasurementId: 'invalid' }]) {
    const page = fixture({ state: granted, config });
    assert.deepEqual(page.scripts, []);
    assert.equal(page.tracker.track('search_success', event()), false);
  }
});

test('late Analytics consent loads one tag and one canonical pageview without replay or automatic measurement', () => {
  const page = fixture();
  assert.equal(page.tracker.track('search_success', event()), false);
  page.change(granted, { accepted: ['analytics'] });
  assert.equal(page.scripts.length, 1);
  assert.equal(page.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id);
  assert.equal(page.scripts[0].referrerPolicy, 'no-referrer');
  assert.equal(page.tracker.track('search_success', event()), false);
  assert.deepEqual(page.commands()[0], ['consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
  }]);
  page.scripts[0].dispatchEvent(new Event('load'));
  assert.equal(page.tracker.track('search_success', { ...event(), query: 'Private Card' }), false);
  assert.equal(page.tracker.track('deck_import_complete', { import_format: 'csv', deck_format: 'commander', deck: 'secret' }), false);
  assert.equal(page.tracker.track('search_success', event()), true);
  assert.equal(page.tracker, startBrowserAnalytics(ga4, page.window));
  page.change(granted, { accepted: ['analytics', 'advertisement'] });
  page.window.dispatchEvent(new Event('pageshow'));
  assert.equal(page.scripts.length, 1);
  assert.equal(page.commands().filter(([command]) => command === 'config').length, 1);
  const settings = page.commands().find(([command]) => command === 'config')[2];
  assert.equal(settings.send_page_view, false);
  assert.equal(settings.allow_google_signals, false);
  assert.equal(settings.allow_ad_personalization_signals, false);
  assert.deepEqual(page.events().map(([, name]) => name), ['page_view', 'search_success']);
  for (const [, , data] of page.events()) {
    assert.equal(data.page_location, 'https://manascout.co.uk/deck/');
    assert.equal(data.page_referrer, 'https://example.org/');
  }
  assert.doesNotMatch(JSON.stringify(page.commands()), /Private|secret|printing=|#draft|private@/);
});

test('withdrawal dominates a stale positive snapshot, stops commands, and permits a later grant', () => {
  const page = fixture({ state: granted });
  page.scripts[0].dispatchEvent(new Event('load'));
  page.change(granted, { rejected: ['analytics'] });
  const sent = page.commands().length;
  assert.equal(page.window['ga-disable-' + id], true);
  assert.equal(page.tracker.track('search_success', event()), false);
  page.change(granted, { accepted: ['advertisement'] });
  assert.equal(page.tracker.track('search_success', event()), false);
  assert.equal(page.commands().length, sent);
  page.change(rejected);
  page.change(granted, { accepted: ['analytics'] });
  assert.equal(page.window['ga-disable-' + id], false);
  assert.equal(page.scripts.length, 1);
  assert.equal(page.tracker.track('search_success', event()), true);
  assert.deepEqual(page.events().map(([, name]) => name), ['page_view', 'search_success']);
});

test('withdrawal while the Google tag is loading prevents initialisation until a subsequent grant', () => {
  const page = fixture({ state: granted });
  page.change(rejected, { rejected: ['analytics'] });
  page.scripts[0].dispatchEvent(new Event('load'));
  assert.equal(page.commands().some(([command]) => command === 'config'), false);
  assert.deepEqual(page.events(), []);
  page.change(granted, { accepted: ['analytics'] });
  assert.equal(page.scripts.length, 1);
  assert.deepEqual(page.events().map(([, name]) => name), ['page_view']);
});

test('Do Not Track and Global Privacy Control override CookieYes for both transports', () => {
  for (const navigator of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) {
    for (const config of [ga4, plausible]) {
      const page = fixture({ state: granted, navigator, config });
      assert.equal(page.tracker.track('search_success', event()), false);
      assert.deepEqual(page.scripts, []);
      assert.deepEqual(page.requests, []);
    }
  }
});

test('Plausible cannot bypass consent and does not replay pre-consent events after a later grant', () => {
  const page = fixture({ state: rejected, config: plausible });
  assert.equal(createPlausibleAdapter(plausible, page.window), null);
  assert.equal(page.tracker.track('search_success', event()), false);
  page.change(granted, { accepted: ['analytics'] });
  const directAdapter = createPlausibleAdapter(plausible, page.window);
  assert.equal(page.tracker.track('search_success', event()), true);
  page.change(rejected, { rejected: ['analytics'] });
  assert.equal(directAdapter.pageview(), false);
  assert.equal(page.tracker.track('search_success', event()), false);
  page.change(granted, { accepted: ['analytics'] });
  assert.deepEqual(page.requests.map(([, body]) => body.name), ['pageview', 'Search Success']);
});

test('an existing Google tag is neither used nor overwritten', () => {
  const page = fixture();
  const other = [];
  page.window.dataLayer = other;
  page.change(granted, { accepted: ['analytics'] });
  assert.equal(page.window.dataLayer, other);
  assert.deepEqual(page.scripts, []);
  assert.equal(page.tracker.track('search_success', event()), false);
});
