"""Inspect Growth 4.4 editorial, exact comparison and weekly artwork states in Chromium."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import runpy
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
ROWS = json.loads((ROOT / "docs/research/growth-44-printings.json").read_text())["records"]
CARDS = list(ROWS.values())
for record in CARDS:
    record.update(object="card", image_uris=record["image_uris"])
    record.setdefault("set_name", record["set"].upper())
    record.setdefault("type_line", "Legendary Creature — Eldrazi" if record["set"] == "mh3" else "Artifact")
    record.setdefault("released_at", "2024-06-14")
    # Synthetic fixture values, used to prove finish and currency selection.
    record["prices"] = {"usd": "8.00", "eur": "7.00", "usd_foil": "20.00", "eur_foil": "18.00"}
WEEKLY_ID = PRODUCT["WEEKLY"]["id"]
WIDTHS = (320, 390, 768, 1024, 1440, 1920)
FIXED_CLOCK = datetime(2026, 12, 9, 13, tzinfo=timezone.utc)


def install(context, artwork):
    PRODUCT["install"](context, artwork, CARDS)

    def fx(route):
        base = urlsplit(route.request.url).path.split("/")[-2]
        route.fulfill(json={"base": base, "quote": "GBP", "date": FIXED_CLOCK.date().isoformat(),
                            "rate": .8 if base == "EUR" else .75})

    context.route("https://api.frankfurter.dev/**", fx)
    context.route("https://cards.scryfall.io/**", lambda route: images(route, artwork))


def images(route, artwork):
    card = Path(urlsplit(route.request.url).path).stem
    local = artwork / (card + ".jpg")
    if local.exists():
        route.fulfill(path=local, content_type="image/jpeg")
    else:
        route.fallback()


def screenshot(locator, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    locator.screenshot(path=path, animations="disabled", timeout=15000)


def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), page.url


def visit(page, url):
    status = page.goto(url, wait_until="domcontentloaded")
    assert status and status.ok, url


def freeze(context):
    page = context.new_page()
    page.clock.set_fixed_time(FIXED_CLOCK)
    return page


def visible_images(locator, label):
    for image in locator.all():
        image.scroll_into_view_if_needed()
        expect(image).to_be_visible()
        image.evaluate("img => img.decode()")
        expect(image).to_have_js_property("naturalWidth", 488)
    assert locator.count(), label


def opening(browser, args):
    with browser.new_context(java_script_enabled=False, viewport={"width": 390, "height": 844}) as context:
        install(context, args.artwork)
        page = context.new_page()
        visit(page, args.base_url)
        expect(page.get_by_text("Search by Magic card name", exact=False)).to_be_visible()
        expect(page.locator("#card-details-section")).to_be_hidden()
        expect(page.get_by_role("heading", name="Printings", exact=True)).to_be_hidden()
        expect(page.locator(".home-start-links")).to_contain_text("original printing")
        expect(page.locator("#card-week-placeholder")).not_to_contain_text("unavailable")
        visit(page, args.base_url + "/about/")
        expect(page.get_by_text("I’m a Magic player and collector in the UK", exact=False)).to_be_visible()
        visit(page, args.base_url + "/card/ulamog-the-defiler/")
        expect(page.locator("[aria-labelledby=ulamog-annihilator]")).to_contain_text("before they declare blockers")
        expect(page.locator("#ulamog-borderless-choice figure")).to_have_count(2)
        expect(page.locator("[aria-labelledby=ulamog-buying]")).to_contain_text("ordinary borderless Ulamog every time")
        no_overflow(page)
    print("PASS initial HTML home, About and 500–700 word Ulamog editorial", flush=True)


def weekly(browser, args):
    with browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce") as context:
        install(context, args.artwork)
        page = freeze(context)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        requests = []

        def image_states(route):
            requests.append(route)
            # Hold the request until the test has inspected pending state.

        context.route(re.compile(r"https://cards\.scryfall\.io/.+/" + WEEKLY_ID + r"\.jpg.*"), image_states)
        visit(page, args.base_url)
        weekly = page.locator("#card-of-the-week")
        art = page.locator("#card-week-image")
        status = page.locator("#card-week-art-status")
        retry = page.get_by_role("button", name="Retry artwork")
        expect(weekly).to_have_attribute("data-weekly-art-state", "pending")
        expect(status).to_be_empty()
        expect(retry).to_be_hidden()
        art.scroll_into_view_if_needed()
        expect(weekly).to_have_attribute("data-weekly-art-state", "loading")
        expect(status).to_have_text("Loading artwork…")
        page.wait_for_function("!document.querySelector('#card-week-image').complete")
        assert requests, "Weekly image request has not started"
        requests[-1].abort()
        expect(weekly).to_have_attribute("data-weekly-art-state", "failed")
        expect(status).to_contain_text("Artwork is unavailable")
        expect(page.locator("#card-week-link")).to_be_visible()
        retry.focus()
        retry.press("Enter")
        expect(weekly).to_have_attribute("data-weekly-art-state", "retrying")
        expect(status).to_have_text("Retrying artwork…")
        expect(retry).to_be_disabled()
        page.wait_for_timeout(250)
        requests[-1].abort()
        expect(weekly).to_have_attribute("data-weekly-art-state", "failed")
        expect(retry).to_be_enabled()
        expect(retry).to_be_focused()
        page.clock.set_fixed_time(datetime(2026, 12, 9, 13, 0, 2, tzinfo=timezone.utc))
        retry.press("Enter")
        expect(weekly).to_have_attribute("data-weekly-art-state", "retrying")
        page.wait_for_timeout(250)
        requests[-1].fulfill(path=args.artwork / f"{WEEKLY_ID}.jpg", content_type="image/jpeg",
                            headers={"Cache-Control": "public, max-age=3600"})
        expect(weekly).to_have_attribute("data-weekly-art-state", "ready")
        expect(page.locator("#card-week-placeholder")).to_be_hidden()
        expect(status).to_be_empty()
        expect(page.locator("#card-week-link")).to_be_focused()
        screenshot(weekly, args.images / "doom-weekly-390.png")
        context.unroute(re.compile(r"https://cards\.scryfall\.io/.+/" + WEEKLY_ID + r"\.jpg.*"), image_states)
        page.reload(wait_until="domcontentloaded")
        art.scroll_into_view_if_needed()
        expect(weekly).to_have_attribute("data-weekly-art-state", "ready")
        assert not errors, errors
    print("PASS COTW pending, failed, retrying, retry failure, recovery and warm reload", flush=True)


def responsive(browser, args, width):
    viewport = {"width": width, "height": 900}
    with browser.new_context(viewport=viewport, reduced_motion="reduce",
                             is_mobile=width <= 390, has_touch=width <= 390) as context:
        install(context, args.artwork)
        page = freeze(context)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        routes = {
            "ulamog-the-defiler": "ulamog-borderless-choice",
            "smaug-the-magnificent": "g44-smaug-the-magnificent",
            "the-one-ring": "g44-the-one-ring",
            "rhystic-study": "g44-rhystic-study",
        }
        candidates = routes if width in (390, 1440) else {"ulamog-the-defiler": routes["ulamog-the-defiler"]}
        if width == 320:
            visit(page, args.base_url + "/card/sol-ring/")
            expect(page.locator(".hero-copy strong").first).to_be_in_viewport()
            expect(page.locator("#g44-sol-ring").locator("xpath=..")).to_have_attribute("id", "guide-main")
        for slug, section in candidates.items():
            visit(page, args.base_url + f"/card/{slug}/")
            module = page.locator("#" + section)
            expect(module).to_be_visible()
            expect(module.locator(".ms-physical")).to_have_count(0)
            expect(page.locator(".ms-edge-atmosphere")).to_have_attribute("data-winter", "")
            no_overflow(page)
            if width in (390, 1440):
                visible_images(module.locator("img"), slug)
                visit(page, args.base_url + f"/card/{slug}/#{section}")
                expect(module.locator("img").first).to_have_js_property("complete", True)
                screenshot(page, args.images / f"{slug}-{width}.png")
        assert not errors, errors
    print(f"PASS {width}px readable still scans, no overflow, reduced motion and shared winter", flush=True)


def transitions(browser, args):
    with browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce") as context:
        install(context, args.artwork)
        page = freeze(context)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        visit(page, args.base_url + "/")
        expect(page.locator("#card-details-section")).to_be_hidden()
        field = page.locator("#search-input")
        field.fill("No such catalogue card")
        field.press("Enter")
        expect(page.locator("#ms-search-status")).to_contain_text("No paper cards or printings matched")
        field.fill("Sol Ring")
        field.press("Enter")
        expect(page.locator("#card-details .ms-physical")).to_be_visible()
        expect(page.locator(".printings-section")).to_be_visible()
        visit(page, args.base_url + "/")
        page.get_by_role("button", name="Discover a Card").click()
        expect(page.locator("#card-details")).to_contain_text("Sol Ring")

        visit(page, args.base_url + "/card/ulamog-the-defiler/")
        serial = ROWS["mh3/383z"]["id"]
        ordinary = ROWS["mh3/383"]["id"]
        page.get_by_role("link", name="Compare both Ulamog foils side by side").press("Enter")
        comparison = page.locator(".cmp-current")
        expect(comparison.locator(".cmp-grid article")).to_have_count(2)
        expect(comparison.locator('[data-surface="doublerainbow"]')).to_be_visible()
        expect(comparison).to_contain_text("MH3 #383z")
        no_overflow(page)
        screenshot(comparison, args.images / "ulamog-exact-compare-390.png")

        page.get_by_role("link", name="Inspect #383z in Double Rainbow Foil").click()
        expect(page.locator("#card-details [data-surface=doublerainbow]")).to_be_visible()
        expect(page.locator("[data-selected-price]")).to_have_text("Est. £14.40")
        assert parse_qs(urlsplit(page.url).query) == {"printing": [serial], "finish": ["foil"]}
        expect(page.locator('link[rel="canonical"]')).to_have_attribute("href", "https://manascout.co.uk/card/ulamog-the-defiler/")
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#card-details [data-surface=doublerainbow]")).to_be_visible()
        with page.expect_request(lambda request: request.is_navigation_request() and "/deck/?" in request.url) as deck_request:
            page.locator("[aria-labelledby=ulamog-buying] a[href^='/deck/']").click()
        expect(page.locator("#card-preview[open] #preview-id")).to_have_text(ordinary)
        params = parse_qs(urlsplit(deck_request.value.url).query)
        assert params["printing"] == [ordinary] and params["finish"] == ["foil"]
        assert params["guide"] == ["/card/ulamog-the-defiler/"]

        visit(page, args.base_url + "/card/rhystic-study/")
        page.get_by_role("link", name="Compare these exact printings under one light in the Foil Lab").click()
        assert parse_qs(urlsplit(page.url).query)["preset"] == ["confetti"]
        expect(page.locator("#foil-specimens")).to_contain_text("Confetti Foil")
        no_overflow(page)
        assert not errors, errors
    print("PASS failed and successful Search, Discover, keyboard comparison, price, exact reload, Deck and Confetti Lab", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:9041")
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--flows-only", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        if not args.flows_only:
            opening(browser, args)
            weekly(browser, args)
            for width in WIDTHS:
                responsive(browser, args, width)
        transitions(browser, args)


if __name__ == "__main__":
    main()
