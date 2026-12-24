"""Verify internal exact printing journeys against a served staging tree in Chromium."""
import argparse
from datetime import datetime, timezone
import json
import re
from pathlib import Path
import runpy
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
CATALOGUE = json.loads((ROOT / "data/guides.json").read_text())
LEDGER = json.loads((ROOT / "docs/research/growth-34-printings.json").read_text())
HANDOFFS = json.loads((ROOT / "tests/fixtures/navigation-journeys.json").read_text())
BY_ID = {record["id"]: record for record in LEDGER}
BY_ID.update({record["id"]: record for record in HANDOFFS})
WEEKLY = PRODUCT["WEEKLY"]
HANDOFFS = [record for record in HANDOFFS if record["id"] != WEEKLY["id"]] + [WEEKLY]
BY_ID[WEEKLY["id"]] = WEEKLY
BY_ID.update({card["id"]: card for card in json.loads(
    (ROOT / "docs/research/growth-46-printings.json").read_text())["records"].values()})
BY_ID.update({card["id"]: card for card in json.loads(
    (ROOT / "docs/research/december-references.json").read_text()) if card["id"] not in BY_ID})
CARD_ART = "https://cards.scryfall.io"
DETAILS = "#card-details"
HOST = "https://manascout.co.uk"


def record(set_code, number, language="en"):
    return next(card for card in HANDOFFS if (card["set"], card["collector_number"], card["lang"])
                == (set_code, number, language))


def fixture(context, art, all_guides=False):
    cards = list(BY_ID.values()) if all_guides else HANDOFFS
    for card in cards:
        # Live image URLs from the checked handoff fixtures remain available for captures.
        if not card.get("image_uris") and not card.get("card_faces"):
            card["image_uris"] = {"normal": f"{CARD_ART}/fixture/{card['id']}.jpg"}
    PRODUCT["install"](context, art, cards)

    def artwork(route):
        name = Path(urlsplit(route.request.url).path).stem
        # Assemblies of archived faces can supply side-specific artwork filenames.
        if "/back/" in route.request.url and (art / (name + "-back.jpg")).is_file():
            name += "-back"
        file = art / (name + ".jpg")
        if file.is_file():
            route.fulfill(path=file, content_type="image/jpeg")
        else:
            route.fulfill(content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#27212b"/></svg>')

    context.route(CARD_ART + "/**", artwork)
    page = context.new_page()
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: external.append(request.url)
            if request.is_navigation_request() and urlsplit(request.url).hostname not in ("localhost", "127.0.0.1") else None)
    return page, errors, external


def selected(page, card, finish):
    art = page.locator(DETAILS + " .ms-physical[data-ms-physical]").first
    expect(art).to_have_attribute("data-ms-physical", card["id"])
    expect(page.locator(DETAILS + " .card-subtitle").first).to_contain_text(
        f"{card['set'].upper()} #{card['collector_number']}")
    state = page.evaluate("""id => {
        const card = window.ManaScout.comparison.card(id);
        return [card?.name, card?.oracle_id, card?.lang, window.ManaScout.comparison.finish(card)];
    }""", card["id"])
    assert state == [card["name"], card.get("oracle_id"), card["lang"], finish], (page.url, state)
    params = parse_qs(urlsplit(page.url).query)
    assert params.get("printing") == [card["id"]] and params.get("finish") == [finish], page.url
    return art


def capture(page, output, name):
    if not output:
        return
    page.evaluate("document.fonts.ready")
    page.locator(DETAILS + " img").first.evaluate("img => img.decode()")
    page.screenshot(path=output / name)


