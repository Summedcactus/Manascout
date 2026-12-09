const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const vm = require("node:vm");
const { start, advertisementConsent } = require("../assets/js/infolinks.js");
const { createTracker, canonicalPath } = require("../assets/js/analytics.js");
const catalogue = require("../assets/js/guide-catalogue.js");

const read = path => readFileSync(path, "utf8");
const configWindow = {};
vm.runInNewContext(read("assets/js/ads-config.js"), { window: configWindow });
const production = configWindow.ManaScoutAdsConfig;
const approved = { ...production, enabled: true, approvalStatus: "approved" };
const cmp = "https://cdn-cookieyes.com/client_data/4008ba32bd192bfe35763f8b5ba535c4/script.js";
const infolinks = "https://resources.infolinks.com/js/infolinks_main.js";

function browser({ pathname = "/card/sol-ring/", config = production, state } = {}) {
  const document = new EventTarget();
  const attributes = new Set();
  const requests = [];
  let reloads = 0;
  document.documentElement = {
    hasAttribute: name => attributes.has(name),
    setAttribute: name => attributes.add(name)
  };
  document.createElement = tag => ({ tag });
  document.getElementById = id => requests.find(script => script.id === id);
  document.head = { append: script => requests.push(script) };
  const environment = {
    location: { pathname, reload: () => reloads++ }, document, ManaScoutAdsConfig: config,
    ManaScoutGuideCatalogue: catalogue, getCkyConsent: () => state
  };
  const update = (replacement, type = "cookieyes_consent_update", detail = {}) => {
    state = replacement;
    document.dispatchEvent(new CustomEvent(type, { detail }));
  };
  return { environment, requests, update, reloads: () => reloads };
}

const consent = (advertisement, analytics = false, acted = true) => ({
  isUserActionCompleted: acted, categories: { necessary: true, analytics, advertisement }
});

test("each public page has exactly one approved CMP tag first and one native settings button", () => {
  const pages = ["index.html", "404.html",
    ...["about", "card", "contact", "deck", "foil-lab", "original-mtg-printings", "privacy", "support", "terms"].map(dir => `${dir}/index.html`),
    ...catalogue.slugs.map(slug => `card/${slug}/index.html`)];
  for (const path of pages) {
    const html = read(path);
    assert.equal((html.match(/cdn-cookieyes\.com/g) || []).length, 1, path);
    assert.equal(html.match(/<script\b[^>]*>/i)[0],
      `<script id="cookieyes" type="text/javascript" async src="${cmp}">`, path);
    assert.match(html, /<script defer src="\/assets\/js\/cookie-settings\.js">/, path);
    assert.equal((html.match(/<button type="button" class="cky-banner-element">Cookie settings<\/button>/g) || []).length, 1, path);
    for (const asset of ["ads-config.js", "infolinks.js"]) {
      assert.equal(html.includes(`/assets/js/${asset}`), path.startsWith("card/"), path);
    }
    assert.ok(!html.includes(infolinks), path);
  }
  assert.doesNotMatch(read("google230ea5a7f96d4db1.html"), /cookieyes|infolinks/i);
  execFileSync("python", ["scripts/sync-consent.py", "--check"]);
});

test("production PID and WSID are centrally configured and declined or pending never serves", () => {
  assert.equal(production.provider, "infolinks");
  assert.equal(production.enabled, false);
  assert.equal(production.approvalStatus, "declined");
  assert.deepEqual({ ...production.infolinks }, { pid: 3450074, wsid: 0 });
  for (const config of [production, { ...production, enabled: true }, { ...production, enabled: true, approvalStatus: "pending" }, { ...approved, enabled: false },
    { ...approved, provider: "other" }, { ...approved, infolinks: { pid: "3450074", wsid: 0 } }, null]) {
    const page = browser({ config, state: consent(true) });
    start(page.environment);
    page.update(consent(true));
    assert.equal(page.requests.length, 0);
  }
});

