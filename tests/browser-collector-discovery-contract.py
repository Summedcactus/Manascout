"""Exercise the collector entry points and static weekly card on the served release."""
import argparse
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

WEEKLY = "43c56e15-ba46-4a27-b9b0-55cde9f8c933"
WIDTHS = ((320, 760), (360, 800), (390, 844), (430, 900), (768, 1024), (844, 390),
          (1024, 768), (1280, 800), (1366, 768), (1440, 900), (1920, 1080))
HOME = "#home-foil-lab"
WEEK = "#card-of-the-week"
FACE = "#weekly-card-shell .ms-physical-face"
PRESET = "#foil-preset"
SURGE_RULES = json.loads((Path(__file__).parent / "fixtures/foil-lab-deck-handoff.json").read_text())


def fixture(context, origin, directory, *, cached=False, outage=False, fail_art=False):
    state = {}

    def answer(route):
        url = urlsplit(route.request.url)
        if route.request.url.startswith(origin + "/"):
            if cached and url.path == "/":
                response = route.fetch()
                # Force artwork before renderer startup to reproduce a cache-hit load order.
                html = re.sub(r'(<img id="card-week-image"[^>]+)loading="lazy"',
                              r'\1loading="eager"', response.text())
                route.fulfill(response=response, body=html)
            elif cached and url.path.endswith("/printing-presentation.js"):
                route.request.frame.page.wait_for_function("""() => {
                    const image = document.querySelector('#card-week-image');
                    return image?.complete && image.naturalWidth > 0;
                }""")
                response = route.fetch()
                body = """window.__artReadyAtStartup = Boolean(document.querySelector(
                    '#card-week-image')?.complete && document.querySelector('#card-week-image').naturalWidth);\n"""
                route.fulfill(response=response, body=body + response.text())
            else:
                route.continue_()
        elif url.hostname == "cards.scryfall.io":
            file = directory / Path(url.path).name
            if file.is_file() and not (fail_art and file.stem == WEEKLY and "retry" not in parse_qs(url.query)):
                route.fulfill(path=file, content_type="image/jpeg")
            else:
                route.abort()
        elif url.hostname == "api.scryfall.com" and not outage:
            identity = url.path.rsplit("/", 1)[-1]
            records = state.get("records", {})
            if identity in records or url.path == "/cards/hob/249" and WEEKLY in records:
                route.fulfill(json=records[identity if identity in records else WEEKLY])
            elif url.path == "/cards/search":
                query = parse_qs(url.query).get("q", [""])[0].lower()
                cards = [card for card in records.values() if card["name"].lower() in query
                         or card["oracle_id"] in query]
                route.fulfill(json={"object": "list", "data": cards, "has_more": False})
            else:
                route.fulfill(status=404, json={"object": "error"})
        else:
            route.abort()

    context.route("**/*", answer)
    return state


def top(page):
    page.evaluate("scrollTo({top:0,behavior:'instant'})")


def artwork_loaded(page):
    page.wait_for_function(f"""() => {{
        const face = document.querySelector('{FACE}');
        return face?.hasAttribute('data-art-ready') && face.querySelector('img').naturalWidth > 0;
    }}""")


def save(page, frames, name):
    if frames:
        page.screenshot(path=frames / f"{name}.png")


def lab_nav(page):
    return page.get_by_role("navigation", name="Primary navigation").get_by_role("link", name="Foil Lab", exact=True)


def exact_records(page):
    records = page.locator("#foil-lab-data").evaluate("""node => Object.fromEntries(
        Object.values(JSON.parse(node.textContent).examples).map(s => [s.card.id, {
            ...s.card, object:'card', oracle_id:s.oracle, illustration_id:s.illustration,
            games:['paper'], released_at:s.date, image_uris:{normal:s.scan}
        }]))""")
    records[SURGE_RULES['id']].update(SURGE_RULES)
    return records