def inspect_guide(page, base, output, width):
    kirk_slug = "/card/captain-james-t-kirk/"
    original, variant = record("trk", "142"), record("trk", "542")
    page.goto(base + kirk_slug + "?printing=" + original["id"] + "&finish=nonfoil", wait_until="domcontentloaded")
    selected(page, original, "nonfoil")
    page.evaluate("window.navigationSentinel = true")
    before = page.url
    variant_link = page.locator(f'a[href*="printing={variant["id"]}"][href$="#card-details"]').first
    finish = parse_qs(urlsplit(variant_link.get_attribute("href")).query)["finish"][0]
    variant_link.focus()
    variant_link.press("Enter")
    selected(page, variant, finish)
    expect(page.locator(DETAILS + " h2")).to_be_focused()
    expect(page.locator("link[rel=canonical]")).to_have_attribute("href", HOST + kirk_slug)
    artwork = page.locator("[data-guide-reference-link]")
    assert urlsplit(artwork.evaluate("link => link.href")).netloc == urlsplit(base).netloc
    assert parse_qs(urlsplit(artwork.get_attribute("href")).query)["printing"] == [variant["id"]]
    source = page.locator(".guide-reference-source")
    expect(source).to_have_attribute("href", variant["scryfall_uri"].split("?")[0])
    assert page.evaluate("window.navigationSentinel")
    after = page.url
    page.go_back()
    selected(page, original, "nonfoil")
    assert page.url == before
    page.go_forward()
    selected(page, variant, finish)
    assert page.url == after
    page.reload(wait_until="domcontentloaded")
    selected(page, variant, finish)
    capture(page, output, f"kirk-selected-{width}.png")

    # The relative link remains a usable URL when opened natively in another page.
    with page.context.new_page() as tab:
        tab.goto(urljoin(page.url, artwork.get_attribute("href")), wait_until="domcontentloaded")
        selected(tab, variant, finish)
    assert page.url == after


def inspect_routes(page, base, output, width):
    page.goto(base + "/original-mtg-printings/", wait_until="domcontentloaded")
    beta = record("leb", "233")
    page.get_by_role("link", name="Limited Edition Beta #233").click()
    selected(page, beta, "nonfoil")
    assert urlsplit(page.url).path == "/card/black-lotus/"
    capture(page, output, f"black-lotus-beta-{width}.png")

    for slug, card in (
        ("sol-ring", record("ltc", "408z", "qya")),
        ("traveling-chocobo", record("fin", "551", "ja")),
        ("bloodline-recollector", record("fra", "49"))
    ):
        path = f"/card/{slug}/"
        page.goto(base + path + "?printing=" + card["id"] + "&finish=" + card["finishes"][0], wait_until="domcontentloaded")
        selected(page, card, card["finishes"][0])
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", HOST + path)

    page.clock.set_fixed_time(datetime(2026, 12, 15, 12, tzinfo=timezone.utc))
    page.goto(base + "/card/", wait_until="domcontentloaded")
    expect(page.locator("[data-winter-spotlight]")).to_be_visible()
    for name, number in (("Snow Mercy", "10"), ("Stocking Tiger", "13")):
        card = record("hho", number)
        spot = page.locator("[data-winter-spotlight] ul")
        nav = spot.get_by_role("link", name=new_name(name))
        if number == "10":
            spot.scroll_into_view_if_needed()
            if output: page.screenshot(path=output / f"holiday-spotlight-{width}.png")
        nav.click()
        selected(page, card, "foil")
        assert urlsplit(page.url).path == "/"
        expect(page.locator('meta[name=robots]')).to_have_attribute("content", "noindex,follow")
        if number == "10": capture(page, output, f"snow-mercy-{width}.png")
        page.go_back(wait_until="domcontentloaded")
    page.clock.set_fixed_time(datetime(2027, 1, 1, tzinfo=timezone.utc))
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("[data-winter-spotlight]")).to_be_hidden()

    for card in (record("teld", "5"), record("isd", "51")):
        page.goto(base + "/?" + urlencode({"q": card["name"], "printing": card["id"], "finish": "foil"}) + "#card-details")
        selected(page, card, "foil")
        if card["layout"] == "transform":
            expect(page.locator(DETAILS + " .ms-face-turner")).to_be_visible()


def new_name(name):
    # The image alt and supporting edition text both contribute to the link name.
    return re.compile(name)


