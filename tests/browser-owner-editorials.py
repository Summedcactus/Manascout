"""Exercise the four authored guides and exact Griselbrand feature in staged Chromium."""
import argparse
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import re
import runpy
from urllib.parse import parse_qs, urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
RECORDS = json.loads((ROOT / "docs/research/growth-46-printings.json").read_text())["records"]
POSTER = PRODUCT["WEEKLY"]
SMAUG = PRODUCT["SMAUG_RECORDS"][0]
WIDTHS = (320, 390, 768, 1024, 1280, 1366, 1440, 1920)
ARTICLES = {
    "the-one-ring": ("g44-the-one-ring", "An acid trip from the pits of Mordor"),
    "black-lotus": ("g44-black-lotus", "Overhyped and historically important"),
    "deflecting-swat": ("swat-board-wipe-heading", "Can Deflecting Swat counter a board wipe?"),
    "sol-ring": ("g44-sol-ring", "Deadpool and a dog bowl"),
    "doctor-doom": ("doom-printing-art", "Four versions of the Doombot commander"),
}
ATTR = "data-weekly-effects-paused"
PROVIDERS = re.compile(r"googlesyndication|infolinks|plausible|affiliate|google-analytics", re.I)


def context(browser, args, width=1440, reduced=False):
    ctx = browser.new_context(viewport={"width": width, "height": 844 if width <= 390 else 900},
                              is_mobile=width <= 390, has_touch=width <= 390, timezone_id="Europe/London",
                              reduced_motion="reduce" if reduced else "no-preference")
    records = [{**row, "object": "card", "prices": {"usd": "2.00", "usd_foil": "5.00"}}
               for row in RECORDS.values()]
    PRODUCT["install"](ctx, args.artwork, [*records, *PRODUCT["SMAUG_RECORDS"]])

    def art(route):
        file = args.artwork / (Path(urlsplit(route.request.url).path).stem + ".jpg")
        if file.is_file():
            route.fulfill(path=file, content_type="image/jpeg")
        else:
            route.abort()

    ctx.route("https://cards.scryfall.io/**", art)
    return ctx


def visit(page, args, path):
    response = page.goto(args.base_url + path, wait_until="domcontentloaded")
    assert response.ok, (path, response.status)
    return page


def centre(locator):
    selector = "el => el.scrollIntoView({block:'center', behavior:'instant'})"
    locator.evaluate(selector)
    expect(locator).to_be_in_viewport()


def verified_image(locator, identity):
    locator.scroll_into_view_if_needed()
    locator.evaluate("image => image.decode()")
    assert identity in locator.get_attribute("src")
    assert locator.evaluate("image => image.naturalWidth > 0")


def capture(page, args, name):
    page.screenshot(path=args.frames / (name + ".png"), style=".site-header { position: relative; }")


def assert_exact(page, card, finish, route):
    address = urlsplit(page.url)
    assert address.path == route
    assert parse_qs(address.query).get("printing") == [card["id"]]
    assert parse_qs(address.query).get("finish") == [finish]


def editorials(browser, args):
    with context(browser, args, reduced=True) as ctx:
        page = ctx.new_page()
        for slug, (subject, title) in ARTICLES.items():
            visit(page, args, f"/card/{slug}/")
            expect(page.get_by_role("heading", name=title)).to_be_visible()
            photos = '#black-lotus-identity-heading + .guide-variant-grid img' if slug == "black-lotus" else f"#{subject} img"
            for image in page.locator(photos).all():
                image.scroll_into_view_if_needed()
                image.evaluate("image => image.decode()")
            heading = page.get_by_role("heading", name=title)
            heading.evaluate("element => element.scrollIntoView({block:'start',behavior:'instant'})")
            capture(page, args, slug)
            if slug == "deflecting-swat":
                module = page.locator('[aria-labelledby="swat-foil-heading"]')
                for image in module.locator("img").all():
                    image.scroll_into_view_if_needed()
                    image.evaluate("image => image.decode()")
                module.evaluate("element => element.scrollIntoView({block:'start',behavior:'instant'})")
                capture(page, args, "deflecting-swat-printings")
        visit(page, args, "/card/the-one-ring/")
        expect(page.locator("#ring-foil-heading + p")).to_contain_text("Black Speech in Tengwar")
        page.get_by_role("link", name="Compare the two poster foils").press("Enter")
        expect(page.locator(".cmp-grid article")).to_have_count(2)
        expect(page.locator(".cmp-grid")).to_contain_text("LTR #748z")
        expect(page.locator(".cmp-grid [data-surface=doublerainbow]")).to_be_visible()
        visit(page, args, "/card/black-lotus/")
        page.get_by_role("link", name="Compare Alpha, Beta and Unlimited together").click()
        expect(page.locator(".cmp-grid article")).to_have_count(3)
        expect(page.locator(".cmp-grid")).to_contain_text("LEA #232")
        expect(page.locator(".cmp-grid")).to_contain_text("LEB #233")
        expect(page.locator(".cmp-grid")).to_contain_text("2ED #233")
        visit(page, args, "/card/sol-ring/")
        page.get_by_role("link", name="Compare the two Deadpool foil records").click()
        expect(page.locator(".cmp-grid")).to_contain_text("SLD #IFIYW-10")
        expect(page.locator(".cmp-grid")).to_contain_text("Dazzle Foil")
        page.get_by_role("link", name="Compare both exact copies in the Foil Lab").click()
        expect(page.locator("#foil-specimens")).to_contain_text("Surge Foil")
        expect(page.locator("#foil-specimens")).to_contain_text("Traditional Foil")
        expect(page.locator("#foil-specimens")).to_contain_text("WHO #836")
    for width in (320, 390):
        with context(browser, args, width, reduced=True) as ctx:
            page = ctx.new_page()
            for slug, (_, title) in ARTICLES.items():
                visit(page, args, f"/card/{slug}/")
                PRODUCT["no_overflow"](page, width)
                expect(page.get_by_role("heading", name=title)).to_be_visible()
    print("PASS four articles and Doom, exact Ring/Lotus/Deadpool comparisons and Doctor Who Lab", flush=True)


