"""Verify the real pages, seasonal clock and exact links with recorded card data."""
import argparse
from datetime import datetime
import json
from pathlib import Path
import runpy
from urllib.parse import parse_qs, urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
RECORDS = json.loads((ROOT / "docs/research/growth-31-printings.json").read_text())["guides"]
GUIDES = json.loads((ROOT / "data/guides.json").read_text())
WIDTHS = (320, 390, 768, 1024, 1440, 1920)
MIST = ".ms-edge-atmosphere"
PICKS = {
    "traveling-chocobo": ("fin", "551", "foil"),
    "nazgul": ("ltr", "339", "nonfoil"),
    "ulamog-the-defiler": ("mh3", "476", "etched"),
    "sliver-queen": ("ocm1", "9", "foil"),
    "mox-jasper": ("tdm", "419", "foil"),
    "zilortha-strength-incarnate": ("cmm", "599", "etched"),
    "gifts-given": ("hho", "7†", "foil"),
}


def clock(day):
    return datetime.fromisoformat(day)


def no_provider(context):
    calls = []
    def observe(request):
        if any(token in urlsplit(request.url).netloc for token in
               ("plausible", "infolinks", "googletagmanager", "analytics.google", "googlesyndication",
                "doubleclick", "google-analytics")):
            calls.append(request.url)
    context.on("request", observe)
    return calls


def versioned_pages(browser, base, baseline, artwork, screenshots, width):
    with browser.new_context(viewport={"width": width, "height": 900}, device_scale_factor=1,
                             has_touch=width <= 430, is_mobile=width <= 430,
                             reduced_motion="reduce") as context:
        PRODUCT["install"](context, artwork)
        providers = no_provider(context)
        page = context.new_page()
        for label, origin, when in [
            ("standard", baseline, "2026-11-30T23:59:59+00:00"),
            ("december", base, "2026-12-01T00:00:00+00:00"),
            ("january", base, "2027-01-01T00:00:00+00:00"),
        ]:
            page.clock.set_fixed_time(clock(when))
            page.goto(origin + "/card/")
            expect(page.locator(MIST + " > span")).to_have_count(4)
            assert page.locator(MIST).get_attribute("aria-hidden") == "true"
            assert page.locator(MIST).evaluate("el => el.hasAttribute('data-winter')") == (label == "december")
            page.locator("#hub-total").wait_for()
            PRODUCT["no_overflow"](page, width)
            paint = page.locator(MIST).evaluate("""el => {
                const lane = el.querySelector('.ms-winter-snow');
                const snow = lane && getComputedStyle(lane, "::before");
                const secondLayer = lane && getComputedStyle(lane, "::after");
                const main = document.querySelector('main').getBoundingClientRect();
                return {container: getComputedStyle(el).pointerEvents, snow: snow?.pointerEvents,
                        left: lane?.getBoundingClientRect().right, backgroundLimit: main.left,
                        content: snow?.content, animation: snow?.animationName,
                        layers: snow && (snow.backgroundImage.match(/radial-gradient/g) || []).length,
                        secondary: secondLayer?.content, fog: getComputedStyle(el.firstElementChild).backgroundImage};
            }""")
            if label == "december":
                assert paint["layers"] == 5 and paint["secondary"] != "none", paint
                assert paint["snow"] == paint["container"] == "none", paint
                assert paint["animation"] == "none", paint
                if width <= 620:
                    assert paint["left"] > paint["backgroundLimit"] and 32 <= paint["left"] <= 56, paint
                    assert "96, 124, 159" in paint["fog"], paint
                else:
                    assert paint["left"] <= max(28, paint["backgroundLimit"]) and "229, 237, 249" in paint["fog"], paint
                page.evaluate("""() => {
                    const consent = document.createElement('div');
                    consent.className = 'cky-consent-container';
                    consent.style.display = 'none';
                    document.body.append(consent);
                }""")
                assert page.locator(MIST + " .ms-winter-snow").first.evaluate(
                    "el => getComputedStyle(el,'::before').content") != "none"
                page.locator(".cky-consent-container").evaluate("el => el.remove()")
                button = page.get_by_role("button", name="Premium Treatments")
                button.click()
                expect(button).to_have_attribute("aria-pressed", "true")
                page.get_by_role("button", name=f"All {len(GUIDES)} Guides").click()
            elif label == "standard":
                standard = paint["fog"]
                assert paint["content"] is None, paint
            else:
                assert paint["content"] is None and paint["fog"] == standard, paint
            page.evaluate("window.scrollTo(0,0)")
            page.evaluate("Promise.all([...document.images].filter(img => img.loading !== 'lazy').map(img => img.decode().catch(() => {})))")
            page.screenshot(path=screenshots / f"archive-{width}-{label}.png")
        assert not providers, providers
    print(f"PASS seasonal archive {width}px, standard January fog, no overflow or provider requests")


