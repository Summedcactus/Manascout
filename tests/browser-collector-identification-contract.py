"""Verify visual comparisons and exact preview links against recorded paper catalogue data."""
import argparse
from datetime import datetime
import json
from pathlib import Path
import runpy
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
LEDGER = json.loads((ROOT / "docs/research/growth-32-printings.json").read_text())["guides"]
GUIDES = {slug: entry for slug, entry in LEDGER.items() if "figures" in entry}

WAKE = "2026-12-01T09:00:00+00:00"
BASELINE_SECTIONS = {
    "black-lotus": "#black-lotus-art-heading",
    "force-of-will": "#force-art-heading",
    "captain-jean-luc-picard": "#picard-art-heading",
    "mox-opal": "#mox-opal-art-heading",
    "jeweled-lotus": "#jeweled-lotus-foil-heading",
    "dark-ritual": "#dark-ritual-art-heading",
    "lotus-petal": "#lotus-petal-foil-heading",
    "mana-vault": "#vault-foil-heading",
    "cyclonic-rift": "#rift-art-heading",
    "brainstorm": "#brainstorm-art-heading",
    "ancient-tomb": "#ancient-tomb-art-heading",
    "doubling-season": "#doubling-season-foil-heading",
}


def install(context, artwork):
    cards = {}
    for entry in GUIDES.values():
        cards.update((record["id"], {"object": "card", **record})
                     for record in entry["catalogue_records"].values())
    PRODUCT["install"](context, artwork, list(cards.values()))

    def catalogue(route):
        request = urlsplit(route.request.url)
        query = parse_qs(request.query)
        path = request.path
        if path.removeprefix("/cards/") in cards:
            route.fulfill(json=cards[path.removeprefix("/cards/")])
            return
        if path == "/cards/named":
            for card in cards.values():
                if card["name"] in query.get("exact", []) and card["lang"] == "en":
                    route.fulfill(json=card)
                    return
        if path == "/cards/search":
            for card in cards.values():
                if card["oracle_id"] in query.get("q", [""])[0]:
                    result = [row for row in cards.values()
                              if row["oracle_id"] == card["oracle_id"]]
                    route.fulfill(json={"object": "list", "data": result,
                                        "total_cards": len(result), "has_more": False})
                    return
        route.fallback()

    context.route("https://api.scryfall.com/**", catalogue)

    def historical_image(route):
        parts = urlsplit(route.request.url).path.split("/")
        code, collector = parts[-2], Path(parts[-1]).stem
        for record in cards.values():
            if (record["set"], record["collector_number"]) == (code, collector):
                route.fulfill(path=artwork / f'{record["id"]}.jpg', content_type="image/jpeg")
                return
        route.fallback()

    context.route("https://mtg.wtf/cards_hq/**", historical_image)


def art_ready(locator):
    assert locator.count() > 0
    for image in locator.all():
        assert image.get_attribute("alt").strip()
        image.evaluate("image => { image.loading = 'eager'; }")
        expect(image).to_have_js_property("complete", True)
        image.page.wait_for_function("""element => element.isConnected &&
            element.complete && element.naturalWidth > 0""", arg=image.element_handle())