def weekly(browser, args, width):
    with context(browser, args, width) as ctx:
        page = ctx.new_page()
        page.clock.set_fixed_time(datetime(2026, 12, 16, 15, tzinfo=timezone.utc))
        calls, errors = [], []
        page.on("request", lambda request: calls.append(request.url) if PROVIDERS.search(request.url) else None)
        page.on("pageerror", lambda error: errors.append(str(error)))
        visit(page, args, "/")
        week = page.locator("#card-of-the-week")
        expect(week).to_have_attribute("data-weekly-id", POSTER["id"])
        expect(week).to_have_attribute(ATTR, "true")
        art = week.locator("#card-week-image")
        verified_image(art, POSTER["id"])
        expect(week).to_have_attribute("data-weekly-printing-id", POSTER["id"])
        expect(week).to_have_attribute("data-weekly-art-state", "ready")
        expect(week).to_have_attribute(ATTR, "false")
        stage = week.locator(".weekly-card-stage")
        expect(stage).to_have_attribute("data-surface", "foil")
        ref = stage.locator(".ms-physical-reflection")
        expect(ref).to_have_css("visibility", "visible")
        expect(ref).to_have_css("animation-play-state", "running")
        expect(page.locator(".ms-edge-atmosphere")).to_have_attribute("data-winter", "")
        PRODUCT["no_overflow"](page, width)
        if width in (390, 1440):
            centre(art)
            capture(page, args, "griselbrand-weekly-mobile" if width == 390 else "griselbrand-weekly-desktop")
            bounds = stage.bounding_box()
            x, y = bounds["x"]+bounds["width"]*.69, bounds["y"]+bounds["height"]*.41
            if width == 390:
                session = ctx.new_cdp_session(page)
                session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                expect(week).to_have_attribute("data-weekly-interacting", "true")
                session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            else:
                page.mouse.move(x, y)
                expect(week).to_have_attribute("data-weekly-interacting", "true")
                page.mouse.move(width - 20, 40)
            expect(week).to_have_attribute("data-weekly-presentation", "idle")
        if width == 1440:
            page.add_style_tag(content=".weekly-card-float,.weekly-card-shell{animation:none!important;transform:none!important}")
            centre(art)
            bounds = art.bounding_box()
            clip = {"x": bounds["x"]+bounds["width"]*.2,"y": bounds["y"]+bounds["height"]*.22,
                    "width": bounds["width"]*.6,"height": bounds["height"]*.52}
            before = Image.open(BytesIO(page.screenshot(clip=clip))).convert("RGB")
            page.wait_for_timeout(2800)
            after = Image.open(BytesIO(page.screenshot(clip=clip))).convert("RGB")
            changed = sum(max(pixel)>9 for pixel in ImageChops.difference(before,after).getdata()) / (before.width*before.height)
            assert changed > .025, f"Traditional Foil changed only {changed:.2%} within the fixed artwork"
            before.save(args.frames/"griselbrand-foil-frame-1.png")
            after.save(args.frames/"griselbrand-foil-frame-2.png")
            scene = week.locator(".weekly-scene")
            pose = lambda: scene.evaluate("el => getComputedStyle(el,'::before').transform")
            first = pose()
            page.wait_for_timeout(800)
            assert first != pose()
            page.evaluate("""() => {
                Object.defineProperty(document, 'hidden', { configurable: true, value: true });
                document.dispatchEvent(new Event('visibilitychange'));
            }""")
            expect(week).to_have_attribute(ATTR, "true")
            expect(ref).to_have_css("animation-play-state", "paused")
            expect(scene).to_be_visible()
            assert scene.evaluate("el => getComputedStyle(el,'::before').animationPlayState") == "paused"
            page.evaluate("""() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }""")
            expect(ref).to_have_css("animation-play-state", "running")
            print(f"PASS fixed-card Traditional Foil changed {changed:.1%} of sampled artwork pixels, independent crimson scene and hidden-tab pause", flush=True)
        page.emulate_media(reduced_motion="reduce")
        expect(ref).to_have_css("animation-name", "none")
        expect(ref).to_have_css("visibility", "visible")
        assert week.locator(".weekly-scene").evaluate("el => getComputedStyle(el,'::before').animationName") == "none"
        page.evaluate("window.scrollTo(0,0)")
        expect(week).to_have_attribute(ATTR, "true")
        if width == 1440:
            page.clock.set_fixed_time(datetime(2027, 1, 1, tzinfo=timezone.utc))
            page.reload(wait_until="domcontentloaded")
            expect(page.locator(".ms-edge-atmosphere")).to_be_attached()
            assert page.locator(".ms-edge-atmosphere").get_attribute("data-winter") is None
            expect(week).to_have_class(re.compile(r"\bweekly-theme-griselbrand\b"))
        assert not errors and not calls, (errors, calls)
    print(f"PASS {width}px Griselbrand identity, shared foil, normal and reduced motion, no horizontal overflow and providers off", flush=True)


