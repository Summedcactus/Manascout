"""Test the weekly funnel, Support, and CookieYes/Infolinks gates using intercepted providers."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import runpy
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
SMAUG = PRODUCT["SMAUG_RECORDS"][0]
CMP = "https://cdn-cookieyes.com/client_data/4008ba32bd192bfe35763f8b5ba535c4/script.js"
ADS = "https://resources.infolinks.com/js/infolinks_main.js"
KOFI = "https://ko-fi.com/manascout111"
GUIDE = "/card/smaug-the-magnificent/"
WIDTHS = (390, 768, 1024, 1440, 1920)
PAGES = ("/", "/card/", GUIDE, "/card/sol-ring/", "/support/", "/about/", "/privacy/", "/deck/")

# CookieYes owns the production dialog. This small mock reproduces the
# documented API, lifecycle events, and an openable narrow-screen dialog.
COOKIEYES_FIXTURE = """
window.testConsent = window.initialConsent || {acted: false, analytics: false, ads: false};
window.getCkyConsent = () => ({
  isUserActionCompleted: window.testConsent.acted,
  categories: {necessary: true, analytics: window.testConsent.analytics, advertisement: window.testConsent.ads}
});
window.setTestConsent = choices => {
  window.testConsent = choices;
  document.dispatchEvent(new CustomEvent('cookieyes_consent_update', {
    detail: {rejected: choices.ads ? [] : ['advertisement']}
  }));
};
function mountPreferences() {
  const dialog = document.createElement('dialog');
  dialog.id = 'cookieyes-fixture';
  dialog.style.cssText = 'inset:auto 0 12px;margin:0 auto;width:calc(100% - 32px);max-width:500px;' +
    'box-sizing:border-box;border:1px solid #5c4f55;border-radius:12px;padding:16px;background:#17151a;color:#f1f0f2';
  dialog.innerHTML = '<h2>Cookie preferences</h2><p>Necessary · Analytics · Advertisement</p>' +
    '<form method="dialog"><button>Close preferences</button></form>';
  document.body.append(dialog);
  for (const button of document.querySelectorAll('.cky-banner-element')) {
    button.addEventListener('click', () => dialog.showModal());
  }
  document.dispatchEvent(new CustomEvent('cookieyes_banner_load'));
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountPreferences, {once: true});
} else {
  mountPreferences();
}
"""


def configure(context, artwork, approved=False, initial=None):
    PRODUCT["install"](context, artwork, PRODUCT["SMAUG_RECORDS"])
    if initial is not None:
        context.add_init_script("window.initialConsent = " + json.dumps(initial))

    def cookieyes(route):
        assert route.request.url == CMP
        route.fulfill(content_type="application/javascript", body=COOKIEYES_FIXTURE)

    def approved_config(route):
        config = route.fetch().text()
        config, enabled = re.subn(r'\benabled:\s*false\b', 'enabled: true', config)
        config, status = re.subn(r'\bapprovalStatus:\s*"[^"\n]+"', 'approvalStatus: "approved"', config)
        assert enabled == status == 1
        route.fulfill(content_type="application/javascript", body=config)

    context.route(CMP, cookieyes)
    context.route(ADS, lambda route: route.fulfill(content_type="application/javascript",
        body="window.testInfolinks = [window.infolinks_pid, window.infolinks_wsid];"))
    context.route(KOFI, lambda route: route.fulfill(body="Ko-fi external checkout fixture"))
    if approved:
        context.route(lambda url: urlsplit(url).path == "/assets/js/ads-config.js", approved_config)
    requests = Counter()
    context.on("request", lambda request: requests.update([request.url]))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    return page, requests, errors


def consent(page, *, ads, analytics=False, acted=True):
    page.evaluate("state => window.setTestConsent(state)",
                  {"ads": ads, "analytics": analytics, "acted": acted})


def no_analytics(requests):
    assert not [url for url in requests if any(host in url for host in
        ("plausible.io", "googletagmanager.com", "google-analytics.com", "analytics.google.com"))]


def inspect_layout(browser, base, width, artwork, screenshots):
    with browser.new_context(viewport={"width": width, "height": 900}, is_mobile=width == 390,
                             has_touch=width == 390, reduced_motion="reduce") as context:
        page, requests, errors = configure(context, artwork)
        for path in PAGES:
            page.goto(base + path)
            expect(page.locator("script#cookieyes")).to_have_attribute("src", CMP)
            expect(page.locator("script#cookieyes")).to_have_count(1)
            expect(page.get_by_role("heading", level=1)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, path)
            assert requests[CMP] >= 1
        assert requests[CMP] == len(PAGES), requests
        consent(page, ads=True)
        assert requests[ADS] == 0
        no_analytics(requests)
        for path in ("/privacy/", "/support/"):
            page.goto(base + path)
            settings = page.get_by_role("button", name="Cookie settings")
            settings.focus()
            settings.press("Enter")
            expect(page.get_by_role("dialog")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if screenshots and width in (390, 1440) and path == "/support/":
                page.screenshot(path=screenshots / f"cookie-settings-mock-{width}.png")
            page.get_by_role("button", name="Close preferences").click()
        assert not errors, errors
        print(f"PASS {width}px eight routes, one CMP per document, settings keyboard access and no overflow", flush=True)


def inspect_weekly(browser, base, artwork, screenshots):
    for width in (390, 1440):
        with browser.new_context(viewport={"width": width, "height": 900}, is_mobile=width == 390,
                                 has_touch=width == 390, reduced_motion="no-preference") as context:
            page, _, errors = configure(context, artwork)
            historical = (ROOT / "tests/fixtures/weekly-hoard.fixture").read_text()

            def historical_home(route):
                response = route.fetch()
                html, count = re.subn(r'<article[^>]+id="card-of-the-week"[^>]*>[\s\S]*?</article>',
                                      lambda _: historical, response.text(), count=1)
                assert count == 1
                route.fulfill(response=response, body=html)

            page.route(base + "/", historical_home)
            page.goto(base + "/")
            feature = page.locator("#card-of-the-week")
            expect(feature).to_have_attribute("data-weekly-printing-id", SMAUG["id"])
            expect(feature).to_contain_text("approximately 500 copies of the Gleaming Gold headliner, HOB #249")
            expect(page.get_by_role("link", name="Week 009 · Cosmic Spider-Man")).to_be_visible()
            surface = feature.locator(".ms-physical")
            gold = PRODUCT["physical"](surface, "gleaminggold", True)
            assert gold != "none"
            floating = feature.locator(".weekly-card-float")
            expect(floating).to_be_visible()
            floating.evaluate("node => node.scrollIntoView({block:'center',behavior:'instant'})")
            page.wait_for_function("""() => document.querySelector('#card-of-the-week .weekly-card-float')
                ?.getAnimations().some(animation => animation.playState === 'running')""")
            box = surface.bounding_box()
            x, y = box["x"] + box["width"] * .73, box["y"] + box["height"] * .35
            if width == 390:
                touch = context.new_cdp_session(page)
                touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                expect(feature).to_have_attribute("data-weekly-interacting", "true")
                touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            else:
                page.mouse.move(x, y)
                expect(feature).to_have_attribute("data-weekly-interacting", "true")
                page.mouse.move(5, 5)
            expect(feature).to_have_attribute("data-weekly-presentation", "idle")
            page.emulate_media(reduced_motion="reduce")
            assert not floating.evaluate("node => node.getAnimations().some(anim => anim.playState === 'running')")
            assert feature.locator(".ms-physical-reflection").evaluate(
                "node => getComputedStyle(node).visibility === 'visible' && getComputedStyle(node).backgroundImage !== 'none'")
            if screenshots:
                # Crop the feature without the sticky header in the component capture.
                feature.screenshot(path=screenshots / f"smaug-week-10-{width}.png",
                                   style=".site-header { visibility: hidden; }")
            feature.get_by_role("link", name="Read the Smaug printing guide").click()
            result = urlsplit(page.url)
            assert result.path == GUIDE and result.fragment == "card-details", result
            params = parse_qs(result.query)
            assert params.get("printing") == [SMAUG["id"]] and params.get("finish") == ["foil"], params
            selected = page.locator("#card-details .ms-physical")
            expect(selected).to_have_attribute("data-surface", "gleaminggold")
            assert selected.get_attribute("data-ms-physical").startswith(SMAUG["id"])
            page.goto(base + "/")
            feature.get_by_role("link", name="Build a deck with Smaug").click()
            page.wait_for_url(f"{base}/deck/**")
            expect(page.locator("#card-preview[open] #preview-id")).to_have_text(SMAUG["id"])
            expect(page.locator("#card-preview .ms-physical")).to_have_attribute("data-surface", "gleaminggold")
            assert not errors, errors
            print(f"PASS {width}px Smaug guide and Deck handoffs, archive, foil and motion", flush=True)


def inspect_gates(browser, base, artwork):
    cases = (
        ("production approval status + Advertisement", False, "/card/", True, True, True, 0),
        ("approved + Necessary", True, "/card/sol-ring/", False, False, False, 0),
        ("approved + Analytics only", True, "/card/sol-ring/", False, True, True, 0),
        ("approved + Advertisement rejected", True, GUIDE, False, False, True, 0),
        ("approved + passive Advertisement default", True, GUIDE, True, False, False, 0),
        ("approved + new Advertisement grant", True, GUIDE, True, False, True, 1),
        ("approved + saved Advertisement grant", True, "/card/", True, False, True, 1),
    )
    for label, approved, path, ads, analytics, acted, expected in cases:
        with browser.new_context(reduced_motion="reduce") as context:
            saved = None if expected != 1 or path != "/card/" else {"ads": ads, "analytics": analytics, "acted": acted}
            page, requests, errors = configure(context, artwork, approved, initial=saved)
            page.goto(base + path)
            consent(page, ads=ads, analytics=analytics, acted=acted)
            if expected:
                expect(page.locator("#ms-infolinks-provider")).to_have_count(1)
                page.wait_for_function("window.testInfolinks?.join(',') === '3450074,0'")
            for _ in range(3):
                consent(page, ads=ads, analytics=analytics, acted=acted)
            assert requests[ADS] == expected and page.locator("#ms-infolinks-provider").count() == expected, requests
            no_analytics(requests)
            assert not errors, errors
        print(f"PASS {label}, {expected} provider request{'s' if expected != 1 else ''}", flush=True)

    with browser.new_context(reduced_motion="reduce") as context:
        saved = {"ads": True, "analytics": True, "acted": True}
        page, requests, errors = configure(context, artwork, approved=True, initial=saved)
        for path in ("/", "/deck/", "/privacy/", "/terms/", "/about/", "/contact/", "/support/",
                     "/404.html", "/google230ea5a7f96d4db1.html"):
            page.goto(base + path)
            if not path.startswith("/google"):
                consent(page, ads=True, analytics=True)
            assert requests[ADS] == 0 and page.locator("#ms-infolinks-provider").count() == 0
        no_analytics(requests)
        assert not errors, errors
    print("PASS approved + accepted on nine excluded routes, 0 provider requests", flush=True)


def inspect_support_and_questions(browser, base, artwork, screenshots):
    with browser.new_context(viewport={"width": 390, "height": 900}, is_mobile=True, has_touch=True,
                             reduced_motion="reduce") as context:
        page, requests, errors = configure(context, artwork)
        page.goto(base + "/")
        page.get_by_role("link", name="Support ManaScout", exact=True).click()
        expect(page).to_have_url(base + "/support/")
        expect(page.get_by_text("ManaScout remains free to use.", exact=False)).to_be_visible()
        if screenshots:
            page.screenshot(path=screenshots / "support-390.png")
        with context.expect_page() as popup:
            page.get_by_role("link", name="Support ManaScout on Ko-fi").click()
        popup.value.wait_for_url(KOFI)
        assert requests[KOFI] == 1 and requests[ADS] == 0
        no_analytics(requests)
        page.goto(base + "/card/")
        questions = page.get_by_role("region", name="Popular collector questions")
        expect(questions.get_by_role("link")).to_have_count(5)
        questions.get_by_role("link", name="How many Gleaming Gold Smaug cards were printed?").click()
        expect(page).to_have_url(base + GUIDE + "#smaug-the-magnificent-art-heading")
        expect(page.locator("#smaug-the-magnificent-art-heading")).to_be_visible()
        assert not errors, errors
    print("PASS Support external Ko-fi payment and existing collector-question guide link", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8784")
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for width in WIDTHS:
            inspect_layout(browser, args.base_url, width, args.artwork, args.screenshots)
        inspect_weekly(browser, args.base_url, args.artwork, args.screenshots)
        inspect_gates(browser, args.base_url, args.artwork)
        inspect_support_and_questions(browser, args.base_url, args.artwork, args.screenshots)
        browser.close()


if __name__ == "__main__":
    main()
