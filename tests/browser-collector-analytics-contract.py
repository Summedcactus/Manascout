"""Exercise the static collector reference and consent lifecycle with no live analytics calls."""
import argparse
from collections import Counter
import json
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://manascout.co.uk"
RESOURCE = "/original-mtg-printings/"
WIDTHS = (320, 390, 768, 1024, 1440, 1920)
TEST_ID = "G-CONTRACT"
TAG = "https://www.googletagmanager.com/gtag/js?id=" + TEST_ID
HIT = "https://www.google-analytics.com/g/collect"
PLAUSIBLE = "https://plausible.io/api/event"
ADS = "https://resources.infolinks.com/js/infolinks_main.js"
CMP = """
window.fixtureConsent = window.initialConsent;
window.getCkyConsent = () => window.fixtureConsent;
window.changeConsent = (state, detail) => {
  window.fixtureConsent = state;
  document.dispatchEvent(new CustomEvent('cookieyes_consent_update', { detail }));
};
"""
TAG_FIXTURE = """
(() => {
  const tag = %s;
  const layer = window.dataLayer;
  const send = (name, values) => {
    if (window['ga-disable-' + tag]) return;
    fetch(%s, {method: 'POST', mode: 'no-cors', referrerPolicy: 'no-referrer',
      body: JSON.stringify({name, values})});
  };
  const read = ([command, name, values]) => {
    if (command === 'config' && values.send_page_view !== false) send('automatic_pageview', values);
    if (command === 'event') send(name, values);
  };
  for (const args of layer) read(args);
  const push = layer.push;
  layer.push = function(args) { read(args); return push.call(this, args); };
})();
""" % (json.dumps(TEST_ID), json.dumps(HIT))


def static_resource(browser, base, shots, width):
    with browser.new_context(viewport={"width": width, "height": 900}, java_script_enabled=False,
                             is_mobile=width <= 430, has_touch=width <= 430) as context:
        context.route("https://cdn-cookieyes.com/**", lambda route: route.abort())
        page = context.new_page()
        local_assets = []
        page.on("response", lambda response: local_assets.append((response.url, response.status))
                if response.url.startswith(base + "/assets/") else None)
        page.goto(base + "/card/")
        entry = page.get_by_role("region", name="Collector resources").get_by_role("link", name="Original MTG Printings")
        expect(entry).to_be_visible()
        entry.focus()
        entry.press("Enter")
        expect(page).to_have_url(base + RESOURCE)
        expect(page.get_by_role("heading", level=1)).to_have_text("Original MTG printings")
        expect(page.locator('link[rel="canonical"]')).to_have_attribute("href", ORIGIN + RESOURCE)
        expect(page.get_by_text("331 · ELD · EN")).to_be_visible()
        expect(page.locator(".first-printings-records dt")).to_have_count(5)
        expect(page.locator("time")).to_have_count(5)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        assert any(urlsplit(url).path.endswith("/first-printings.css") and status == 200 for url, status in local_assets)
        assert all(status < 400 for _, status in local_assets), local_assets
        if shots:
            page.screenshot(path=shots / f"first-printings-{width}.png", full_page=True)
        page.get_by_role("link", name="Brainstorm", exact=True).click()
        expect(page).to_have_url(base + "/card/brainstorm/")
        expect(page.get_by_role("heading", level=1)).to_be_visible()
    print(f"PASS {width}px keyboard discovery, static reference and exact guide link with JS disabled", flush=True)


def intercept(context, provider=None, initial=None, privacy=None):
    calls = Counter()
    payloads = []
    context.add_init_script("window.initialConsent = " + json.dumps(initial))
    if privacy:
        context.add_init_script(
            f"Object.defineProperty(navigator, {json.dumps(privacy[0])}, {{value:{json.dumps(privacy[1])}}});")

    def route_request(route):
        url = urlsplit(route.request.url)
        if url.hostname == "manascout.co.uk":
            file = (ROOT / url.path.lstrip("/")).resolve()
            if file.is_dir():
                file /= "index.html"
            if not file.is_relative_to(ROOT) or not file.is_file():
                route.fulfill(status=404, body="Fixture file missing")
            elif file.name == "analytics-config.js" and provider:
                config = {"enabled": True, "domain": "manascout.co.uk", "provider": provider,
                          "ga4MeasurementId": TEST_ID}
                route.fulfill(content_type="application/javascript",
                              body="window.ManaScoutAnalyticsConfig = Object.freeze(" + json.dumps(config) + ");")
            else:
                route.fulfill(content_type=mimetypes.guess_type(file)[0] or "text/plain", body=file.read_bytes())
        elif url.hostname == "cdn-cookieyes.com":
            route.fulfill(content_type="application/javascript", body=CMP)
        elif route.request.url == TAG:
            calls[TAG] += 1
            assert "referer" not in route.request.headers, route.request.headers
            route.fulfill(content_type="application/javascript", body=TAG_FIXTURE)
        elif route.request.url in (HIT, PLAUSIBLE):
            calls[route.request.url] += 1
            payloads.append(json.loads(route.request.post_data))
            route.fulfill(status=204)
        elif url.hostname in ("resources.infolinks.com", "www.googletagmanager.com",
                               "www.google-analytics.com", "plausible.io"):
            calls[route.request.url] += 1
            route.abort()
        else:
            route.abort()

    context.route("**/*", route_request)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    return page, calls, payloads, errors