def handoffs_and_failures(browser, args):
    with context(browser, args, 390, reduced=True) as ctx:
        page = ctx.new_page()
        visit(page, args, "/")
        week = page.locator("#card-of-the-week")
        link = week.get_by_role("link", name="Read the Griselbrand printing guide")
        link.click()
        assert_exact(page, POSTER, "foil", "/card/griselbrand/")
        expect(page.locator("#card-details [data-surface=foil]")).to_be_visible()
        page.get_by_role("link", name="check INR #485 in the Printing Identifier").click()
        expect(page.locator("#identifier-results")).to_contain_text("INR #485")
        page.go_back()
        assert_exact(page, POSTER, "foil", "/card/griselbrand/")
        page.get_by_role("link", name="Preview Griselbrand as commander in Deck Studio").click()
        assert_exact(page, POSTER, "foil", "/deck/")
        expect(page.locator("#card-preview[open] #preview-id")).to_have_text(POSTER["id"])
        visit(page, args, "/")
        archive = page.get_by_role("link", name="Week 010 · Smaug the Magnificent")
        archive.click()
        assert_exact(page, SMAUG, "foil", "/card/smaug-the-magnificent/")
        expect(page.locator("#card-details [data-surface=gleaminggold]")).to_be_visible()
        archived = page.locator("#g44-smaug-the-magnificent")
        for image in archived.locator("img").all():
            image.scroll_into_view_if_needed()
            image.evaluate("image => image.decode()")
        archived.evaluate("element => element.scrollIntoView({block:'start',behavior:'instant'})")
        capture(page, args, "archived-smaug")

    with context(browser, args, 390) as ctx:
        ctx.route("https://api.scryfall.com/**", lambda r: r.abort())
        page = ctx.new_page()
        visit(page, args, "/")
        week = page.locator("#card-of-the-week")
        verified_image(week.locator("#card-week-image"), POSTER["id"])
        expect(week).to_have_attribute("data-weekly-art-state", "ready")
        expect(week).not_to_have_attribute("data-weekly-printing-id", POSTER["id"])
        assert POSTER["id"] in week.get_by_role("link", name="Read the Griselbrand printing guide").get_attribute("href")
        ctx.route(re.compile("https://cards.scryfall.io/.+" + POSTER["id"]), lambda route: route.fallback()
                  if "retry" in parse_qs(urlsplit(route.request.url).query) else route.abort())
        visit(page, args, "/")
        week.locator("#card-week-image").scroll_into_view_if_needed()
        retry = week.get_by_role("button", name="Retry artwork")
        expect(week).to_have_attribute("data-weekly-art-state", "failed")
        expect(retry).to_be_visible()
        retry.press("Enter")
        expect(week).to_have_attribute("data-weekly-art-state", "ready")
        expect(week.get_by_role("link", name="Read the Griselbrand printing guide")).to_be_focused()
    print("PASS exact Griselbrand guide, Identifier and Deck Studio, archived Week 010, API outage and artwork retry", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:9067")
    parser.add_argument("--artwork", required=True, type=Path)
    parser.add_argument("--frames", required=True, type=Path)
    args = parser.parse_args()
    args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        editorials(browser, args)
        for width in WIDTHS:
            weekly(browser, args, width)
        handoffs_and_failures(browser, args)
        browser.close()


if __name__ == "__main__":
    main()
