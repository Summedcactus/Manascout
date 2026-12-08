"""Inspect the visible winter release on actual pages, including the CSS paint."""
import argparse
from collections import deque
from datetime import datetime
from io import BytesIO
import json
from pathlib import Path
import runpy
from statistics import quantiles
from urllib.parse import urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = runpy.run_path(str(ROOT / "tests/browser-phase10.py"))
WIDTHS = (320, 360, 390, 430, 768, 1024, 1280, 1366, 1440, 1920)
SEASONAL = (("home", "/"), ("archive", "/card/"), ("sol-ring", "/card/sol-ring/"),
            ("gifts-given", "/card/gifts-given/"), ("black-lotus", "/card/black-lotus/"))
WINTER_ONLY = (("deck", "/deck/"), ("original", "/original-mtg-printings/"), ("lab", "/foil-lab/"))
OTHER = (("about", "/about/"), ("privacy", "/privacy/"), ("support", "/support/"))
NOVEMBER = "2026-11-30T22:00:00+00:00"
DECEMBER = "2026-12-15T12:00:00+00:00"
JANUARY = "2027-01-01T00:00:00+00:00"
MIST = ".ms-edge-atmosphere"
LANE = ".ms-winter-snow"

GUARD = """() => {
    const body = document.body, main = body.querySelector('main');
    const rect = main.getBoundingClientRect();
    const mist = document.querySelector('.ms-edge-atmosphere');
    const header = body.querySelector('.site-header').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      layers: mist.querySelectorAll(':scope > span').length,
      aria: mist.getAttribute('aria-hidden'),
      z: getComputedStyle(mist).zIndex,
      mainZ: getComputedStyle(main).zIndex,
      headerZ: getComputedStyle(body.querySelector('.site-header')).zIndex,
      motion: [...mist.querySelectorAll(':scope > span')].some(e => e.getAnimations().some(a => a.playState === 'running')),
      pointer: getComputedStyle(mist).pointerEvents,
      interior: [rect.left, rect.right],
      lanes: [...mist.querySelectorAll('.ms-winter-snow:not([hidden])')].map(lane => {
          const r = lane.getBoundingClientRect();
          return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,edge:lane.dataset.edge,
                  before:getComputedStyle(lane,'::before').animationName,
                  after:getComputedStyle(lane,'::after').animationName,
                  width:r.width,header:header.bottom,interactive:getComputedStyle(lane).pointerEvents};
      })
    };
}"""


def viewport(width):
    height = {320: 760, 360: 800, 390: 844, 430: 900, 844: 390, 768: 1024, 1024: 768, 1280: 800,
              1366: 768, 1440: 900, 1920: 1080}[width]
    return {"width": width, "height": height}


def image(page, path=None):
    return Image.open(BytesIO(page.screenshot(path=path))).convert("RGB")


def largest(a, b):
    red, green, blue = ImageChops.difference(a, b).split()
    return ImageChops.lighter(ImageChops.lighter(red, green), blue)


def painted_clusters(delta, box, minimum=40):
    crop = delta.crop(box)
    points = {(x, y) for y in range(crop.height) for x in range(crop.width) if crop.getpixel((x, y)) >= minimum}
    result = []
    while points:
        start = points.pop()
        queue = deque([start])
        size = 1
        while queue:
            x, y = queue.popleft()
            for point in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if point in points:
                    queue.append(point)
                    points.remove(point)
                    size += 1
        if size >= 3:
            result.append(size)
    return result


def bounds(page, active):
    # Search can expand the main column after the catalogue response.
    # Measure the geometry after the resulting ResizeObserver fit.
    if active:
        page.wait_for_function(f"""() => {{
            const g = ({GUARD})();
            return g.lanes.every(lane => {{
                const gutter = lane.edge === 'left' ? g.interior[0] : innerWidth - g.interior[1];
                return lane.top >= lane.header - 1 && (innerWidth <= 620 || lane.width <= Math.max(28, gutter - 3));
            }});
        }}""")
    geometry = page.evaluate(GUARD)
    assert not geometry["overflow"] and geometry["layers"] == 4, geometry
    assert geometry["aria"] == "true" and geometry["pointer"] == "none", geometry
    assert int(geometry["z"]) < int(geometry["mainZ"]) < int(geometry["headerZ"]), geometry
    if active:
        assert len(geometry["lanes"]) == 2, geometry
        for g in geometry["lanes"]:
            assert g["top"] >= g["header"] - 1 and g["interactive"] == "none", g
            if page.viewport_size["width"] <= 620:
                assert 32 <= g["width"] <= 56, g
            else:
                width = page.viewport_size["width"]
                gutter = geometry["interior"][0] if g["edge"] == "left" else width - geometry["interior"][1]
                assert g["width"] <= max(28, gutter - 3), (g, geometry)
    return geometry


