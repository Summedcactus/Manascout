const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const { retailers, merchantIds, linksFor } = require("../assets/js/retailers.js");
const productionAnalytics = require("../assets/js/analytics.js");

// Keep the opt-in analytics schema covered with an isolated merchant allowlist.
const analyticsModule = { exports: {} };
const loadAnalytics = vm.runInThisContext(
  "(function(module, require) { " + readFileSync("assets/js/analytics.js", "utf8") + "\n})"
);
loadAnalytics(analyticsModule, path => path === "./retailers.js"
  ? { merchantIds: ["fixture-retailer"] } : require("../assets/js/" + path));
const { createTracker, createGA4Adapter, createPlausibleAdapter } = analyticsModule.exports;

const origin = "https://manascout.co.uk";
const id = "c4300d24-1cae-4dd5-be7e-38cc677cf5bd";
const input = { merchant: "fixture-retailer", guide: "sol-ring", printingId: id, finish: "nonfoil" };

test("unverified retailers and removed marketplace never create a purchase or affiliate action", () => {
  assert.deepEqual(merchantIds, []);
  assert.equal(Object.hasOwn(retailers, "cardmarket"), false);
  assert.equal(retailers["magic-madhouse"].search, null);
  assert.equal(retailers["chaos-cards"].search, null);
  for (const uri of ["https://www.cardmarket.com/en/Magic/Products/Singles/Revised/Sol-Ring",
    "https://magicmadhouse.co.uk/example", "https://www.chaoscards.co.uk/example",
    "javascript:alert(1)", undefined]) {
    const card = { name: 'A "quoted" card & finish', purchase_uris: { cardmarket: uri, retailer: uri } };
    assert.deepEqual(linksFor(card, { cardmarket: { ref: "test-only" } }), []);
  }
  assert.deepEqual(linksFor({}), []);
});

test("current merchant allowlist rejects all known retailers even with analytics consent", () => {
  let calls = 0;
  const tracker = productionAnalytics.createTracker({ adapter: () => calls++ });
  for (const merchant of ["cardmarket", "magic-madhouse", "chaos-cards", "scryfall", "fixture-retailer"]) {
    assert.equal(tracker.trackMerchantExit({ ...input, merchant }), false);
  }
  assert.equal(calls, 0);
});

test("merchant exit is shared with Plausible and only projects configured merchant and bounded properties", () => {
  const requests = [];
  const environment = {
    location: { pathname: "/card/sol-ring/", protocol: "https:", hostname: "manascout.co.uk" },
    getCkyConsent: () => ({ isUserActionCompleted: true, categories: { analytics: true } }),
    fetch: (url, options) => requests.push({ url, body: JSON.parse(options.body) })
  };
  const config = { enabled: true, provider: "plausible", domain: "manascout.co.uk" };
  const tracker = createTracker({ adapter: createPlausibleAdapter(config, environment) });
  assert.equal(tracker.trackMerchantExit(input), true);
  assert.deepEqual(requests[0], { url: "https://plausible.io/api/event", body: {
    domain: "manascout.co.uk", name: "Merchant Exit", url: origin + "/card/sol-ring/",
    props: { merchant: "fixture-retailer", guide: "sol-ring", exact_printing: true, finish: "nonfoil" }
  } });
  for (const merchant of ["cardmarket", "magic-madhouse", "chaos-cards", "scryfall", "unknown"]) {
    assert.equal(tracker.trackMerchantExit({ ...input, merchant }), false);
  }
  assert.equal(tracker.trackMerchantExit({ ...input, printingId: "private card text" }), false);
  assert.equal(requests.length, 1);
});

const testId = "G-" + "TESTONLY",
  config = { enabled: true, provider: "ga4", domain: "manascout.co.uk", ga4MeasurementId: testId };