def audit(browser, args, width, screenshots):
    with browser.new_context(viewport={"width": width, "height": 920}, device_scale_factor=1,
                             is_mobile=width <= 430, has_touch=width <= 430,
                             reduced_motion="reduce") as context:
        install(context, args.artwork)
        page = context.new_page()
        page.clock.set_fixed_time(datetime.fromisoformat(WAKE))
        errors, provider_calls = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def observe(request):
            host = urlsplit(request.url).hostname or ""
            if any(name in host for name in ("plausible", "infolinks", "googletagmanager",
                                            "google-analytics", "googlesyndication", "doubleclick")):
                provider_calls.append(request.url)

        page.on("request", observe)
        for slug, entry in GUIDES.items():
            path = f"/card/{slug}/"
            if screenshots:
                page.goto(args.baseline_url + path, wait_until="domcontentloaded")
                art_ready(page.locator("main .guide-static-art img"))
                page.screenshot(path=screenshots / f"{slug}-{width}-before-opening.png")
                baseline = page.locator(BASELINE_SECTIONS[slug])
                baseline.evaluate("el => el.scrollIntoView({block:'start', behavior:'instant'})")
                page.screenshot(path=screenshots / f"{slug}-{width}-before-section.png")

            page.goto(args.base_url + path, wait_until="domcontentloaded")
            title = page.title()
            canonical = f"https://manascout.co.uk{path}"
            expect(page.locator("link[rel=canonical]")).to_have_attribute("href", canonical)
            expect(page.locator("meta[name=robots]")).not_to_have_attribute("content", "noindex,follow")
            expect(page.get_by_role("heading", name=entry["name"], exact=True, level=1)).to_be_visible()
            module = page.get_by_role("region", name=entry["heading"])
            jump = page.locator(f'.guide-jump-links [href="#{entry["fragment"]}"]')
            expect(jump).to_be_visible()
            expect(module.locator(".guide-variant-grid figure")).to_have_count(len(entry["figures"]))
            art_ready(page.locator("main .guide-static-art img"))
            art_ready(module.locator("img"))
            assert module.locator("img").count() >= 2
            PRODUCT["no_overflow"](page, width)
            expect(page.locator(".ms-edge-atmosphere")).to_have_attribute("data-winter", "")
            if screenshots:
                page.screenshot(path=screenshots / f"{slug}-{width}-after-opening.png")

            jump.press("Enter")
            page.wait_for_url(lambda url: urlsplit(url).path == path and
                                     urlsplit(url).fragment == entry["fragment"])
            if screenshots:
                module.screenshot(path=screenshots / f"{slug}-{width}-after-comparison.png")
            for i, (key, fixture) in enumerate(entry["figures"].items()):
                record = entry["catalogue_records"][key]
                figure = module.locator(f'figure[data-printing-id="{record["id"]}"]')
                expect(figure).to_contain_text(record["artist"])
                link = figure.get_by_role("link")
                assert link.evaluate("el => el.getBoundingClientRect().height >= 44")
                url = urlsplit(link.get_attribute("href"))
                assert parse_qs(url.query) == {"printing": [record["id"]], "finish": [fixture["preview_finish"]]}
                if width != 1440 and i > 0:
                    continue
                link.press("Enter")
                selected = page.locator("#card-details [data-ms-physical]").first
                expect(selected).to_have_attribute("data-ms-physical", record["id"])
                expect(page.locator("#card-details")).to_contain_text(
                    f'{record["set"].upper()} #{record["collector_number"]}')
                assert parse_qs(urlsplit(page.url).query)["finish"] == [fixture["preview_finish"]]
                assert page.title() == title
                expect(page.locator("link[rel=canonical]")).to_have_attribute("href", canonical)
                PRODUCT["no_overflow"](page, width)
            assert not errors and not provider_calls, (slug, errors, provider_calls)
            print(f"PASS {slug} at {width}px")
        if width == 1440:
            # Special cases must reach the explorer even with Japanese or star-suffix records.
            for slug in ("cyclonic-rift", "mana-vault"):
                entry = GUIDES[slug]
                key = "soa/144" if slug == "cyclonic-rift" else "sld/796★"
                record = entry["catalogue_records"][key]
                path = f"/card/{slug}/"
                page.goto(args.base_url + path)
                link = page.locator(f'[data-collector-comparison] a[href*="{record["id"]}"]')
                link.press("Enter")
                expect(page.locator("#card-details [data-ms-physical]").first).to_have_attribute(
                    "data-ms-physical", record["id"])
            print("PASS Japanese silver scroll and star-suffix Fallout foil exact handoff")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--baseline-url", required=True)
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--width", action="append", type=int)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for width in args.width or (320, 390, 768, 1440, 1920):
            audit(browser, args, width, args.screenshots if width in (390, 1440) else None)


if __name__ == "__main__":
    main()