def no_providers(page):
    bad = []
    page.on("request", lambda event: bad.append(event.url) if any(
        token in (urlsplit(event.url).hostname or "") for token in
        ("infolinks", "plausible", "googlesyndication", "google-analytics", "googletagmanager", "doubleclick")) else None)
    return bad


def settle(page):
    page.evaluate("""async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter(im => im.loading !== 'lazy')
            .map(im => im.decode().catch(() => {})));
    }""")


def frames(browser, args, width):
    with browser.new_context(viewport=viewport(width), device_scale_factor=1, is_mobile=width <= 430,
                             has_touch=width <= 430, reduced_motion="reduce") as context:
        PRODUCT["install"](context, args.artwork)
        page = context.new_page()
        off = no_providers(page)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for name, path in SEASONAL:
            series = {}
            for tag, time in (("normal", NOVEMBER), ("reduced-december", DECEMBER), ("january", JANUARY),
                              ("december", DECEMBER)):
                reduced = tag != "december"
                page.emulate_media(reduced_motion="reduce" if reduced else "no-preference")
                page.clock.set_fixed_time(datetime.fromisoformat(time))
                page.goto(args.base_url + path, wait_until="domcontentloaded")
                expect(page.locator(MIST)).to_be_attached()
                active = "december" in tag
                assert page.locator(MIST).evaluate("e => e.hasAttribute('data-winter')") == active
                settle(page)
                geometry = bounds(page, active)
                assert geometry["motion"] is (not reduced), geometry
                if name == "archive":
                    spot = page.get_by_role("region", name="Three cards from Happy Holidays")
                    if active:
                        expect(spot).to_be_visible()
                        expect(spot.locator(".winter-spotlight-list a")).to_have_count(3)
                    else:
                        expect(spot).not_to_be_visible()
                snap = image(page, args.screenshots / f"{name}-{width}-{tag}.png")
                if reduced:
                    series[tag] = snap
                if tag == "reduced-december" and name in ("home", "archive") and width in (1280, 1366, 1440, 1920):
                    assert len(geometry["lanes"]) == 2 and min(g["width"] for g in geometry["lanes"]) >= 40, geometry
                    assert all(g["before"] == "none" and g["after"] == "none" for g in geometry["lanes"])
                    page.locator(LANE).evaluate_all("lanes => lanes.forEach(lane => lane.style.visibility = 'hidden')")
                    frozen = image(page)
                    delta = largest(snap, frozen)
                    flake_counts = []
                    for g in geometry["lanes"]:
                        box = tuple(round(g[k]) for k in ("left", "top", "right", "bottom"))
                        flake_counts.append(len(painted_clusters(delta, box)))
                    for count in flake_counts:
                        assert count >= 4, flake_counts
                    left, right = geometry["interior"]
                    assert delta.crop((round(left) + 1, 75, round(right) - 1, delta.height)).getbbox() is None
                    print(f"PAINT {name} {width}px isolated clear-background flakes {flake_counts}")
                    page.locator(LANE).evaluate_all("lanes => lanes.forEach(lane => lane.style.visibility = '')")
            edge = (0, 126, 8 if width <= 430 else 32, series["january"].height - 100)
            restored = largest(series["normal"], series["january"]).crop(edge)
            assert restored.getextrema()[1] <= 3, (name, width, restored.getextrema())
            winter = largest(series["normal"], series["reduced-december"]).crop(edge)
            assert sum(winter.histogram()[14:]) >= winter.width * winter.height * .16, (name, width)
        for name, path in OTHER:
            page.clock.set_fixed_time(datetime.fromisoformat(DECEMBER))
            page.goto(args.base_url + path)
            expect(page.locator(MIST)).to_have_count(0)
            expect(page.locator("[data-winter-spotlight]")).to_have_count(0)
            PRODUCT["no_overflow"](page, width)
            settle(page)
            image(page, args.screenshots / f"{name}-{width}-december.png")
        for name, path in WINTER_ONLY:
            page.clock.set_fixed_time(datetime.fromisoformat(DECEMBER))
            page.goto(args.base_url + path)
            expect(page.locator(MIST)).to_have_attribute("data-winter", "")
            expect(page.locator(LANE)).to_have_count(2)
            assert page.locator(MIST).evaluate("""layer => {
                const content = document.querySelector('body > main, body > .ds-app');
                return Number(getComputedStyle(layer).zIndex) < Number(getComputedStyle(content).zIndex)
                    && getComputedStyle(layer).pointerEvents === 'none';
            }""")
            PRODUCT["no_overflow"](page, width)
            page.clock.set_fixed_time(datetime.fromisoformat(JANUARY))
            page.reload()
            expect(page.locator(MIST)).to_have_count(0)
        assert not off and not errors, (width, off, errors)
    print(f"PASS {width}px full-viewport routes, visible silver paint, unclipped foreground and January restoration", flush=True)