function googleEnvironment() {
  const commands = [];
  const environment = {
    location: {
      protocol: "https:", hostname: "manascout.co.uk", pathname: "/deck/",
      get href() { throw Error("Raw URL must stay local"); },
      get search() { throw Error("Query must stay local"); },
      get hash() { throw Error("Hash must stay local"); }
    },
    document: { referrer: "https://example.org/private?deck=secret#comparison" },
    getCkyConsent: () => ({ isUserActionCompleted: true, categories: { analytics: true } }),
    ManaScoutAnalyticsConsent: { ga4Ready: () => true },
    gtag: (...args) => commands.push(args)
  };
  return { commands, environment };
}

test("GA4 commands require a configured route, public measurement ID and consent-managed readiness", () => {
  const { commands, environment } = googleEnvironment();
  for (const patch of [{ enabled: false }, { ga4MeasurementId: null }, { ga4MeasurementId: "invalid" }, { domain: "example.org" }]) {
    assert.equal(createGA4Adapter({ ...config, ...patch }, environment), null);
  }
  for (const patch of [
    { location: { protocol: "https:", hostname: "manascout.co.uk", pathname: "/unknown/" } },
    { ManaScoutAnalyticsConsent: undefined }, { ManaScoutAnalyticsConsent: { ga4Ready: () => false } },
    { gtag: undefined }, { navigator: { globalPrivacyControl: true } }, { navigator: { doNotTrack: "1" } }
  ]) assert.equal(createGA4Adapter(config, { ...environment, ...patch }), null);
  assert.deepEqual(commands, []);
});

test("consented GA4 receives canonical identity and validated fields and stops on route or consent change", () => {
  const { commands, environment } = googleEnvironment();
  const adapter = createGA4Adapter(config, environment);
  const tracker = createTracker({ adapter });
  assert.equal(adapter.pageview(), true);
  assert.equal(tracker.trackMerchantExit(input), true);
  assert.equal(tracker.track("search_success", { surface: "home", exact_printing: true, query: "private" }), false);
  assert.equal(tracker.track("deck_import_complete", { import_format: "text", deck_format: "commander", deck: ["private"] }), false);
  const identity = { page_location: origin + "/deck/", page_referrer: "https://example.org/", page_title: "ManaScout" };
  assert.deepEqual(commands, [
    ["config", testId, { ...identity, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false }],
    ["event", "page_view", { ...identity, send_to: testId }],
    ["event", "merchant_exit", { ...identity, send_to: testId, merchant: "fixture-retailer", guide: "sol-ring", exact_printing: true, finish: "nonfoil" }]
  ]);
  environment.location.pathname = "/about/";
  assert.equal(adapter.pageview(), false);
  environment.location.pathname = "/deck/";
  environment.ManaScoutAnalyticsConsent.ga4Ready = () => false;
  assert.equal(tracker.trackMerchantExit(input), false);
  assert.equal(commands.length, 3);
});

test("released analytics settings cannot send a request, even with a ready GA4 bridge", () => {
  let effects = 0;
  const effect = () => { effects++; };
  const context = vm.createContext({ URL, window: {
    location: { protocol: "https:", hostname: "manascout.co.uk", pathname: "/card/sol-ring/" },
    gtag: effect, fetch: effect, navigator: { sendBeacon: effect },
    ManaScoutAnalyticsConsent: { ga4Ready: () => true }
  } });
  for (const script of ["guide-catalogue", "retailers", "analytics-config", "analytics"]) {
    vm.runInContext(readFileSync(`assets/js/${script}.js`, "utf8"), context);
  }
  assert.equal(context.window.ManaScoutAnalyticsConfig.enabled, false);
  assert.equal(context.window.ManaScoutAnalyticsConfig.ga4MeasurementId, null);
  assert.equal(vm.runInContext(
    "window.ManaScoutAnalytics.trackMerchantExit({merchant: 'cardmarket', guide: 'sol-ring', finish: 'nonfoil'})",
    context), false);
  assert.equal(effects, 0);
});