def active_session(browser, base, artwork, screenshots):
    with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
        PRODUCT["install"](context, artwork)
        page = context.new_page()
        page.clock.set_fixed_time(clock("2026-12-15T09:00:00+00:00"))
        page.goto(base + "/")
        page.locator(MIST).wait_for()
        assert page.locator(MIST).evaluate("""el => {
            const snow = getComputedStyle(el.querySelector('.ms-winter-snow'), '::before');
            return snow.animationName === 'ms-winter-fall' && snow.animationDuration === '14s' &&
                el.getAnimations({subtree: true}).some(anim => anim.playState === 'running');
        }""")
        page.evaluate("Promise.all([...document.images].filter(img => img.loading !== 'lazy').map(img => img.decode().catch(() => {})))")
        a = screenshots / "home-1440-december-first.png"
        b = screenshots / "home-1440-december-later.png"
        page.screenshot(path=a)
        page.wait_for_timeout(4000)
        page.screenshot(path=b)
        edge = (0, 115, 45, 725)
        with Image.open(a) as first, Image.open(b) as second:
            assert ImageChops.difference(first.crop(edge), second.crop(edge)).getbbox()
        new_page = context.new_page()
        new_page.clock.install(time=clock("2026-12-31T23:59:55+00:00"))
        new_page.goto(base + "/card/")
        expect(new_page.locator(MIST)).to_have_attribute("data-winter", "")
        new_page.clock.fast_forward(5000)
        assert new_page.locator(MIST).get_attribute("data-winter") is None
        # Playwright's clock is shared by the context, including the original tab.
        page.clock.set_fixed_time(clock("2026-12-15T09:00:00+00:00"))
        for route in ("/deck/", "/foil-lab/", "/original-mtg-printings/"):
            page.goto(base + route)
            expect(page.locator(MIST)).to_have_attribute("data-winter", "")
            page.clock.set_fixed_time(clock("2027-01-01T00:00:00+00:00"))
            page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))")
            expect(page.locator(MIST)).to_have_count(0)
            page.clock.set_fixed_time(clock("2026-12-15T09:00:00+00:00"))
        for route in ("/privacy/", "/terms/", "/contact/"):
            page.goto(base + route)
            expect(page.locator(MIST)).to_have_count(0)
        print("PASS homepage snow moves; live tab expires on schedule; winter enabled on collector routes and absent on utility pages")


