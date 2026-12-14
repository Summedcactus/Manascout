"""Verify static Foil Lab guides and their live comparison handoffs in a staged browser."""
import argparse
import json
from pathlib import Path
import runpy
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FOIL = runpy.run_path(str(ROOT / "tests/browser-foil-lab-contract.py"))
CONFIG = json.loads((ROOT / "data/foil-editorial.json").read_text())
ORIGIN = "https://manascout.co.uk"
WEEK = "2026-12-14T12:00:00Z"
SIZES = ((320, 760), (390, 844), (768, 1024), (1024, 768), (1280, 800),
         (1366, 768), (1440, 900), (1920, 1080))


def visit(page, base, route):
    response = page.goto(base + route)
    assert response and response.status == 200, route


def frame(page, frames, file):
    if frames:
        page.screenshot(path=frames / f"{file}.png")


def ready_images(page):
    images = page.locator(".foil-editorial-scan img")
    images.first.scroll_into_view_if_needed()
    for image in images.all():
        expect(image).to_have_js_property("complete", True)
        assert image.evaluate("img => img.naturalWidth > 0"), image.get_attribute("src")


def static_articles(browser, base, art):
    with browser.new_context(java_script_enabled=False, viewport={"width": 390, "height": 844}) as context:
        traffic = FOIL["install"](context, base, art)
        page = context.new_page()
        visit(page, base, "/foil-lab/")
        expect(page.get_by_role("link", name="Jump to comparison")).to_be_visible()
        disclosure = page.get_by_text("Using the light and angle controls", exact=True)
        disclosure.focus()
        page.keyboard.press("Enter")
        expect(page.get_by_text("Pause holds the current pose", exact=False)).to_be_visible()
        for name, config in CONFIG["articles"].items():
            article = "/foil-lab/" + config["slug"] + "/"
            target = page.locator(f"#{name} .foil-guide-link")
            expect(target).to_have_attribute("href", article)
            target.focus()
            page.keyboard.press("Enter")
            page.wait_for_url(base + article)
            assert page.url == base + article
            expect(page.get_by_role("heading", level=1)).to_have_text(config["title"])
            expect(page.locator('link[rel="canonical"]')).to_have_attribute("href", ORIGIN + article)
            expect(page.locator(".foil-editorial-copy")).to_be_visible()
            expect(page.locator(".foil-editorial-specimen")).to_have_count(len(config["figures"]))
            expect(page.get_by_role("heading", name="Sources", exact=True)).to_be_visible()
            page.go_back()
        assert not any("api.scryfall.com" in address for address in traffic)
    print("PASS 12 native hub-to-article routes, static prose, figures, sources and canonicals with JavaScript disabled")


def journeys(browser, base, baseline, art, lab_art, frames):
    for width, height in SIZES:
        with browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce",
                                 permissions=["clipboard-read", "clipboard-write"], is_mobile=width < 500,
                                 has_touch=width < 500) as context:
            FOIL["install"](context, base, art)
            page = context.new_page()
            page.add_init_script("""navigator.clipboard.writeText = async text => {
                document.documentElement.dataset.copiedComparison = text;
            }""")
            page.clock.set_fixed_time(WEEK)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            visit(page, base, "/foil-lab/")
            FOIL["selection"](page, "surge")
            if width in (390, 1440):
                frame(page, frames, f"hub-after-{width}")
            page.get_by_role("link", name="Jump to comparison").click()
            expect(page.get_by_role("heading", name="Compare foil treatments")).to_be_in_viewport()
            page.locator("#surge .foil-guide-link").click()
            ready_images(page)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
            page.evaluate("window.scrollTo(0, 0)")
            frame(page, frames, f"surge-{width}")
            nav = page.get_by_role("navigation", name="Primary navigation")
            expect(nav.get_by_role("link", name="Foil Lab")).to_have_attribute("aria-current", "location")
            cta = page.get_by_role("link", name="Open Traditional vs Surge in the Foil Lab")
            cta.focus()
            cta.press("Enter")
            page.wait_for_url(base + "/foil-lab/?preset=surge#foil-comparison-heading")
            FOIL["selection"](page, "surge")
            expect(page.get_by_role("heading", name="Compare foil treatments")).to_be_in_viewport()
            expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex,follow")
            expect(page.locator('link[rel="canonical"]')).to_have_attribute("href", ORIGIN + "/foil-lab/")
            page.get_by_role("button", name="Copy comparison link").click()
            expect(page.locator("html")).to_have_attribute("data-copied-comparison", base + "/foil-lab/")
            page.go_back()
            expect(page.get_by_role("heading", level=1)).to_contain_text("Surge Foil MTG")
            assert not errors, errors
            if width in (390, 1440) and baseline:
                with browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce",
                                         is_mobile=width < 500, has_touch=width < 500) as reference:
                    FOIL["install"](reference, baseline, lab_art)
                    before = reference.new_page()
                    before.clock.set_fixed_time(WEEK)
                    visit(before, baseline, "/foil-lab/")
                    FOIL["selection"](before, "surge")
                    frame(before, frames, f"hub-before-{width}")
            print(f"PASS {width}px native jump, guide and exact comparison, share URL, back and no overflow")


def degraded_artwork(browser, base, art, frames):
    with browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce") as context:
        config = CONFIG["articles"]["etched"]
        records = json.loads((ROOT / "docs/research/foil-editorial/exact-printings.json").read_text())["records"]
        etched = records[config["figures"][0]]
        traffic = FOIL["install"](context, base, art, failed={etched["id"]})
        page = context.new_page()
        visit(page, base, "/foil-lab/etched-foil/")
        figure = page.locator(f'[data-record="{etched["id"]}"]')
        figure.scroll_into_view_if_needed()
        expect(figure.get_by_text("Artwork couldn’t load.", exact=True)).to_be_visible()
        inspection = figure.get_by_role("link", name="Inspect P30M #2 in ManaScout")
        expect(inspection).to_be_visible()
        address = urlsplit(inspection.get_attribute("href"))
        assert address.path == "/card/lotus-petal/"
        assert parse_qs(address.query) == {"printing": [etched["id"]], "finish": ["etched"]}
        expect(page.get_by_role("heading", name="Sources", exact=True)).to_be_visible()
        frame(page, frames, "failure-etched-390")
        visit(page, base, "/card/lotus-petal/")
        page.locator("[data-foil-editorial-link] a").click()
        assert page.url == base + "/foil-lab/etched-foil/"
        assert not any("googlesyndication" in url or "plausible" in url for url in traffic)
    print("PASS missing scan retains the exact Etched Foil action and evidence, and the card guide links back")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--baseline-url")
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--lab-artwork", type=Path, required=True)
    parser.add_argument("--frames", type=Path)
    args = parser.parse_args()
    if args.frames:
        args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        static_articles(browser, args.base_url, args.artwork)
        journeys(browser, args.base_url, args.baseline_url, args.artwork, args.lab_artwork, args.frames)
        degraded_artwork(browser, args.base_url, args.artwork, args.frames)


if __name__ == "__main__":
    main()