def mobile_paint(browser, args):
    for width in (320, 360, 390, 430, 844):
        with browser.new_context(viewport=viewport(width), is_mobile=True, has_touch=True) as ctx:
            PRODUCT["install"](ctx, args.artwork)
            page = ctx.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat(DECEMBER))
            page.goto(args.base_url + "/card/")
            settle(page)
            lanes = page.locator(LANE)
            expect(lanes).to_have_count(2)
            # Paint subtraction separates small snow highlights from the mist and the archive content.
            # Pause in place for each screenshot pair, then let the living page advance.
            regions = [(0, 105, 24, viewport(width)["height"] - 15),
                       (width - 24, 105, width, viewport(width)["height"] - 15)]
            counts, stills = [], []
            layer = page.locator(MIST)
            for index in range(2):
                layer.evaluate("e => e.setAttribute('data-paused','')")
                before = image(page, args.screenshots / f"mobile-snow-{width}-{index}.png")
                lanes.evaluate_all("nodes => nodes.forEach(e => e.style.visibility = 'hidden')")
                quiet = image(page)
                paint = largest(before, quiet)
                counts.append(sum(len(painted_clusters(paint, side)) for side in regions))
                stills.append((paint, quiet))
                lanes.evaluate_all("nodes => nodes.forEach(e => e.style.visibility = '')")
                layer.evaluate("e => e.removeAttribute('data-paused')")
                if index == 0:
                    page.wait_for_timeout(1200)
            assert min(counts) > 0, (width, counts)
            assert any(largest(*[shot[1] for shot in stills]).crop(box).getextrema()[1] > 3 for box in regions)
            assert any(ImageChops.difference(*[shot[0] for shot in stills]).crop(box).getbbox() for box in regions)
            rails = [(0, 110, 5, viewport(width)["height"] - 40),
                     (width - 5, 110, width, viewport(width)["height"] - 40)]
            assert all(stills[0][1].crop(rail).convert("L").getextrema()[1] < 110 for rail in rails)
            page.evaluate("""() => {
                Object.defineProperty(document, 'hidden', {value:true,configurable:true});
                document.dispatchEvent(new Event('visibilitychange'));
            }""")
            assert layer.evaluate("e => e.getAnimations({subtree:true}).every(a => a.playState === 'paused')")
            page.evaluate("""() => {
                delete document.hidden;
                document.dispatchEvent(new Event('visibilitychange'));
            }""")
            expect(layer).not_to_have_attribute("data-paused", "")
            PRODUCT["no_overflow"](page, width)
            print(f"PASS {width}px separate painted mist and moving snow, {counts} clusters, hidden-tab pause", flush=True)