def journeys(browser, base, art, frames):
    with browser.new_context(viewport={"width": 1366, "height": 768},
                             permissions=["clipboard-read", "clipboard-write"]) as ctx:
        state = fixture(ctx, base, art)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base)
        expect(page.locator(HOME).get_by_role("link")).to_be_in_viewport(ratio=1)
        save(page, frames, "home-laptop")
        lab_nav(page).focus()
        lab_nav(page).press("Enter")
        expect(lab_nav(page)).to_have_attribute("aria-current", "page")
        expect(page.locator(PRESET)).to_have_value("surge")
        state["records"] = exact_records(page)
        expect(page.locator("#foil-specimens [data-surface=surgefoil]")).to_be_visible()
        page.locator(PRESET).select_option("galaxy")
        galaxy = page.locator('[data-slot="1"] .foil-inspect')
        identity = parse_qs(urlsplit(galaxy.get_attribute("href")).query)["printing"][0]
        galaxy.click()
        expect(page.locator(f'#card-details [data-ms-physical="{identity}"]')).to_be_visible()
        expect(page.locator(HOME)).to_be_hidden()
        page.go_back()
        expect(page.locator(PRESET)).to_have_value("galaxy")
        print("PASS A · primary navigation, default, Galaxy exact Search and browser Back", flush=True)

        page.goto(base)
        page.locator(HOME).get_by_role("link").click()
        page.locator("#foil-play").click()
        expect(page.locator("#foil-play")).to_have_attribute("aria-label", "Resume motion")
        slider = page.get_by_role("slider", name="Move the light horizontally")
        slider.press("End")
        expect(slider).to_have_value("100")
        page.locator("#foil-reset").click()
        expect(slider).to_have_value("0")
        page.locator("#foil-copy").click()
        expect(page.locator("#foil-status")).to_contain_text("Comparison link copied")
        expect(page.locator('[data-slot="1"] .foil-inspect')).to_have_attribute("href", re.compile(r"^/card/sol-ring/"))
        page.locator('[data-slot="1"] .foil-inspect').click()
        selected = page.locator('#card-details [data-surface="surgefoil"]')
        expect(selected).to_be_visible()
        link = page.get_by_role("link", name="Compare Surge Foil in the Foil Lab")
        expect(link).to_have_attribute("href", "/foil-lab/")
        deck = page.locator("#card-details a[href^='/deck/']")
        expect(deck).to_have_attribute("href", re.compile(r"/deck/\?.*printing=06be8262-4636-4a2c-a0c8-de741cf45aed"))
        deck.click()
        expect(page.locator("h1")).to_have_text("Deck Studio")
        expect(page.locator("#card-preview[open] #preview-id")).to_have_text("06be8262-4636-4a2c-a0c8-de741cf45aed")
        print("PASS B · feature, light, pause/reset/share, exact guide and Deck inspection", flush=True)

        page.goto(base)
        page.get_by_role("navigation", name="Primary navigation").get_by_role("link", name="Card Guides").click()
        expect(page.locator(".hub-collector-resources .collector-entry").first).to_be_in_viewport(ratio=.75)
        save(page, frames, "archive-laptop")
        page.locator("[data-guide-filter=premium]").click()
        page.locator("#hub-search").fill("no-guide-fits-this")
        expect(page.locator(".hub-collector-resources .collector-entry").first).to_be_visible()
        page.get_by_role("link", name=re.compile("The Foil Laboratory")).click()
        page.get_by_role("searchbox", name="Find a treatment").fill("galaxy")
        page.get_by_role("button", name="Compare Galaxy Foil").click()
        expect(page.locator(PRESET)).to_have_value("galaxy")
        page.goto(base + "/original-mtg-printings/")
        page.locator('a[href="/foil-lab/#treatment-directory"]').click()
        expect(page.locator("#treatment-directory")).to_be_in_viewport()
        page.get_by_role("navigation", name="Primary navigation").get_by_role("link", name="Search", exact=True).click()
        expect(page.locator("#search-input")).to_be_visible()
        assert not errors, errors
        print("PASS C · persistent archive resource, directory, original-printings route and return to Search", flush=True)


def weekly(browser, base, art, frames, *, cached=False, mobile=False):
    with browser.new_context(viewport={"width": 390 if mobile else 1366, "height": 844 if mobile else 768},
                             is_mobile=mobile, has_touch=mobile) as ctx:
        fixture(ctx, base, art, cached=cached, outage=True, fail_art=not cached and not mobile)
        page = ctx.new_page()
        page.goto(base)
        page.locator(FACE).scroll_into_view_if_needed()
        if not cached and not mobile:
            retry = page.get_by_role("button", name="Retry artwork")
            expect(retry).to_be_visible()
            expect(page.locator(FACE + " .ms-physical-reflection")).to_have_css("visibility", "hidden")
            retry.click()
        artwork_loaded(page)
        page.mouse.move(page.viewport_size["width"] - 15, 45)
        if cached:
            assert page.evaluate("window.__artReadyAtStartup"), "Fixture must deliver artwork before renderer startup"
        expect(page.locator(WEEK + " [data-ms-physical-scene]")).to_have_attribute("data-surface", "gleaminggold")
        reflection = page.locator(FACE + " .ms-physical-reflection")
        expect(reflection).to_have_css("visibility", "visible")
        expect(reflection).to_have_css("animation-play-state", "running")
        save(page, frames, "weekly-mobile" if mobile else ("weekly-warm" if cached else "weekly-after-retry"))
        if not mobile:
            box = page.locator(FACE).bounding_box()
            page.mouse.move(box["x"] + box["width"] * .68, box["y"] + box["height"] * .40)
            expect(page.locator(WEEK)).to_have_attribute("data-weekly-presentation", "interactive")
            page.mouse.move(page.viewport_size["width"] - 15, 45)
            expect(page.locator(WEEK)).to_have_attribute("data-weekly-presentation", "idle")
            expect(reflection).to_have_css("animation-play-state", "running")
            # Hold geometry and crop the central artwork region. This rules out mere card movement.
            page.add_style_tag(content=".weekly-card-float,.weekly-card-shell{animation:none!important;transform:none!important}")
            page.locator(FACE).scroll_into_view_if_needed()
            b = page.locator(FACE).bounding_box()
            clip = {"x": b["x"]+b["width"]*.2, "y": b["y"]+b["height"]*.2,
                    "width": b["width"]*.6, "height": b["height"]*.53}
            first = Image.open(BytesIO(page.screenshot(clip=clip))).convert("RGB")
            page.wait_for_timeout(1800)
            last = Image.open(BytesIO(page.screenshot(clip=clip))).convert("RGB")
            changed = sum(max(pixel)>8 for pixel in ImageChops.difference(first,last).getdata()) / (first.width*first.height)
            assert changed > .025, f"Clipped artwork looks static ({changed:.2%})"
            print(f"PASS D/E · catalogue offline, {'early decoded' if cached else 'failed then retried'} art, pointer release and moving pixels ({changed:.1%})", flush=True)
        page.emulate_media(reduced_motion="reduce")
        expect(reflection).to_have_css("animation-name", "none")
        expect(reflection).to_have_css("visibility", "visible")
        top(page)
        expect(page.locator(WEEK)).to_have_attribute("data-weekly-effects-paused", "true")


