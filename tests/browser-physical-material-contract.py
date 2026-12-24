"""Render the actual shared material engine with exact, local art fixtures."""
import argparse
from io import BytesIO
import json
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
LEDGER = {e['key']: e for e in json.loads((ROOT / 'docs/research/collector-evidence-v1.json').read_text())['examples']}
PROFILES = {
    'wildfire': 'nonfoil', 'rhystic-regular': 'foil', 'thassa': 'foil', 'lotus-etched': 'etched',
    'sol-surge': 'surgefoil', 'unfinity-galaxy': 'galaxyfoil', 'atraxa-halo': 'halofoil',
    'rhystic-confetti': 'confettifoil', 'liliana-textured': 'textured',
    'norn-step-phyrexian': 'stepandcompleat', 'smaug-gleaming': 'gleaminggold',
    'enduring-fracture': 'fracturefoil', 'abyssal-mana': 'manafoil', 'facet-colossus': 'facetfoil',
    'ulamog-double-rainbow': 'doublerainbow', 'mana-crypt-neon': 'neonink',
    'ral-raised': 'raisedfoil', 'soul-stone-cosmic': 'cosmicfoil', 'spider-week-nine': 'foil',
}
for sample in json.loads((ROOT / 'docs/research/materials-2026.json').read_text())['examples']:
    if sample['catalogueTreatment']:
        LEDGER[sample['key']] = sample
        PROFILES[sample['key']] = sample['catalogueTreatment']
PAIRS = {'sol-surge': 'sol-traditional', 'unfinity-galaxy': 'unfinity-traditional', 'rhystic-confetti': 'rhystic-regular',
         'enduring-fracture': 'enduring-traditional', 'smaug-gleaming': 'smaug-regular'}
HARNESS = '''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/assets/css/printing-presentation.css">
<style>
body{background:#121215;color:#f6f3ed;margin:0;font:16px system-ui,sans-serif}
header,main,footer{width:min(calc(100% - 34px),1040px);margin:24px auto}
h1{font-size:clamp(19px,4vmin,29px)}
main{min-height:55vh;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:16px}
article{min-width:0} article .ms-physical{max-width:min(310px,60vh)}
article [data-compact]{max-width:100px} footer{margin-top:800px}
</style><body><header><h1>ManaScout material review</h1><p id="label"></p></header><main></main>
<footer><button>Keyboard and offscreen control</button></footer><script src="/assets/js/printing-presentation.js"></script></body></html>'''


def fixture(key):
    case = LEDGER[key]
    record = case['printing']
    src = record['illustration']['scan'] or record['faces'][0]['illustration']['scan']
    card = {'id': record['id'], 'name': record['name'], 'set': record['set'], 'lang': record['language'],
            'collector_number': record['collectorNumber'], 'finishes': record['finishes'],
            'promo_types': record['promo']['types'], 'frame_effects': record['frame']['effects']}
    return {'card': card, 'src': src, 'finish': case['finish'], 'alt': record['name']}


def install(context, base, artwork):
    def route_request(route):
        url = urlsplit(route.request.url)
        if url.path == '/__material-review' and route.request.url.startswith(base):
            route.fulfill(content_type='text/html', body=HARNESS)
        elif url.hostname == 'cards.scryfall.io':
            local = artwork / Path(url.path).name
            if local.is_file():
                route.fulfill(path=local, content_type='image/jpeg')
            else:
                route.abort()
        elif route.request.url.startswith(base + '/'):
            route.continue_()
        else:
            route.abort()
    context.route('**/*', route_request)


def render(page, inputs):
    page.evaluate('''inputs => {
      const { markup, finishLabel } = ManaScoutPrinting;
      const nodes = inputs.map(input => {
        const article = document.createElement('article');
        const label = document.createElement('p');
        label.textContent = `${input.card.name} · ${input.card.set.toUpperCase()} #${input.card.collector_number} · ${finishLabel(input.finish, input.card)}`;
        article.innerHTML = markup(input);
        article.append(label);
        return article;
      });
      document.querySelector('main').replaceChildren(...nodes);
    }''', inputs)
    page.locator('article img').evaluate_all('images => Promise.all(images.map(img => img.decode().catch(() => {})))')