def motion(browser, args):
    with browser.new_context(viewport=viewport(1366), reduced_motion="no-preference") as context:
        PRODUCT["install"](context, args.artwork)
        for route, label in (("/", "home"), ("/card/", "archive")):
            page = context.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat(DECEMBER))
            page.goto(args.base_url + route)
            geometry = bounds(page, True)
            assert all(g["before"] == "ms-winter-fall" for g in geometry["lanes"])
            assert geometry["motion"]
            settle(page)
            first = image(page, args.screenshots / f"{label}-1366-motion-first.png")
            recording = [first.copy()]
            for _ in range(7):
                page.wait_for_timeout(520)
                recording.append(image(page))
            end = recording[-1]
            end.save(args.screenshots / f"{label}-1366-motion-later.png")
            clip = geometry["lanes"][0]
            box = (8, 90, round(clip["right"]) - 4, end.height - 22)
            assert len(painted_clusters(largest(first, end), box, minimum=65)) >= 4
            small = [frame.resize((960, 540)).quantize(colors=96) for frame in recording]
            small[0].save(args.screenshots / f"{label}-1366-snowfall.gif", save_all=True,
                          append_images=small[1:], duration=580, loop=0)
            page.close()
    print("PASS laptop snow paint moves in visible sequential frames across multiple flake positions")


def consent(browser, args):
    with browser.new_context(viewport=viewport(1366)) as context:
        PRODUCT["install"](context, args.artwork)
        page = context.new_page()
        requests = no_providers(page)
        page.clock.set_fixed_time(datetime.fromisoformat(DECEMBER))
        page.goto(args.base_url + "/card/")
        for label, analytics, ads, displayed, preferences in [
            ("first visit", False, False, True, False), ("necessary only", False, False, False, False),
            ("reject all", False, False, False, False), ("accept all", True, True, False, False),
            ("custom", True, False, False, False), ("preferences open", True, False, True, True),
            ("preferences reclosed", True, False, False, True), ("returning", True, False, False, False),
        ]:
            page.evaluate("""([label, analytics, ads, displayed, preferences]) => {
                document.querySelector('#seasonal-cmp-fixture')?.remove();
                const widget = document.createElement('div');
                widget.id = 'seasonal-cmp-fixture';
                widget.className = preferences ? 'cky-modal cky-modal-open' : 'cky-consent-container';
                widget.style.cssText = 'position:fixed;bottom:0;left:0;padding:20px;background:#251c23;z-index:999999';
                widget.style.display = displayed ? 'block' : 'none';
                const button = document.createElement('button');
                button.textContent = 'Consent fixture control';
                button.addEventListener('click', () => { widget.dataset.clicked = 'true'; });
                widget.append(button);
                document.body.append(widget);
                const chosen = {isUserActionCompleted:label !== 'first visit',
                    categories:{necessary:true,analytics,advertisement:ads}};
                localStorage.setItem('test-cmp-choice', JSON.stringify(chosen));
                window.getCkyConsent = () => chosen;
                document.dispatchEvent(new CustomEvent('cookieyes_consent_update', {detail:{
                    accepted:['necessary', ...(analytics ? ['analytics'] : []), ...(ads ? ['advertisement'] : [])],
                    rejected:[...(!analytics ? ['analytics'] : []), ...(!ads ? ['advertisement'] : [])]
                }}));
            }""", [label, analytics, ads, displayed, preferences])
            snow = page.locator(LANE).first
            expect(snow).to_be_visible()
            assert snow.evaluate("e=>getComputedStyle(e,'::before').animationName === 'ms-winter-fall'")
            if displayed:
                button = page.get_by_role("button", name="Consent fixture control")
                button.click()
                expect(page.locator("#seasonal-cmp-fixture")).to_have_attribute("data-clicked", "true")
        before = len(requests)
        page.reload()
        expect(page.locator(LANE).first).to_be_visible()
        assert page.evaluate("!!localStorage.getItem('test-cmp-choice')")
        page.evaluate("localStorage.clear()")
        page.reload()
        expect(page.locator(LANE).first).to_be_visible()
        assert not requests and before == 0, requests
    print("PASS consent-shaped banner and modal fixtures, retained hidden nodes, saved and cleared site data, and zero disabled provider requests")