def responsive(browser, base, art, frames):
    for width, height in WIDTHS:
        touch = width < 500 or (width, height) == (844, 390)
        with browser.new_context(viewport={"width":width, "height":height}, is_mobile=touch, has_touch=touch) as ctx:
            fixture(ctx, base, art, outage=True)
            page = ctx.new_page()
            for route in ("", "/card/", "/card/sol-ring/", "/deck/"):
                page.goto(base + route)
                nav = page.get_by_role("navigation", name="Primary navigation")
                for label in ("Search", "Card Guides", "Foil Lab", "Deck Studio"):
                    expect(nav.get_by_role("link", name=label, exact=True)).to_be_in_viewport(ratio=1)
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), (route, width)
            if touch:
                page.goto(base)
                save(page, frames, f"home-{width}")
                lab_nav(page).tap()
                expect(page.locator("#foil-quick-controls")).not_to_have_attribute("data-pending", "")
                expect(page.locator("#foil-specimens [data-surface=surgefoil]")).to_be_visible()
                quick = page.get_by_role("slider", name="Move the light", exact=True)
                if quick.is_visible():
                    quick.press("End")
                    expect(page.get_by_role("slider", name="Move the light horizontally")).to_have_value("100")
                page.locator(PRESET).select_option("etched")
                expect(page.locator("#foil-specimens [data-surface=etched]")).to_be_visible()
                save(page, frames, f"lab-{width}")
                page.go_back()
                expect(page.locator(PRESET)).to_have_value("surge")
                page.go_back()
                expect(page.locator(HOME)).to_be_visible()
            print(f"PASS F · {width}×{height}, native navigation and no page overflow", flush=True)


def warm(browser, base, art):
    # Leave routing disabled so Chromium can reuse its native HTTP cache.
    with browser.new_context() as ctx:
        page = ctx.new_page()
        page.goto(base, wait_until="domcontentloaded")
        lab_nav(page).click()
        expected = page.locator('script[src*="/assets/js/foil-lab.js"]').get_attribute("src")
        page.locator(PRESET).select_option("galaxy")
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(PRESET)).to_have_value("galaxy")
        expect(page.locator('script[src*="/assets/js/foil-lab.js"]')).to_have_attribute("src", expected)
        galaxy = page.locator('[data-slot="1"] [data-surface="galaxyfoil"]')
        expect(galaxy).to_have_attribute("data-ms-physical", "38e083ce-0f15-4ff0-8af1-747565f2d0d8")
        expect(galaxy.or_(page.locator('[data-slot="1"] .foil-art-unavailable')).filter(visible=True)).to_be_visible()
        slider = page.get_by_role("slider", name="Move the light horizontally")
        slider.press("End")
        expect(slider).to_have_value("100")
        print("PASS G · returning visit, reload, stable asset URI and restored exact comparison", flush=True)
    with browser.new_context(java_script_enabled=False) as ctx:
        fixture(ctx, base, art, outage=True)
        page = ctx.new_page()
        page.goto(base + "/card/")
        page.get_by_role("link", name=re.compile("The Foil Laboratory")).click()
        expect(page.locator("#treatment-directory")).to_be_visible()
        expect(page.get_by_role("link", name=re.compile("Inspect this printing of Sol Ring")).first).to_be_visible()
        print("PASS · archive discovery and exact printing links with JavaScript disabled", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--artwork", required=True, type=Path)
    parser.add_argument("--frames", type=Path)
    args = parser.parse_args()
    if args.frames:
        args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        journeys(browser, args.base_url, args.artwork, args.frames)
        weekly(browser, args.base_url, args.artwork, args.frames)
        weekly(browser, args.base_url, args.artwork, args.frames, cached=True)
        weekly(browser, args.base_url, args.artwork, args.frames, mobile=True)
        responsive(browser, args.base_url, args.artwork, args.frames)
        warm(browser, args.base_url, args.artwork)