def manual(page, view, light):
    page.locator('.ms-physical').evaluate_all('''(hosts, [view, light]) => {
      for (const host of hosts) ManaScoutPrinting.setLighting(host, { view, light, paused: true });
    }''', [view, light])
    page.wait_for_timeout(210)


def pixels_difference(before, after, threshold=8, trim=.12):
    first = Image.open(BytesIO(before)).convert('RGB')
    second = Image.open(BytesIO(after)).convert('RGB')
    w, h = first.size
    diff = ImageChops.difference(first, second).crop((int(w * trim), int(h * trim), int(w * (1 - trim)), int(h * (1 - trim))))
    red, green, blue = diff.split()
    levels = ImageChops.lighter(red, ImageChops.lighter(green, blue)).histogram()
    return sum(levels[threshold:]) / (diff.width * diff.height)


def inspect_profile(page, name, expected, frames, width):
    values = [fixture(name)]
    if name in PAIRS:
        values.insert(0, fixture(PAIRS[name]))
    render(page, values)
    preview = page.locator('.ms-physical').last
    reflection = preview.locator('.ms-physical-reflection')
    expect(preview).to_have_attribute('data-surface', expected)
    expect(preview.locator('img')).to_have_js_property('complete', True)
    assert preview.locator('img').evaluate('img => img.naturalWidth > 0'), name
    face = preview.locator('.ms-physical-face')
    assert face.evaluate("e => getComputedStyle(e).clipPath.startsWith('inset') && Math.abs(e.offsetWidth/e.offsetHeight - 488/680) < .02")
    manual(page, [0, 0], [-.95, -.75])
    if name in PAIRS:
        inputs = page.locator('.ms-physical').evaluate_all('''hosts => hosts.map(host =>
          ['--px', '--py', '--rx', '--ry'].map(key => host.style.getPropertyValue(key)))''')
        assert inputs[0] == inputs[1] and all(inputs[0]), (name, inputs)
    full = f'{name}-{width}'
    if frames:
        page.screenshot(path=frames / f'{full}-left.png')
    reports = []
    for surface in page.locator('.ms-physical-reflection').all():
        reports.append(surface.evaluate('''e => getComputedStyle(e, '::after').backgroundPosition'''))
    # Suppress only geometry here. The image is identical, so raster changes isolate painted light.
    flat = page.add_style_tag(content='.ms-physical-shell, .ms-physical-drift { transform: none !important; }')
    left = face.screenshot()
    manual(page, [0, 0], [.95, .75])
    moving_light = pixels_difference(left, face.screenshot())
    if expected in ('nonfoil', 'unavailable', 'cosmicfoil'):
        assert moving_light == 0, (name, width, moving_light)
        expect(reflection).to_have_css('display', 'none')
    else:
        assert moving_light > .003, (name, width, moving_light)
        expect(preview).to_have_attribute('data-optics', 'illustrative')
    for index, surface in enumerate(page.locator('.ms-physical-reflection').all()):
        assert surface.evaluate('''e => getComputedStyle(e, '::after').backgroundPosition''') == reports[index]
    flat.evaluate('e => e.remove()')
    if frames:
        manual(page, [-.6, .75], [.95, .75])
        page.screenshot(path=frames / f'{full}-right.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print(f'PASS {name} {width}px · {expected} · {moving_light:.1%} sampled pixels respond to simulated light', flush=True)


def optical_controls(page, frames, width):
    """Use one scan for both positions to isolate the renderer from print and scan differences."""
    pairs = [
        ('rhystic-regular', 'rhystic-confetti'), ('rhystic-regular', 'soul-stone-cosmic'),
        ('rhystic-regular', 'sol-surge'), ('rhystic-regular', 'unfinity-galaxy'),
        ('rhystic-regular', 'lotus-etched'), ('rhystic-regular', 'ulamog-double-rainbow'),
        ('rhystic-confetti', 'unfinity-galaxy'), ('atraxa-halo', 'rhystic-confetti'),
        ('enduring-fracture', 'facet-colossus'), ('rhystic-regular', 'smaug-gleaming'),
        ('rhystic-regular', 'norn-step-phyrexian'), ('rhystic-regular', 'abyssal-mana'),
    ]
    flat = page.add_style_tag(content='.ms-physical-shell, .ms-physical-drift { transform: none !important; }')
    for left, right in pairs:
        first, second = fixture(left), fixture(right)
        second['src'] = first['src']
        render(page, [first, second])
        faces = page.locator('.ms-physical-face')
        page.locator('main').scroll_into_view_if_needed()
        measurements = []
        for light in ([-.87, -.65], [.9, .61]):
            manual(page, [0, 0], light)
            state = page.locator('.ms-physical').evaluate_all('''hosts => hosts.map(host =>
              ['--rx', '--ry', '--px', '--py'].map(name => host.style.getPropertyValue(name)))''')
            if right == 'soul-stone-cosmic':
                assert not any(state[1])
            else:
                assert state[0] == state[1]
            measurements.append(pixels_difference(faces.nth(0).screenshot(), faces.nth(1).screenshot()))
        assert all(measurements), (left, right, width)
        if frames:
            page.screenshot(path=frames / f'control-{left}-{right}-{width}.png')
        print(f'PASS {width}px same-scan {left} vs {right}: {measurements[0]:.1%}, {measurements[1]:.1%}', flush=True)
    flat.evaluate('e => e.remove()')


def lifecycle(context, page, frames, width):
    first = fixture('rhystic-regular')
    render(page, [first, {**first, 'compact': True}])
    host = page.locator('.ms-physical').first
    face = host.locator('.ms-physical-face')
    reflection = host.locator('.ms-physical-reflection')
    # Pause the CSS scene at deterministic phases without removing the actual reflected paint.
    pose = page.add_style_tag(content='.ms-physical-drift { transform: none !important; }')
    stop = '''(e, time) => { const a = e.getAnimations().find(a => a.animationName === 'ms-foil-idle');
      a.pause(); a.currentTime = time; }'''
    crops = []
    for index, timestamp in enumerate((0, 2700, 5600, 8400, 11500, 16000, 17200, 25800, 34400)):
        reflection.evaluate(stop, timestamp)
        crops.append(face.screenshot())
        if frames:
            page.screenshot(path=frames / f'idle-{width}-{index}.png')
    assert pixels_difference(crops[0], crops[3]) > .04
    assert pixels_difference(crops[0], crops[6]) < .01 and pixels_difference(crops[3], crops[7]) < .06
    pose.evaluate('e => e.remove()')
    reflection.evaluate("e => e.getAnimations().find(a => a.animationName === 'ms-foil-idle').play()")
    expect(page.locator('[data-compact] .ms-physical-reflection')).to_have_css('animation-name', 'none')
    # Existing interaction acts on the same face. The host remains the stationary input plane.
    bounds = host.bounding_box()
    x, y = bounds['x'] + bounds['width'] * .72, bounds['y'] + bounds['height'] * .28
    if width < 600:
        cdp = context.new_cdp_session(page)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    else:
        page.mouse.move(x, y)
    expect(host).to_have_attribute('data-tilting', '')
    if frames:
        page.screenshot(path=frames / f'interaction-{width}.png')
    if width < 600:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchCancel', 'touchPoints': []})
    else:
        page.mouse.move(5, 5)
    expect(host).not_to_have_attribute('data-tilting', '')
    if frames:
        for index in range(3):
            page.screenshot(path=frames / f'return-{width}-{index}.png')
            page.wait_for_timeout(140)
    expect(host).not_to_have_attribute('data-idle-held', '')
    page.evaluate('scrollTo(0, document.body.scrollHeight)')
    expect(host.locator('.ms-physical-drift')).to_have_attribute('data-idle-offscreen', '')
    expect(reflection).to_have_css('animation-play-state', 'paused')
    page.evaluate('scrollTo(0, 0)')
    page.evaluate("""() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange')); }""")
    expect(reflection).to_have_css('animation-play-state', 'paused')
    page.evaluate("""() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }""")
    page.emulate_media(reduced_motion='reduce')
    expect(reflection).to_have_css('animation-name', 'none')
    if frames:
        page.screenshot(path=frames / f'reduced-{width}.png')
    # Change physical finish on an existing node, preserving exact identity and the image.
    host.evaluate("(e, card) => ManaScoutPrinting.enhance(e.querySelector('img'), card, 'nonfoil')", first['card'])
    expect(host).to_have_attribute('data-surface', 'nonfoil')
    expect(reflection).to_have_css('display', 'none')
    host.evaluate("(e, card) => ManaScoutPrinting.enhance(e.querySelector('img'), card, 'foil')", first['card'])
    expect(host).to_have_attribute('data-surface', 'foil')
    expect(host).to_have_attribute('data-ms-physical', first['card']['id'])
    # The test mask is synthetic. Its clip verifies the scoped interface, not physical coverage.
    mask = {'version': 1, 'kind': 'border', 'printingId': first['card']['id'],
            'language': 'en', 'finish': 'foil', 'inset': [7, 5, 7, 5]}
    render(page, [{**first, 'mask': mask}])
    expect(host).to_have_attribute('data-mask', 'border')
    mask_paint = page.add_style_tag(content='.ms-physical-edge { visibility: hidden !important; }')
    manual(page, [0, 0], [-.9, -.8])
    left = face.screenshot()
    manual(page, [0, 0], [.9, .8])
    right = face.screenshot()
    assert pixels_difference(left, right, trim=0) > .01
    assert pixels_difference(left, right, threshold=4, trim=.15) == 0
    mask_paint.evaluate('e => e.remove()')
    for fallback in ('ambiguous', 'unknown', 'missing'):
        case = fixture('sol-surge')
        if fallback == 'missing':
            case['src'] = ''
        else:
            case['card']['promo_types'] = ['galaxyfoil', 'surgefoil'] if fallback == 'ambiguous' else ['unmappedfoil']
        render(page, [case])
        if fallback == 'missing':
            expect(page.locator('.ms-physical-missing')).to_be_visible()
        else:
            expect(page.locator('.ms-material-notice')).to_be_visible()
            expect(page.locator('.ms-physical-reflection')).to_have_css('display', 'none')
        if frames:
            page.screenshot(path=frames / f'{fallback}-{width}.png')
    print(f'PASS {width}px rendered idle cycle, compact, pointer/return, offscreen, hidden, reduced, finish switch and unavailable states', flush=True)


def landscape(browser, base, artwork, frames):
    with browser.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True) as context:
        install(context, base, artwork)
        page = context.new_page()
        page.goto(base + '/__material-review')
        render(page, [fixture('rhystic-regular')])
        host = page.locator('.ms-physical')
        expect(host).to_have_css('touch-action', 'pan-y pinch-zoom')
        assert page.evaluate('innerWidth >= document.documentElement.scrollWidth')
        box = host.bounding_box()
        x, y = box['x'] + box['width'] * .52, box['y'] + 125
        cdp = context.new_cdp_session(page)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for distance in (22, 48, 75, 108):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y - distance}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_function('scrollY > 15')
        expect(host).not_to_have_attribute('data-tilting', '')
        page.keyboard.press('Tab')
        expect(page.get_by_role('button', name='Keyboard and offscreen control')).to_be_focused()
        if frames:
            page.evaluate('scrollTo(0, 0)')
            page.screenshot(path=frames / 'landscape-touch.png')
        print('PASS 844×390 touch landscape, native swipe, pinch gesture policy and keyboard access', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', required=True)
    parser.add_argument('--artwork', type=Path, required=True)
    parser.add_argument('--frames', type=Path)
    parser.add_argument('--width', type=int, action='append')
    args = parser.parse_args()
    if args.frames:
        args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        for width in args.width or (390, 1366):
            mobile = width < 600
            with browser.new_context(viewport={'width': width, 'height': 844 if mobile else 768}, is_mobile=mobile, has_touch=mobile) as context:
                install(context, args.base_url, args.artwork)
                page = context.new_page()
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(args.base_url + '/__material-review')
                for key, profile in PROFILES.items():
                    inspect_profile(page, key, profile, args.frames, width)
                optical_controls(page, args.frames, width)
                lifecycle(context, page, args.frames, width)
                assert not errors, errors
        landscape(browser, args.base_url, args.artwork, args.frames)
        browser.close()


if __name__ == '__main__':
    main()