def lifecycle(browser, args):
    for zone in ("America/Los_Angeles", "Pacific/Auckland"):
        with browser.new_context(viewport=viewport(1366), timezone_id=zone) as context:
            PRODUCT["install"](context, args.artwork)
            page = context.new_page()
            page.clock.install(time=datetime.fromisoformat("2026-12-31T23:59:55+00:00"))
            page.goto(args.base_url + "/card/")
            expect(page.locator("[data-winter-spotlight]")).to_be_visible()
            page.clock.fast_forward(5000)
            expect(page.locator("[data-winter-spotlight]")).to_be_hidden()
            expect(page.locator(LANE)).to_have_count(0)
            page.goto(args.base_url + "/")
            page.go_back()
            expect(page.locator(LANE)).to_have_count(0)
            page.clock.set_fixed_time(datetime.fromisoformat(DECEMBER))
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            expect(page.locator("[data-winter-spotlight]")).to_be_visible()
            page.clock.set_fixed_time(datetime.fromisoformat(JANUARY))
            page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))")
            expect(page.locator("[data-winter-spotlight]")).to_be_hidden()
            expect(page.locator(LANE)).to_have_count(0)
            print(f"PASS {zone} synchronous London expiry, browser back and persisted pageshow/visibility handlers")


def performance(browser, args):
    for width in (390, 1366):
        entries = {}
        with browser.new_context(viewport=viewport(width), is_mobile=width == 390, has_touch=width == 390) as context:
            PRODUCT["install"](context, args.artwork)
            page = context.new_page()
            session = context.new_cdp_session(page)
            session.send("Performance.enable")
            for tag, time in (("standard", NOVEMBER), ("winter", DECEMBER)):
                calls = []
                def record_request(request):
                    calls.append(request.url)
                page.on("request", record_request)
                page.clock.set_fixed_time(datetime.fromisoformat(time))
                page.goto(args.base_url + "/", wait_until="load")
                settle(page)
                page.wait_for_timeout(450)
                before = {metric["name"]:metric["value"] for metric in session.send("Performance.getMetrics")["metrics"]}
                frame = page.evaluate("""() => new Promise(resolve => {
                    const times = [];
                    const long = [];
                    const obs = new PerformanceObserver(list => long.push(...list.getEntries().map(e => e.duration)));
                    obs.observe({entryTypes:['longtask']});
                    const start = performance.now();
                    let last = start;
                    function sample(now) {
                        times.push(now - last);
                        last = now;
                        if (now - start < 2300) requestAnimationFrame(sample);
                        else { obs.disconnect(); resolve({times,long}); }
                    }
                    requestAnimationFrame(sample);
                })""")
                after = {metric["name"]:metric["value"] for metric in session.send("Performance.getMetrics")["metrics"]}
                entries[tag] = {
                    "p95_frame_ms": round(quantiles(frame["times"], n=20)[-1], 2),
                    "long_tasks": len(frame["long"]),
                    "layouts": int(after["LayoutCount"] - before["LayoutCount"]),
                    "script_ms": round(1000 * (after["ScriptDuration"] - before["ScriptDuration"]), 2),
                    "task_ms": round(1000 * (after["TaskDuration"] - before["TaskDuration"]), 2),
                    "heap_delta": int(after["JSHeapUsedSize"] - before["JSHeapUsedSize"]),
                    "requests": len(calls)
                }
                page.remove_listener("request", record_request)
            assert entries["winter"]["layouts"] <= entries["standard"]["layouts"] + 1, entries
            assert entries["winter"]["requests"] == entries["standard"]["requests"], entries
        print(f"PERF {width}px {json.dumps(entries,sort_keys=True)}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--artwork", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path, required=True)
    parser.add_argument("--width", type=int, action="append")
    parser.add_argument("--behaviour-only", action="store_true")
    args = parser.parse_args()
    args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        if not args.behaviour_only:
            for width in args.width or WIDTHS:
                frames(browser, args, width)
        if not args.width or args.behaviour_only:
            mobile_paint(browser, args)
            motion(browser, args)
            consent(browser, args)
            lifecycle(browser, args)
            performance(browser, args)


if __name__ == "__main__":
    main()