def state(analytics=False, ads=False, acted=True):
    return {"isUserActionCompleted": acted,
            "categories": {"necessary": True, "analytics": analytics, "advertisement": ads}}


def change(page, value, *, accepted=(), rejected=()):
    page.evaluate("args => window.changeConsent(...args)",
                  [value, {"accepted": list(accepted), "rejected": list(rejected)}])


def event(page, private=False):
    return page.evaluate("""reject => ManaScoutAnalytics.track('search_success',
        {surface:'home',exact_printing:false,...(reject ? {query:'private-deck'} : {})})""", private)


def until(page, predicate):
    for _ in range(50):
        if predicate():
            return
        page.wait_for_timeout(30)
    assert predicate(), "Expected intercepted request did not arrive"


def consent_flows(browser):
    with browser.new_context() as context:
        page, calls, payloads, errors = intercept(context, "ga4")
        page.goto(ORIGIN + "/?q=private-deck&printing=private-id#private-comparison")
        assert not event(page)
        change(page, state(ads=True), accepted=("advertisement",), rejected=("analytics",))
        assert not calls and not event(page)
        change(page, state(analytics=True), accepted=("analytics",))
        until(page, lambda: calls[HIT] == 1)
        assert calls[TAG] == 1 and payloads[0]["name"] == "page_view" and calls[ADS] == 0
        assert not event(page, private=True)
        assert event(page)
        until(page, lambda: calls[HIT] == 2)
        change(page, state(analytics=True), rejected=("analytics",))
        assert not event(page) and page.evaluate("window['ga-disable-G-CONTRACT'] === true")
        change(page, state(ads=True), accepted=("advertisement",), rejected=("analytics",))
        assert not event(page)
        change(page, state(analytics=True, ads=True), accepted=("analytics", "advertisement"))
        assert event(page)
        until(page, lambda: calls[HIT] == 3)
        page.evaluate("history.replaceState({}, '', '/?q=another-private#state')")
        page.evaluate("window.dispatchEvent(new Event('pageshow'))")
        assert calls == {TAG: 1, HIT: 3}, calls
        assert [item["name"] for item in payloads] == ["page_view", "search_success", "search_success"]
        assert all(item["values"]["page_location"] == ORIGIN + "/" for item in payloads)
        assert "private" not in json.dumps(payloads) and not errors, errors
    print("PASS late GA4 grant, withdrawal and regrant with one tag, one pageview and two bounded actions", flush=True)

    for provider, privacy in [(None, None), ("ga4", ("doNotTrack", "1")),
                              ("ga4", ("globalPrivacyControl", True)),
                              ("plausible", ("globalPrivacyControl", True))]:
        with browser.new_context() as context:
            page, calls, _, errors = intercept(context, provider, initial=state(analytics=True, ads=True), privacy=privacy)
            page.goto(ORIGIN + RESOURCE)
            assert not event(page) and not calls and not errors
    print("PASS disabled production settings, DNT and GPC with affirmative mock choices produce zero requests", flush=True)

    with browser.new_context() as context:
        page, calls, payloads, errors = intercept(context, "plausible", initial=state(ads=True))
        page.goto(ORIGIN + "/card/?private=abc#private")
        assert not calls and not event(page)
        change(page, state(analytics=True), accepted=("analytics",))
        assert event(page)
        until(page, lambda: calls[PLAUSIBLE] == 2)
        change(page, state(), rejected=("analytics",))
        assert not event(page)
        assert calls == {PLAUSIBLE: 2}
        assert [item["name"] for item in payloads] == ["pageview", "Search Success"]
        assert all(item["url"] == ORIGIN + "/card/" for item in payloads)
        assert "private" not in json.dumps(payloads) and not errors
    print("PASS Plausible requires Analytics consent and stops on withdrawal", flush=True)

    with browser.new_context() as context:
        page, calls, payloads, errors = intercept(context, "ga4", initial=state(analytics=True))
        page.goto(ORIGIN + "/deck/?card=private-deck#private-hash")
        until(page, lambda: calls[HIT] == 1)
        expect(page.locator('link[rel="canonical"]')).to_have_attribute("href", ORIGIN + "/deck/")
        expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex,follow")
        assert payloads[0]["values"]["page_location"] == ORIGIN + "/deck/"
        assert "private" not in json.dumps(payloads) and not errors
    print("PASS saved Analytics consent on Deck preserves canonical identity and noindex query handling", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8785")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for width in WIDTHS:
            static_resource(browser, args.base_url, args.screenshots, width)
        consent_flows(browser)
        browser.close()


if __name__ == "__main__":
    main()
