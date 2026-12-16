"""Staged pricing, exact query-state, direct entry and dependency failure contracts."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import runpy
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
SPOCK = PRODUCT["SPOCK"][:]
ALPHA = PRODUCT["CARDS"][5]
GUIDE = "/card/mr-spock-science-officer/"
FX = "https://api.frankfurter.dev/v2/rate/"
CATALOGUE = "https://api.scryfall.com/cards/"
CANONICAL = "https://manascout.co.uk"
WHEN = datetime(2026, 12, 1, 16, tzinfo=timezone.utc)

# Keep verified printing identities and finishes. Synthetic prices isolate the pricing policies.
BASE = {**SPOCK[0], "prices": {"eur": "4.00", "usd": "5.00", "eur_foil": "90.00", "usd_foil": "80.00"}}
ALTERNATE = {**SPOCK[1], "prices": {"eur": "40.00", "usd": "50.00", "eur_foil": None, "usd_foil": "3.00"},
             "purchase_uris": {"cardmarket": "https://www.cardmarket.com/en/Magic/Products/Singles/Star-Trek/Mr-Spock"}}
SURGE = {**SPOCK[3], "prices": {"eur": "3.00", "usd": "0", "eur_foil": "20.00", "usd_foil": "30.00"}}
OTHER = [{**card, "prices": {}} for card in [SPOCK[2], SPOCK[4]]]
CARDS = [BASE, ALTERNATE, SURGE, *OTHER, ALPHA]


def setup(browser, width, art):
    context = browser.new_context(viewport={"width": width, "height": 900}, is_mobile=width < 500,
                                  has_touch=width < 500, reduced_motion="reduce")
    PRODUCT["install"](context, art)
    by_id = {card["id"]: card for card in CARDS}
    def catalogue(route):
        request = urlsplit(route.request.url)
        if request.path == "/cards/search" and BASE["oracle_id"] in parse_qs(request.query).get("q", [""])[0]:
            records = [card for card in CARDS if card["oracle_id"] == BASE["oracle_id"]]
            route.fulfill(json={"data": records, "total_cards": len(records), "has_more": False})
        elif request.path == "/cards/named" and BASE["name"] in parse_qs(request.query).get("exact", []):
            route.fulfill(json=BASE)
        elif request.path.removeprefix("/cards/") in by_id:
            route.fulfill(json=by_id[request.path.removeprefix("/cards/")])
        else:
            route.fallback()
    context.route(CATALOGUE + "**", catalogue)
    page = context.new_page()
    page.clock.set_fixed_time(WHEN)
    errors, providers = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    context.on("request", lambda request: providers.append(request.url) if any(site in request.url
        for site in ("infolinks.com", "googletagmanager.com", "google-analytics.com", "plausible.io")) else None)
    return context, page, errors, providers


def url(card, finish="nonfoil", path=GUIDE):
    return path + "?" + urlencode({**({"q": card["name"]} if path == "/" else {}),
                                   "printing": card["id"], "finish": finish})


def selected(page, card, finish):
    expect(page.locator("#card-details [data-ms-physical]").first).to_have_attribute("data-ms-physical", card["id"])
    params = parse_qs(urlsplit(page.url).query)
    assert params.get("printing") == [card["id"]] and params.get("finish") == [finish], page.url


def rates(browser, args):
    for case in ("eur-failed", "usd-pending", "both-unavailable"):
        context, page, errors, providers = setup(browser, 390, args.artwork)
        with context:
            calls, delayed = [], []
            def fx(route):
                currency = urlsplit(route.request.url).path.split("/")[-2]
                calls.append(currency)
                if case == "both-unavailable" or case == "eur-failed" and currency == "EUR":
                    route.fulfill(status=503, json={"error": "service unavailable"})
                elif case == "usd-pending" and currency == "USD":
                    delayed.append(route)
                else:
                    route.fulfill(json={"base": currency, "quote": "GBP", "date": "2026-12-01",
                                        "rate": .80 if currency == "EUR" else .75})
            context.route(FX + "**", fx)
            page.goto(args.base_url + url(BASE), wait_until="domcontentloaded")
            selected(page, BASE, "nonfoil")
            expected = {"eur-failed": "Est. £3.75", "usd-pending": "Est. £3.20", "both-unavailable": "Price unavailable"}
            expect(page.locator("[data-selected-price]")).to_have_text(expected[case])
            table = page.get_by_role("table", name="Printing catalogue records")
            expect(table).to_be_visible()
            surge_row = table.locator(f'tr[data-record-id="{SURGE["id"]}"]')
            surge = {"eur-failed": "Est. £22.50", "usd-pending": "Est. £16.00", "both-unavailable": "Price unavailable"}
            expect(surge_row.locator(".ms-print-prices")).to_contain_text("Surge Foil " + surge[case])
            expect(surge_row.locator(".ms-print-prices")).not_to_contain_text("€3.00")
            expect(table.locator(f'tr[data-record-id="{OTHER[0]["id"]}"]')).to_contain_text("Price unavailable")
            page.get_by_text("English printing highlights", exact=True).click()
            cheapest = page.locator('[data-snapshot="cheapest-foil"]')
            if case == "both-unavailable":
                expect(cheapest).to_be_disabled()
                expect(cheapest).not_to_contain_text("£0.00")
                page.locator(".ms-archive-options summary").click()
                expect(page.locator('#printing-sort option[value="price-asc"]')).to_have_js_property("disabled", True)
                expect(page.locator(".ms-archive-options")).to_contain_text("GBP estimates are unavailable")
            else:
                expect(cheapest).to_contain_text("Est. £2.25" if case == "eur-failed" else "Est. £16.00")
                page.locator("#ms-selected-finish").select_option("foil")
                page.locator('[data-snapshot="cheapest"]').click()
                selected(page, BASE, "nonfoil")
                expect(page.locator("#ms-selected-finish")).to_have_value("nonfoil")
                page.locator('[data-snapshot="all"]').click()
                page.locator(".ms-archive-options summary").click()
                page.locator("#printing-finish-filter").select_option("foil")
                page.locator("#printing-sort").select_option("price-asc")
                first = ALTERNATE if case == "eur-failed" else SURGE
                expect(table.locator("tbody tr").first).to_have_attribute("data-record-id", first["id"])
                if args.screenshots and case == "eur-failed":
                    table.scroll_into_view_if_needed()
                    page.screenshot(path=args.screenshots / "finish-price-sort-390.png")
            assert sorted(calls) == ["EUR", "USD"] and not errors and not providers, (calls, errors, providers)
            if delayed:
                delayed[0].abort()
            print("PASS FX", case, flush=True)


def malformed_and_outages(browser, args):
    context, page, errors, providers = setup(browser, 390, args.artwork)
    with context:
        for tail, message in (
            ("?printing=bad", "invalid printing ID"),
            (f'?printing={BASE["id"]}&finish=texturedfoil', "unrecognised finish"),
            (f'?printing={BASE["id"]}&finish=etched', "finish is not available"),
            (f'?printing={ALPHA["id"]}&finish=nonfoil', "belongs to a different card"),
        ):
            page.goto(args.base_url + GUIDE + tail, wait_until="domcontentloaded")
            expect(page.locator("#card-details")).to_contain_text(message)
            expect(page.locator("main h1")).to_be_visible()
            expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + GUIDE)
            assert urlsplit(page.url).query == tail[1:]
        page.goto(args.base_url + GUIDE + "?printing=bad", wait_until="domcontentloaded")
        expect(page.locator("#card-details")).to_contain_text("invalid printing ID")
        page.locator(f'a[href^="?printing={BASE["id"]}"]').first.press("Enter")
        selected(page, BASE, "nonfoil")
        expect(page.locator("#ms-card-information")).to_be_attached()
        page.go_back()
        expect(page.locator("#card-details")).to_contain_text("invalid printing ID")
        expect(page.locator("#ms-card-information")).to_have_count(0)
        page.goto(args.base_url + "/?q=Sol+Ring&printing=malformed", wait_until="domcontentloaded")
        expect(page.locator('#card-details [role="alert"]')).to_contain_text("invalid printing ID")
        expect(page.locator("meta[name=robots]")).to_have_attribute("content", "noindex,follow")
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + "/")

        endpoint = CATALOGUE + BASE["id"]
        requests = []
        def offline(route):
            requests.append(route.request.url)
            route.abort()
        page.route(endpoint, offline)
        page.goto(args.base_url + url(BASE))
        expect(page.locator("#card-details")).to_contain_text("Your exact link has been kept")
        expect(page.locator("main .hero-copy").first).to_be_visible()
        assert len(requests) == 1
        page.unroute(endpoint, offline)
        page.get_by_role("button", name="Retry this printing").click()
        selected(page, BASE, "nonfoil")

        page.route(endpoint, lambda route: route.fulfill(status=429, headers={"Retry-After": "10"}, json={"object": "error"}))
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#card-details")).to_contain_text("rate limiting")
        expect(page.get_by_role("button", name="Retry this printing")).to_be_visible()
        page.unroute(endpoint)

        context.route("https://cards.scryfall.io/**", lambda route: route.abort())
        page.reload(wait_until="domcontentloaded")
        selected(page, BASE, "nonfoil")
        expect(page.locator("[data-ms-art-status]")).to_contain_text("Artwork could not load")
        expect(page.locator("main .hero-copy").first).to_be_visible()

        mismatch = "/deck/?" + urlencode({"card": "Sol Ring", "printing": BASE["id"], "finish": "foil"})
        page.goto(args.base_url + mismatch, wait_until="domcontentloaded")
        expect(page.locator("#selection-error-message")).to_contain_text("do not match")
        expect(page.locator("meta[name=robots]")).to_have_attribute("content", "noindex,follow")
        assert not errors and not providers, (errors, providers)
        print("PASS malformed exact state, mismatch, offline retry, 429, artwork failure and Deck error", flush=True)


def consent_failure(browser, args):
    context, page, errors, providers = setup(browser, 390, args.artwork)
    with context:
        pending = []
        context.route("https://cdn-cookieyes.com/**", lambda route: pending.append(route))
        page.goto(args.base_url + url(BASE), wait_until="domcontentloaded")
        expect(page.locator("main h1")).to_be_visible()
        selected(page, BASE, "nonfoil")
        assert len(pending) == 1
        settings = page.get_by_role("button", name="Cookie settings")
        settings.press("Enter")
        expect(page.locator("[data-cookie-settings-status]")).to_contain_text("unavailable right now")
        pending.pop().fulfill(content_type="application/javascript", body="""
          window.getCkyConsent = () => ({isUserActionCompleted:false, categories:{necessary:true}});
          document.querySelector('.cky-banner-element').addEventListener('click', () => {
            document.body.dataset.fixturePreferences = 'open';
          });""")
        page.wait_for_function("typeof getCkyConsent === 'function'")
        settings.press("Enter")
        expect(page.locator("body")).to_have_attribute("data-fixture-preferences", "open")
        expect(page.locator("[data-cookie-settings-status]")).to_have_count(0)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("main h1")).to_be_visible()
        assert len(pending) == 1
        pending.pop().abort()
        settings.press("Enter")
        expect(page.locator("[data-cookie-settings-status]")).to_be_visible()
        selected(page, BASE, "nonfoil")
        assert not errors and not providers, (errors, providers)
        print("PASS delayed or unavailable CookieYes leaves exact guide usable and optional providers off", flush=True)


def visitor_journey(browser, args, width):
    context, page, errors, providers = setup(browser, width, args.artwork)
    with context:
        page.goto(args.base_url + GUIDE, wait_until="domcontentloaded", referer="https://www.google.com/")
        expect(page.locator("main .hero-copy").first).to_contain_text("Mr. Spock")
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + GUIDE)
        expect(page.locator("main a[href^='/card/']").first).to_be_attached()
        for index, card in enumerate((BASE, ALTERNATE)):
            row = page.locator(f'.ms-print-name[data-print-id="{card["id"]}"]')
            row.press("Enter")
            expect(page.locator("#card-details [data-ms-physical]").first).to_have_attribute("data-ms-physical", card["id"])
            page.locator("#ms-selected-finish").select_option("foil")
            selected(page, card, "foil")
            if index == 0:
                page.reload(wait_until="domcontentloaded")
                selected(page, card, "foil")
            page.locator("#card-details [data-compare-id]").press("Enter")
        expect(page.locator(".cmp-grid article")).to_have_count(2)
        origin = page.url
        page.locator("#card-details [data-build-deck]").press("Enter")
        expect(page.locator("#card-preview[open] #preview-id")).to_have_text(ALTERNATE["id"])
        expect(page.locator("#preview-finish-select")).to_have_value("foil")
        expect(page.locator("meta[name=robots]")).to_have_attribute("content", "noindex,follow")
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + "/deck/")
        page.reload(wait_until="domcontentloaded")
        page.locator("#inspiration [data-open-preview]").click()
        expect(page.locator("#card-preview[open] #preview-id")).to_have_text(ALTERNATE["id"])
        expect(page.locator("#preview-finish-select")).to_have_value("foil")
        page.go_back(wait_until="domcontentloaded")
        assert page.url == origin
        selected(page, ALTERNATE, "foil")
        expect(page.locator(".cmp-grid article")).to_have_count(2)
        expect(page.locator(".cmp-status")).to_contain_text("restored after Deck Studio")
        page.locator("#ms-card-information").get_by_text("Collector information", exact=True).click()
        expect(page.locator('a[href*="cardmarket.com"], [data-ms-merchant], .marketplace-links')).to_have_count(0)
        expect(page.get_by_text("Purchase options", exact=True)).to_have_count(0)
        page.locator("#ms-card-information").get_by_text("Catalogue source", exact=True).press("Enter")
        source = page.get_by_role("link", name="Verify on Scryfall", exact=True)
        expect(source).to_be_visible()
        expect(source).to_have_attribute("href", ALTERNATE["scryfall_uri"].split("?", 1)[0])
        context.route("https://scryfall.com/**", lambda route: route.fulfill(status=503, body="Catalogue source unavailable"))
        with context.expect_page() as tab:
            source.press("Enter")
        destination = tab.value
        expect(destination.get_by_text("Catalogue source unavailable")).to_be_visible()
        destination.close()
        selected(page, ALTERNATE, "foil")
        expect(page.locator(".cmp-grid article")).to_have_count(2)
        PRODUCT["no_overflow"](page, width)
        assert not errors and not providers, (errors, providers)
        if args.screenshots:
            page.locator(".cmp-grid").evaluate("""async grid => {
                const start = grid.closest('.cmp-current') || grid;
                window.scrollTo(0, start.getBoundingClientRect().top + window.scrollY - 80);
                await Promise.all([...grid.querySelectorAll('img')].map(image => {
                    image.loading = 'eager';
                    return image.decode();
                }));
            }""")
            page.screenshot(path=args.screenshots / f"returned-comparison-{width}.png")
        print(f"PASS {width}px direct guide, exact finish, comparison, Deck return, disabled purchases and source outage", flush=True)


def initial_html(browser, args):
    with browser.new_context(java_script_enabled=False) as context:
        page = context.new_page()
        page.goto(args.base_url + url(SURGE, "foil"), wait_until="domcontentloaded")
        expect(page.locator("main h1")).to_be_visible()
        expect(page.locator("main .hero-copy").first).to_contain_text("Mr. Spock")
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + GUIDE)
        page.goto(args.base_url + url(ALPHA, path="/"), wait_until="domcontentloaded")
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + "/")
        page.goto(args.base_url + "/deck/?card=Sol+Ring", wait_until="domcontentloaded")
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", CANONICAL + "/deck/")
        print("PASS clean canonicals and readable permanent guide in initial HTML", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium",
                                            args=["--no-sandbox", "--disable-back-forward-cache"])
        initial_html(browser, args)
        rates(browser, args)
        malformed_and_outages(browser, args)
        consent_failure(browser, args)
        for width in (390, 1440):
            visitor_journey(browser, args, width)


if __name__ == "__main__":
    main()