def compare_and_deck(page, base, output, width):
    original, commander = record("lea", "269"), record("cmd", "261")
    exact = PRODUCT["exact_url"](original, "nonfoil")
    compare = PRODUCT["shared_url"]([(original, "nonfoil"), (commander, "nonfoil")]).split("#", 1)[1]
    page.goto(base + exact + "#" + compare, wait_until="domcontentloaded")
    expect(page.locator(".cmp-grid article")).to_have_count(2)
    exact_actions = page.locator(".cmp-actions a")
    href = exact_actions.nth(1).evaluate("a => a.href")
    assert urlsplit(href).path == "/card/sol-ring/"
    assert urlsplit(href).fragment.startswith("compare=")
    exact_actions.nth(1).click()
    selected(page, commander, "nonfoil")
    expect(page.locator(".cmp-grid article")).to_have_count(2)
    page.evaluate("window.selectedGuideSentinel = true")
    page.locator(".cmp-actions a").first.click()
    selected(page, original, "nonfoil")
    assert page.evaluate("window.selectedGuideSentinel")
    expect(page.locator(".cmp-grid article")).to_have_count(2)
    page.locator(".cmp-grid").scroll_into_view_if_needed()
    capture(page, output, f"comparison-{width}.png")

    page.goto(base + "/", wait_until="domcontentloaded")
    archive = page.locator("#ms-weekly-archive")
    expect(archive.get_by_role("link")).to_have_count(11)
    for name, card in [("Week 006", record("ltc", "390")), ("Week 007", record("mh3", "383")),
                       ("Week 009", record("spm", "271"))]:
        link = archive.get_by_role("link", name=new_name(name))
        details = parse_qs(urlsplit(link.get_attribute("href")).query)
        assert details["printing"] == [card["id"]] and details["finish"] == ["foil"]
    assert urlsplit(archive.get_by_role("link", name=new_name("Week 007")).get_attribute("href")).path == "/card/ulamog-the-defiler/"
    page.locator("#card-of-the-week a[data-cotw-action=deck]").click()
    expect(page.locator("#card-preview[open] #preview-id")).to_have_text(WEEKLY["id"])
    handoff = page.locator("#preview-guide")
    expect(handoff).to_be_visible()
    expect(handoff).to_have_attribute("target", "_blank")
    with page.context.expect_page() as opened:
        handoff.click()
    next_page = opened.value
    selected(next_page, WEEKLY, "foil")
    expect(page.locator("#card-preview[open] #preview-id")).to_have_text(WEEKLY["id"])
    next_page.close()
    if output: page.screenshot(path=output / f"deck-studio-{width}.png")


def failure_and_retry(page, base):
    card = record("hho", "10")
    endpoint = "https://api.scryfall.com/cards/" + card["id"]
    def unavailable(route):
        route.fulfill(status=503, json={"object": "error"})
    page.route(endpoint, unavailable)
    url = base + PRODUCT["exact_url"](card, "foil") + "#card-details"
    page.goto(url, wait_until="domcontentloaded")
    expect(page.get_by_role("alert")).to_contain_text("Your exact link has been kept")
    assert page.url == url
    page.unroute(endpoint, unavailable)
    page.get_by_role("button", name="Retry this printing").click()
    selected(page, card, "foil")


def audit_catalogue(browser, args):
    with browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True,
                             has_touch=True, reduced_motion="reduce") as context:
        page, errors, external = fixture(context, args.artwork, all_guides=True)
        for guide in CATALOGUE:
            slug = guide["slug"]
            route = f"/card/{slug}/"
            page.goto(args.base_url + route, wait_until="domcontentloaded")
            expect(page.locator("link[rel=canonical]")).to_have_attribute("href", HOST + route)
            expect(page.locator(DETAILS + " .ms-compact-card")).to_be_visible()
            # The guide can render an initial card before its default printing is chosen.
            page.wait_for_function("new URLSearchParams(location.search).has('printing')")
            art = page.locator('figure.guide-static-art a[href*="printing="]').first
            href = art.evaluate("a => a.href")
            state = parse_qs(urlsplit(href).query)
            card = BY_ID[state["printing"][0]]
            assert card["name"].split(" // ")[0] == guide["name"], (slug, card["name"])
            art.press("Enter")
            selected(page, card, state["finish"][0])
            PRODUCT["no_overflow"](page, 390)
            assert not external and not errors, (slug, errors, external)
            print("PASS guide", slug, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--sweep", action="store_true")
    args = parser.parse_args()
    if args.screenshots: args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        if args.sweep:
            audit_catalogue(browser, args)
        else:
            for width, height in ((390, 844), (1366, 768)):
                with browser.new_context(viewport={"width":width, "height":height}, is_mobile=width < 500,
                                         has_touch=width < 500, reduced_motion="reduce") as context:
                    page, errors, external = fixture(context, args.artwork)
                    inspect_guide(page, args.base_url, args.screenshots, width)
                    inspect_routes(page, args.base_url, args.screenshots, width)
                    compare_and_deck(page, args.base_url, args.screenshots, width)
                    failure_and_retry(page, args.base_url)
                    PRODUCT["no_overflow"](page, width)
                    assert not errors and not external, (width, errors, external)
                    print(f"PASS internal navigation journeys at {width}px", flush=True)


if __name__ == "__main__":
    main()