def exact_printings(browser, base, artwork, screenshots):
    by_id, by_oracle, named = {}, {}, {}
    for guide in RECORDS.values():
        cards = []
        for record in guide["catalogue_records"]:
            if record["oracle_id"] != guide["oracle_id"]:
                continue
            cards.append({**guide["card"], **record, "name": guide["name"], "object": "card",
                          "games": ["paper"], "digital": False,
                          "image_uris": {"normal": record["image"]}, "scryfall_uri": record["source"],
                          "prints_search_uri": f'https://api.scryfall.com/cards/search?q=oracleid%3A{record["oracle_id"]}',
                          "prices": {}})
        by_id.update((card["id"], card) for card in cards)
        by_oracle[guide["oracle_id"]] = cards
        named[guide["name"]] = by_id[guide["initial_printing_id"]]

    for width in (390, 1440):
        with browser.new_context(viewport={"width": width, "height": 900}, reduced_motion="reduce") as context:
            PRODUCT["install"](context, artwork, list(by_id.values()))
            providers = no_provider(context)
            def catalogue(route):
                request = urlsplit(route.request.url)
                query = parse_qs(request.query)
                rest = request.path.removeprefix("/cards/")
                if rest in by_id:
                    route.fulfill(json=by_id[rest])
                elif rest == "mh3/383":
                    route.fulfill(json=next(card for card in by_id.values()
                                            if (card["set"], card["collector_number"], card["lang"]) == ("mh3", "383", "en")))
                elif rest == "named" and (name := query.get("exact", [""])[0]) in named:
                    route.fulfill(json=named[name])
                elif rest == "search" and (oracle := query.get("q", [""])[0].split("oracleid:")[-1].split(" ")[0]) in by_oracle:
                    cards = by_oracle[oracle]
                    route.fulfill(json={"data": cards, "total_cards": len(cards), "has_more": False})
                else:
                    route.fallback()
            context.route("https://api.scryfall.com/**", catalogue)
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            for slug, (code, number, finish) in PICKS.items():
                guide = RECORDS[slug]
                page.goto(base + f"/card/{slug}/")
                expect(page.locator("h1")).to_have_text(guide["name"])
                expect(page.locator("link[rel=canonical]")).to_have_attribute("href", f"https://manascout.co.uk/card/{slug}/")
                title = page.title()
                assert page.evaluate("(name) => window.ManaScout.guidePath(name)", guide["name"]) == f"/card/{slug}/"
                selected = next(card for card in by_oracle[guide["oracle_id"]]
                                if (card["set"], card["collector_number"], card["lang"]) ==
                                   (code, number, "ja" if slug == "traveling-chocobo" else "en"))
                page.locator(f'a[href^="?printing={selected["id"]}&finish={finish}"]').first.click()
                card = page.locator("#card-details [data-ms-physical]").first
                expect(card).to_have_attribute("data-ms-physical", selected["id"])
                assert parse_qs(urlsplit(page.url).query)["finish"] == [finish]
                expect(page.locator("#card-details")).to_contain_text(f"{code.upper()} #{number}")
                assert page.title() == title
                PRODUCT["no_overflow"](page, width)
                if slug in ("traveling-chocobo", "nazgul", "ulamog-the-defiler"):
                    page.locator("h1").scroll_into_view_if_needed()
                    assert page.locator("main figure img").evaluate_all("""async imgs => {
                        imgs.forEach(img => { img.loading = "eager"; });
                        await Promise.all(imgs.map(img => img.decode()));
                        return imgs.every(img => img.naturalWidth > 0);
                    }""")
                    page.screenshot(path=screenshots / f"{slug}-{width}.png")
            page.goto(base + "/")
            archive = page.get_by_role("link", name="Week 007 · Ulamog, the Defiler")
            expect(archive).to_have_attribute(
                "href", "/card/ulamog-the-defiler/?printing=339f83ca-4f46-4246-be23-5ca4add31d81&finish=foil")
            expect(archive).to_have_attribute("data-printing-resolved", "true")
            archive.click()
            expect(page.locator("#card-details .ms-physical").first).to_have_attribute(
                "data-ms-physical", "339f83ca-4f46-4246-be23-5ca4add31d81")
            assert parse_qs(urlsplit(page.url).query)["finish"] == ["foil"]
            assert not errors and not providers, (errors, providers)
        print(f"PASS seven guide routes, alternate exact finishes and Week 007 handoff at {width}px")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--baseline-url", required=True)
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path, required=True)
    args = parser.parse_args()
    args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        exact_printings(browser, args.base_url, args.artwork, args.screenshots)
        for width in WIDTHS:
            versioned_pages(browser, args.base_url, args.baseline_url, args.artwork, args.screenshots, width)
        active_session(browser, args.base_url, args.artwork, args.screenshots)


if __name__ == "__main__":
    main()