test("missing, denied, analytics-only, and passive advertisement defaults never serve", () => {
  for (const state of [undefined, consent(false), consent(false, true), consent(true, false, false),
    consent("true"), { categories: { advertisement: true } }]) {
    const page = browser({ config: approved, state });
    start(page.environment);
    page.update(state, "cookieyes_banner_load");
    assert.equal(advertisementConsent(page.environment), false);
    assert.equal(page.requests.length, 0);
  }
  assert.equal(advertisementConsent({ getCkyConsent() { throw Error("CMP unavailable"); } }), false);
});

test("approved eligible archive and guide load the fixed HTTPS script once after consent", () => {
  for (const pathname of ["/card/", "/card/sol-ring/"]) {
    const page = browser({ pathname, config: approved });
    start(page.environment);
    assert.equal(page.requests.length, 0);
    page.update(consent(true), "cookieyes_consent_update");
    start(page.environment);
    page.update(consent(true), "cookieyes_banner_loaded");
    page.update(consent(true, true), "cookieyes_consent_update");
    assert.deepEqual(page.requests, [{ tag: "script", id: "ms-infolinks-provider", async: true, src: infolinks }]);
    assert.equal(page.environment.infolinks_pid, 3450074);
    assert.equal(page.environment.infolinks_wsid, 0);
  }
  const saved = browser({ config: approved, state: consent(true) });
  start(saved.environment);
  assert.equal(saved.requests.length, 1);
});

test("revoking advertisement consent stops the active provider on document reload", () => {
  const page = browser({ config: approved, state: consent(true) });
  start(page.environment);
  page.update(consent(false, true), "cookieyes_consent_update", { rejected: ["advertisement"] });
  page.update(consent(false, true));
  assert.equal(page.reloads(), 1);
  assert.equal(page.requests.length, 1);
});

test("only published editorial routes are eligible, even on approved consent", () => {
  for (const pathname of ["/", "/deck/", "/privacy/", "/terms/", "/about/", "/contact/", "/support/", "/original-mtg-printings/",
    "/404", "/404.html", "/google230ea5a7f96d4db1.html", "/card/missing/", "/card/sol-ring/extra"]) {
    const page = browser({ pathname, config: approved, state: consent(true) });
    start(page.environment);
    page.update(consent(true));
    assert.equal(page.requests.length, 0, pathname);
  }
});

test("Support leaves payments to the exact Ko-fi destination and bounds exit analytics", () => {
  const html = read("support/index.html");
  assert.match(html, /ManaScout remains free to use/);
  assert.match(html, /https:\/\/ko-fi\.com\/manascout111" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /<(?:form|input|iframe)\b|supporters? so far|fundraising target/i);
  assert.equal(canonicalPath("/support/"), "/support/");
  const hits = [];
  const tracker = createTracker({ adapter: payload => hits.push(payload) });
  const event = { surface: "support", provider: "kofi" };
  assert.equal(tracker.track("support_exit", event), true);
  for (const key of ["amount", "identity", "email", "payment_success", "query", "printingId", "deck"]) {
    assert.equal(tracker.track("support_exit", { ...event, [key]: "private" }), false);
  }
  assert.equal(tracker.track("support_exit", { ...event, surface: "arbitrary" }), false);
  assert.equal(tracker.track("support_exit", { ...event, provider: "arbitrary" }), false);
  assert.deepEqual(hits, [{ version: 1, event: "support_exit", properties: event }]);
});

test("privacy distinguishes active consent, disabled ads, disabled analytics and external payment", () => {
  const policy = read("privacy/index.html");
  assert.match(policy, /Last updated:\s+\d{1,2} [A-Z][a-z]+ \d{4}/);
  for (const text of ["uses CookieYes", "Necessary.", "Analytics.", "Advertisement.",
    "Ad serving is disabled", "Google Analytics 4 are disabled", "does not collect card numbers"]) {
    assert.ok(policy.includes(text), text);
  }
  const window = {};
  vm.runInNewContext(read("assets/js/analytics-config.js"), { window });
  assert.equal(window.ManaScoutAnalyticsConfig.enabled, false);
});
