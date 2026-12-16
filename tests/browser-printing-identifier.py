"""Exercise the Printing Identifier against checked paper printing fixtures."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
import re

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
GROUPS = json.loads((ROOT / "tests/fixtures/printing-identifier/records.json").read_text())
CARDS = {card["id"]: card for group in GROUPS.values() for card in group}
DECK_FIXTURES = json.loads((ROOT / "docs/research/growth-44-printings.json").read_text())["records"]
PRICES = {"usd": "2.00", "eur": "1.00", "usd_foil": "5.00", "eur_foil": "4.50",
          "usd_etched": "7.00", "eur_etched": None}
PATTERN = re.compile(r"oracleid:([a-f0-9-]{36})")
WIDTHS = (320, 360, 390, 430, 768, 820, 1024, 1280, 1440, 1920)


def exact(group, number):
    return next(row for row in GROUPS[group] if row["collector_number"] == number)


def install(ctx, base, artwork, *, missing=None, delayed=None, fails=None, pages=False):
    seen = []
    pending = []
    by_name = {card["name"].casefold(): card for card in reversed(list(CARDS.values()))}
    by_name.update({title.casefold(): rows[0] for title, rows in GROUPS.items()})
    by_name.update({card["flavor_name"].casefold(): card for card in CARDS.values() if card.get("flavor_name")})
    by_set = {(card["set"], card["collector_number"].casefold()): card for card in CARDS.values()}

    def payload(route, row):
        if not row:
            route.fulfill(status=404, json={"object": "error", "status": 404, "details": "No fixture"})
            return
        route.fulfill(json=wire(row))

    def wire(row):
        merged = {**DECK_FIXTURES.get(row["set"] + "/" + row["collector_number"], {}), **row, "prices": PRICES}
        merged["scryfall_uri"] = "https://scryfall.com/card/" + row["set"] + "/" + row["collector_number"]
        return merged

    def respond(route):
        address = urlsplit(route.request.url)
        if route.request.url.startswith(base + "/"):
            route.continue_()
        elif address.hostname == "cards.scryfall.io":
            image = artwork / Path(address.path).name
            if image.is_file() and Path(address.path).stem != missing:
                route.fulfill(path=image, content_type="image/jpeg")
            else:
                route.abort()
        elif address.hostname == "api.frankfurter.dev":
            base_currency = address.path.split("/")[-2]
            route.fulfill(json={"base": base_currency, "quote": "GBP", "rate": .8 if base_currency == "EUR" else .75,
                                "date": datetime.now(timezone.utc).date().isoformat()})
        elif address.hostname == "api.scryfall.com":
            seen.append(route.request.url)
            path = unquote(address.path).split("/")
            params = parse_qs(address.query)
            if path[-1] == "named":
                name = (params.get("exact") or params.get("fuzzy") or [""])[0]
                if fails and name in fails:
                    fails.remove(name)
                    route.abort()
                elif delayed == name:
                    pending.append((route, by_name.get(name.casefold())))
                else:
                    payload(route, by_name.get(name.casefold()))
            elif path[-1] == "autocomplete":
                prefix = params.get("q", [""])[0].casefold()
                route.fulfill(json={"object": "catalog", "data": sorted({row["name"] for row in CARDS.values() if prefix in row["name"].casefold()})})
            elif path[-1] == "search":
                match = PATTERN.search(params.get("q", [""])[0])
                rows = [wire(row) for row in CARDS.values() if match and row["oracle_id"] == match[1]]
                if pages and len(rows) >= 3:
                    page = int(params.get("page", ["1"])[0])
                    stop = page < len(rows)
                    suffix = address.query.split("&page=")[0]
                    route.fulfill(json={"object": "list", "data": rows[page-1:page], "has_more": stop,
                                        "next_page": "https://api.scryfall.com/cards/search?" + suffix + "&page=" + str(page+1)})
                else:
                    route.fulfill(json={"object": "list", "data": rows, "has_more": False})
            elif path[-1] == "collection":
                batch = route.request.post_data_json["identifiers"]
                route.fulfill(json={"object": "list", "data": [wire(CARDS[x["id"]]) for x in batch if x.get("id") in CARDS], "not_found": []})
            else:
                payload(route, CARDS.get(path[-1]) if len(path) == 3 else by_set.get((path[2], path[3].casefold())))
        else:
            route.abort()

    ctx.route("**/*", respond)
    return seen, pending, payload


def visit(page, base, route="/printing-identifier/"):
    response = page.goto(base + route, wait_until="domcontentloaded")
    assert response and response.ok, route


def screenshot(page, folder, name, selector=None):
    if selector:
        page.locator(selector).scroll_into_view_if_needed()
    page.screenshot(path=folder / (name + ".png"), animations="disabled")


def open_name(page, name):
    page.get_by_label("Card name", exact=True).fill(name)
    page.get_by_role("button", name="Find this card").press("Enter")
    if name != "Godzilla":
        expect(page.locator("#identifier-progress")).to_contain_text(name.split(" // ")[0])


def open_exact(page, group, number):
    row = exact(group, number)
    page.locator("#identifier-by-number").evaluate("node => { node.open = true; }")
    page.get_by_role("textbox", name="Set code").fill(row["set"].upper())
    page.get_by_role("textbox", name="Collector number", exact=True).fill(row["collector_number"])
    page.get_by_role("button", name="Find this printing").click()
    target = page.locator(f'[data-printing-id="{row["id"]}"]')
    expect(target).to_be_visible()
    return target


def choose(page, clue, value):
    choice = page.locator(f'#identifier-options [data-key="{clue}"][data-value="{value}"]')
    if not choice.count():
        page.locator("#identifier-clue").select_option(clue)
    choice.press("Enter")


def result(page, group, number):
    row = exact(group, number)
    return page.locator(f'[data-printing-id="{row["id"]}"]')


def finish(item, value):
    item.get_by_role("combobox", name=re.compile("Physical finish for")).select_option(value)


def workflow(browser, base, artwork, folder):
    with browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce") as ctx:
        seen, _, _ = install(ctx, base, artwork)
        page = ctx.new_page()
        page.add_init_script("navigator.clipboard.writeText = async text => document.body.dataset.copied = text")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        visit(page, base, "/")
        screenshot(page, folder, "01-home-entry", "[data-identifier-link]")
        page.get_by_role("link", name="identify your printing", exact=True).click()
        assert not any("/autocomplete" in url for url in seen)
        before = len(seen)
        screenshot(page, folder, "02-identifier-start")
        assert len(seen) == before
        page.get_by_label("Card name", exact=True).fill("Ulam")
        expect(page.locator('#identifier-names option[value="Ulamog, the Defiler"]')).to_have_count(1)
        open_name(page, "Ulamog, the Defiler")
        choose(page, "serial", "no")
        expect(page.get_by_role("heading", name="One catalogue match")).to_be_visible()
        expect(page.locator("#identifier-question-title")).to_contain_text("one light")
        screenshot(page, folder, "05-foil-question", "#identifier-question")
        expect(result(page, "Ulamog", "383").locator("select")).to_have_value("")
        assert len([url for url in seen[before:] if "/cards/search?" in url]) == 1
        screenshot(page, folder, "07-unique", "#identifier-result-title")
        finish(result(page, "Ulamog", "383"), "foil")
        ordinary = result(page, "Ulamog", "383")
        expect(ordinary).to_contain_text("Est. £3.60")
        expect(ordinary.get_by_role("link", name="Inspect this printing")).to_have_attribute("href", re.compile("finish=foil"))
        screenshot(page, folder, "09-finished-result", '#identifier-results')
        page.get_by_role("button", name="Copy identification link").click()
        share = page.locator("body").get_attribute("data-copied")
        assert share and "printing-identifier/#" in share
        page.reload(wait_until="domcontentloaded")
        expect(result(page, "Ulamog", "383").locator("select")).to_have_value("foil")
        with page.expect_request(lambda request: request.is_navigation_request() and "/deck/?" in request.url) as request:
            ordinary.get_by_role("link", name="Open in Deck Studio").press("Enter")
        assert parse_qs(urlsplit(request.value.url).query)["finish"] == ["foil"]
        expect(page.locator("#card-preview[open] #preview-id")).to_have_text(exact("Ulamog", "383")["id"])
        screenshot(page, folder, "12-deck-studio")
        page.go_back()
        expect(result(page, "Ulamog", "383").locator("select")).to_have_value("foil")
        page.get_by_role("button", name="Reset answers").click()
        expect(page.get_by_role("heading", name="Possible printings")).to_be_visible()
        screenshot(page, folder, "06-ambiguous", "#identifier-result-title")
        for number in ("383", "383z"):
            item = result(page, "Ulamog", number)
            finish(item, "foil")
            item.get_by_role("button", name="Select to compare").click()
        with ctx.expect_page() as comparison:
            page.get_by_role("link", name=re.compile("Compare the two selected versions")).click()
        expect(comparison.value.locator(".cmp-grid article")).to_have_count(2)
        comparison.value.close()
        assert not errors, errors

        open_name(page, "Rhystic Study")
        choose(page, "art", exact("Rhystic Study", "71")["illustration_id"])
        choose(page, "number", "91")
        expect(page.get_by_role("heading", name="One catalogue match")).to_be_visible()
        confetti = result(page, "Rhystic Study", "91")
        confetti.get_by_text("See finish examples and identification advice").click()
        confetti.get_by_role("link", name="Open Foil Lab comparison").click()
        expect(page.locator("#foil-preset")).to_have_value("confetti")
        expect(page.locator("#foil-specimens")).to_contain_text("Confetti Foil")
        screenshot(page, folder, "11-foil-lab", "#foil-specimens")
        page.go_back()
        expect(page.get_by_role("heading", name="One catalogue match")).to_be_visible()
        page.get_by_role("button", name="Back one answer").click()
        expect(page.locator("#identifier-question-title")).to_contain_text("collector number")
        screenshot(page, folder, "04-number-question", "#identifier-question")
        page.get_by_role("textbox", name="Enter the number you see").fill("999")
        page.get_by_role("button", name="Use this number").click()
        expect(page.get_by_role("heading", name="No candidates match these observations")).to_be_focused()
        screenshot(page, folder, "08-no-result", "#identifier-result-title")
        page.get_by_role("button", name="Change the last answer").click()
        expect(page.get_by_role("heading", name="Possible printings")).to_be_visible()

        open_name(page, "Nazgûl")
        expect(page.locator("#identifier-question-title")).to_contain_text("artwork")
        page.locator("#identifier-question-title").evaluate("heading => heading.scrollIntoView({block: 'start', behavior: 'instant'})")
        page.locator("#identifier-options img").evaluate_all("images => Promise.all(images.map(image => image.decode()))")
        screenshot(page, folder, "03-artwork", "#identifier-question")
        for _ in range(2):
            page.get_by_role("button", name="Show more choices").press("Enter")
        assert page.locator('#identifier-options [data-key=art]').count() == 9
        choice = exact("Nazgûl", "339")["illustration_id"]
        choose(page, "art", choice)
        expect(result(page, "Nazgûl", "339")).to_be_visible()
    print("PASS Ulamog, Rhystic Study, Nazgûl, comparison restore, share/reload, browser Back, Foil Lab and Deck Studio")


def acceptance(browser, base, art):
    with browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce") as ctx:
        install(ctx, base, art)
        page = ctx.new_page()
        visit(page, base, "/card/sol-ring/")
        page.locator("[data-identifier-link] a").click()
        expect(page.locator("#identifier-progress")).to_contain_text("Sol Ring")
        choose(page, "set", "lea")
        expect(result(page, "Sol Ring", "269")).to_contain_text("does not print it on the card")
        who = open_exact(page, "Sol Ring", "836")
        expect(who).to_contain_text("Surge Foil")
        expect(open_exact(page, "Sol Ring", "245")).to_contain_text("Traditional Foil")
        open_name(page, "Smaug the Magnificent")
        choose(page, "art", exact("Smaug", "229")["illustration_id"])
        expect(page.locator("#identifier-progress")).to_contain_text("2 of 4")
        choose(page, "number", "265")
        expect(result(page, "Smaug", "265")).to_contain_text("Surge Foil")
        expect(open_exact(page, "Smaug", "249")).to_contain_text("Gleaming Gold")
        open_name(page, "The One Ring")
        choose(page, "serial", "yes")
        expect(page.locator("#identifier-progress")).to_contain_text(f"2 of {len(GROUPS['The One Ring'])}")
        choose(page, "language", "qya")
        unique_ring = result(page, "The One Ring", "0")
        expect(unique_ring).to_contain_text("unique 001/001")
        expect(unique_ring).to_contain_text("Black Speech in Tengwar")
        expect(unique_ring).to_contain_text("Catalogue language Quenya")
        expect(open_exact(page, "The One Ring", "748z")).to_contain_text("numbered English poster")
        expect(open_exact(page, "The One Ring", "697")).to_contain_text("Silver Foil")
        open_name(page, "Black Lotus")
        choose(page, "border", "white")
        expect(page.locator("#identifier-results")).to_contain_text("Unlimited")
        expect(page.locator("#identifier-result-title")).to_contain_text("One catalogue match")
        open_name(page, "Black Lotus")
        choose(page, "corner", "broad")
        expect(page.locator("#identifier-results")).to_contain_text("Limited Edition Alpha")
        expect(page.locator("#identifier-results")).not_to_contain_text("Limited Edition Beta")
        chosen = open_exact(page, "Arcane Signet", "331")
        expect(chosen).to_contain_text("Throne of Eldraine")
        open_name(page, "Lotus Petal")
        choose(page, "foil", "etched")
        expect(result(page, "Lotus Petal", "2")).to_contain_text("Etched Foil · Est. £5.25")
        chosen = open_exact(page, "Mana Crypt", "17f")
        expect(chosen).to_contain_text("Neon Ink")
        expect(chosen).to_contain_text("Banned in Commander")
        open_name(page, "Delver of Secrets")
        expect(page.locator("#identifier-options img").first).to_have_attribute("alt", re.compile("Face 1"))
        zoom = page.get_by_role("button", name=re.compile("Enlarge artwork for")).first
        zoom.press("Enter")
        expect(page.get_by_role("dialog").locator("img")).to_have_count(2)
        page.keyboard.press("Escape")
        expect(zoom).to_be_focused()
        open_name(page, "Godzilla")
        expect(page.locator("#identifier-progress")).to_contain_text("Zilortha")
        expect(page.locator("#identifier-results")).to_contain_text("Godzilla, King of the Monsters")
    print("PASS older Sol Ring, Smaug quartet, unique Ring, Black Lotus, Arcane Signet, Etched Lotus Petal, Neon Ink, double faces and alternate title")


def failures(browser, base, art):
    with browser.new_context(viewport={"width": 390, "height": 844}) as ctx:
        _, held, deliver = install(ctx, base, art, missing=exact("Sol Ring", "836")["id"],
                                   delayed="Black Lotus", fails={"Lotus Petal"}, pages=True)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        visit(page, base, "/printing-identifier/#v=2&q=bad")
        expect(page.get_by_text("This identification link couldn’t be read", exact=False)).to_be_visible()
        visit(page, base, "/printing-identifier/?printing=invalid")
        expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex,follow")
        page.get_by_label("Card name", exact=True).fill("Black Lotus")
        with page.expect_request(lambda request: "exact=Black+Lotus" in request.url):
            page.get_by_role("button", name="Find this card").click()
        expect(page.locator("#identifier-pending")).to_be_visible()
        item = open_exact(page, "Sol Ring", "836")
        expect(item.get_by_text("Artwork unavailable")).to_be_visible()
        assert held, "Black Lotus response must have been held to exercise a stale response"
        try:
            deliver(*held[0])
        except Error:
            pass
        expect(page.locator("#identifier-progress")).to_contain_text("Sol Ring")
        expect(page.get_by_text("Showing a partial catalogue", exact=False)).to_be_visible()
        page.get_by_role("button", name="Load more catalogue printings").click()
        expect(page.locator("#identifier-progress")).to_contain_text("of 5")
        page.get_by_label("Card name", exact=True).fill("Lotus Petal")
        page.get_by_role("button", name="Find this card").click()
        expect(page.get_by_text("The printing catalogue is unavailable", exact=False)).to_be_visible()
        page.get_by_role("button", name="Retry catalogue lookup").click()
        expect(page.locator("#identifier-progress")).to_contain_text("Lotus Petal")
        assert not errors, errors
    print("PASS malformed state, query robots, stale response, partial pagination, image failure and recoverable catalogue outage")


def widths(browser, base, art, folder):
    with browser.new_context(java_script_enabled=False, viewport={"width": 320, "height": 760}) as ctx:
        seen, _, _ = install(ctx, base, art)
        page = ctx.new_page()
        visit(page, base)
        expect(page.get_by_role("heading", name="What to check on the card")).to_be_visible()
        assert not seen
    for width in WIDTHS:
        with browser.new_context(viewport={"width": width, "height": 844}, reduced_motion="reduce",
                                 has_touch=width <= 430, is_mobile=width <= 430) as ctx:
            install(ctx, base, art)
            page = ctx.new_page()
            visit(page, base, "/printing-identifier/#q=Ulamog%2C+the+Defiler")
            expect(page.locator("#identifier-progress")).to_contain_text("Ulamog")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
            assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
            if width == 390:
                screenshot(page, folder, "10-mobile", "#identifier-question")
                expect(page.locator("#identifier-options button").first).to_be_visible()
    print("PASS static education without JavaScript and 320–1920px responsive keyboard/touch layouts")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--frames", type=Path, required=True)
    args = parser.parse_args()
    args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        workflow(browser, args.base_url, args.artwork, args.frames)
        acceptance(browser, args.base_url, args.artwork)
        failures(browser, args.base_url, args.artwork)
        widths(browser, args.base_url, args.artwork, args.frames)


if __name__ == "__main__":
    main()
