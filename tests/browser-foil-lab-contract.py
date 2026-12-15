"""Exercise the staged Foil Laboratory with deterministic exact artwork and no catalogue traffic."""
import argparse
from pathlib import Path
import re
import runpy
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROUTE = '/foil-lab/'
CANONICAL = 'https://manascout.co.uk/foil-lab/'
WIDTHS = ((320, 760), (360, 800), (390, 844), (430, 900), (768, 1024), (1024, 768),
          (1280, 800), (1366, 768), (1440, 900), (1920, 1080))
HOST = '#foil-specimens .ms-physical'
READ_POSE = '''hosts => hosts.map(host => ['--rx', '--ry', '--px', '--py'].map(
  name => host.style.getPropertyValue(name)))'''


def install(context, origin, artwork, failed=None, broken_preset=False):
    external = []

    def answer(route):
        address = urlsplit(route.request.url)
        if route.request.url.startswith(origin + '/'):
            if broken_preset and address.path == ROUTE and address.query:
                upstream = route.fetch()
                body = upstream.text().replace('"profile":"galaxyfoil"', '"profile":"foil"', 1)
                route.fulfill(response=upstream, body=body)
            else:
                route.continue_()
            return
        external.append(route.request.url)
        if address.hostname == 'cards.scryfall.io':
            file = artwork / Path(address.path).name
            if file.is_file() and (failed is None or file.stem not in failed or 'retry' in parse_qs(address.query)):
                route.fulfill(path=file, content_type='image/jpeg')
                return
        route.abort()

    context.route('**/*', answer)
    return external


def poses(page):
    return page.locator(HOST).evaluate_all(READ_POSE)


def selection(page, id):
    expected = page.evaluate('''id => {
      const data = JSON.parse(document.querySelector('#foil-lab-data').textContent);
      const preset = data.presets.find(item => item.id === id);
      return [preset, preset.examples.map(key => data.examples[key])];
    }''', id)
    expect(page.locator('#foil-preset')).to_have_value(id)
    expect(page.locator(HOST)).to_have_count(2)
    preset, examples = expected
    expect(page.locator('#foil-pair-kind')).to_have_text('Same illustration' if preset['kind'] == 'matched' else 'Educational comparison')
    for i, sample in enumerate(examples):
        card = page.locator(f'[data-slot="{i}"]')
        stage = card.locator('.ms-physical')
        expect(stage).to_have_attribute('data-ms-physical', sample['card']['id'])
        expect(stage).to_have_attribute('data-surface', sample['profile'])
        expect(stage.locator('.ms-physical-reflection')).to_have_count(1)
        expect(card.locator('[data-field="name"]')).to_have_text(sample['card']['name'])
        expect(card.locator('[data-field="label"]')).to_have_text(sample['label'])
        expect(card.locator('[data-field="evidence"]')).to_have_text(sample['evidence'])
        expect(card.locator('[data-field="status"]')).to_have_text(sample['status'])
        expect(card.locator('[data-field="inspect"]')).to_have_attribute('href', sample['url'])
        image = stage.locator('img')
        expect(image).to_have_js_property('complete', True)
        assert image.evaluate('image => image.naturalWidth > 0'), sample['card']['name']
        box = stage.locator('.ms-physical-face').evaluate('''face => [face.clientWidth, face.clientHeight, getComputedStyle(face).clipPath]''')
        assert abs(box[0] / box[1] - 488 / 680) < .02 and box[2].startswith('inset('), box
        if sample['profile'] in ('nonfoil', 'unavailable'):
            expect(stage.locator('.ms-physical-reflection')).to_have_css('display', 'none')
        if sample['profile'] == 'unavailable':
            expect(card.locator('[data-field="preview"]')).to_be_visible()
        else:
            expect(card.locator('[data-field="preview"]')).to_be_hidden()
    return examples


def screenshot(page, directory, file):
    if directory:
        page.screenshot(path=directory / f'{file}.png')


def responsive(browser, base, art, frames):
    for width, height in WIDTHS:
        with browser.new_context(viewport={'width': width, 'height': height},
                                 is_mobile=width < 500, has_touch=width < 500) as ctx:
            traffic = install(ctx, base, art)
            page = ctx.new_page()
            page.goto(base + ROUTE)
            selection(page, 'surge')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            for name in ('Viewing angle, horizontal', 'Move the light horizontally'):
                expect(page.get_by_role('slider', name=name)).to_be_visible()
            expect(page.get_by_role('slider', name='Vertical light direction')).to_be_hidden()
            page.get_by_text('Fine adjustments', exact=True).click()
            for name in ('Vertical card tilt', 'Vertical light direction'):
                expect(page.get_by_role('slider', name=name)).to_be_visible()
            page.get_by_text('Fine adjustments', exact=True).click()
            page.evaluate('scrollTo({top:0,behavior:"instant"})')
            if width < 500:
                selector = page.get_by_role('combobox', name='Comparison').bounding_box()
                cards = page.locator('#foil-specimens').bounding_box()
                assert selector['y'] + selector['height'] < min(height, cards['y']), (selector, cards)
                boxes = page.locator(HOST).evaluate_all('els => els.map(e => [e.offsetWidth, e.getBoundingClientRect().top])')
                assert abs(boxes[0][0] - boxes[1][0]) < 2 and abs(boxes[0][1] - boxes[1][1]) < 3, boxes
                expect(page.get_by_role('link', name='Lighting controls')).to_be_visible()
            assert not any('api.scryfall.com' in uri for uri in traffic)
            screenshot(page, frames, f'entry-{width}')
            if width == 390:
                page.get_by_role('slider', name='Move the light', exact=True).press('End')
                expect(page.get_by_role('slider', name='Move the light horizontally')).to_have_value('100')
                pose = poses(page)
                assert pose[0] == pose[1]
                page.get_by_role('button', name='Larger cards').click()
                expect(page.get_by_role('button', name='Larger cards')).to_have_attribute('aria-pressed', 'true')
                assert page.locator(HOST).first.evaluate('e => e.offsetWidth') > 250
                screenshot(page, frames, 'mobile-larger-cards')
            print(f'PASS {width}×{height} initial comparison, labelled controls and no overflow', flush=True)


def comparisons(browser, base, art, frames):
    with browser.new_context(viewport={'width': 1366, 'height': 768}, permissions=['clipboard-read', 'clipboard-write']) as ctx:
        traffic = install(ctx, base, art)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(base + ROUTE)
        ids = page.locator('#foil-preset option').evaluate_all('options => options.map(option => option.value)')
        page.get_by_role('button', name='Pause motion').click()
        position = poses(page)
        assert position[0] == position[1] and all(position[0])
        page.wait_for_timeout(215)
        assert position == poses(page)
        page.get_by_role('button', name='Reset lighting').click()
        pose = poses(page)
        assert pose[0] == pose[1]
        before = poses(page)[0]
        readout = page.locator('#foil-view-x-value')
        width = readout.bounding_box()['width']
        slider = page.get_by_role('slider', name='Viewing angle, horizontal')
        slider.focus()
        slider.press('End')
        angle = poses(page)
        assert angle[0] == angle[1] and angle[0][1] != before[1]
        expect(readout).to_have_text('100')
        assert readout.bounding_box()['width'] == width
        page.get_by_text('Fine adjustments', exact=True).click()
        page.get_by_role('slider', name='Vertical card tilt').press('Home')
        page.get_by_role('slider', name='Move the light horizontally').press('End')
        page.get_by_role('slider', name='Vertical light direction').press('Home')
        after = poses(page)
        assert after[0] == after[1] and all(a != b for a,b in zip(after[0], before))
        assert after[0][:2] == ['11deg', '14deg']
        for id in ids:
            old_hosts = page.locator(HOST).element_handles()
            page.locator('#foil-preset').select_option(id)
            examples = selection(page, id)
            if id != 'surge':
                assert all(not host.evaluate('e => e.isConnected') for host in old_hosts), id
            if frames:
                page.evaluate("scrollTo({top:0,behavior:'instant'})")
                page.locator('#foil-specimens').scroll_into_view_if_needed()
                screenshot(page, frames, f'preset-{id}')
            print(f'PASS preset {id}, exact printing, physical finish, evidence and clipped material', flush=True)
        for id in ('halo-confetti', 'etched', 'mana', 'galaxy', 'surge', 'fracture'):
            page.locator('#foil-preset').select_option(id)
        selection(page, 'fracture')
        page.go_back()
        selection(page, 'surge')
        page.go_forward()
        selection(page, 'fracture')
        page.get_by_role('button', name='Copy comparison link').click()
        expect(page.locator('#foil-status')).to_contain_text('Comparison link copied')
        copied = page.evaluate('navigator.clipboard.readText()')
        assert copied == base + ROUTE + '?preset=fracture', copied
        page.goto(copied)
        selection(page, 'fracture')
        expect(page.locator('link[rel="canonical"]')).to_have_attribute('href', CANONICAL)
        expect(page.locator('meta[name="robots"]')).to_have_attribute('content', 'noindex,follow')
        page.evaluate("() => { navigator.clipboard.writeText = () => Promise.reject(new Error('Clipboard denied')); }")
        page.get_by_role('button', name='Copy comparison link').click()
        expect(page.locator('#foil-share-url')).to_have_value(copied)
        expect(page.locator('#foil-share-url')).to_be_focused()
        page.goto(base + ROUTE + '?preset=__proto__&other=1')
        selection(page, 'surge')
        expect(page.locator('#foil-status')).to_contain_text('unsupported')
        page.get_by_role('button', name='Default comparison').click()
        expect(page.locator('meta[name="robots"]')).to_have_attribute('content', 'index,follow,max-image-preview:large')
        assert page.url == base + ROUTE
        field = page.get_by_role('searchbox', name='Find a treatment')
        field.fill('galaxy foil')
        expect(page.locator('.foil-treatment:visible')).to_have_count(1)
        page.get_by_role('button', name='Compare Galaxy Foil').click()
        selection(page, 'galaxy')
        expect(page.locator('#foil-comparison-heading')).to_be_focused()
        screenshot(page, frames, 'filtered-to-comparison')
        field.fill('')
        actions = page.locator('.foil-treatment [data-preset]')
        choices = actions.evaluate_all('nodes => nodes.map(n => [n.closest("article").id, n.dataset.preset])')
        assert len(choices) == 17
        for treatment, expected_id in choices:
            page.locator(f'#{treatment} [data-preset]').click()
            selection(page, expected_id)
        page.get_by_role('button', name='Compare Confetti Foil').click()
        samples = selection(page, 'confetti')
        assert [s['card']['collector_number'] for s in samples] == ['71', '91']
        assert samples[0]['illustration'] == samples[1]['illustration']
        pose = poses(page)
        assert pose[0] == pose[1]
        details = page.locator('#confetti details')
        positions = lambda: page.locator('.foil-treatment').evaluate_all('cards => cards.map(card => card.getBoundingClientRect().x)')
        before_expand = positions()
        expect(details).not_to_have_attribute('open', '')
        details.locator('summary').press('Enter')
        expect(details).to_have_attribute('open', '')
        assert positions() == before_expand
        expect(details.get_by_role('link', name='Catalogue record')).to_be_visible()
        details.locator('summary').press('Space')
        expect(details).not_to_have_attribute('open', '')
        print('PASS all 17 directory comparison actions and keyboard disclosure', flush=True)
        assert not errors, errors
        assert all(not re.search(r'api\.scryfall|plausible|infolinks|googlesyndication|cardmarket', url) for url in traffic)
        print('PASS synchronized keyboard controls, motion pause, exact rapid transitions, history, clipboard, canonical state, directory search and providers off', flush=True)


def lifecycle(browser, base, art, frames):
    with browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True) as ctx:
        install(ctx, base, art)
        page = ctx.new_page()
        page.goto(base + ROUTE)
        selection(page, 'surge')
        expect(page.locator('#foil-gallery')).to_have_attribute('data-auto-playing', '')
        first = poses(page)
        for i in range(5):
            page.wait_for_timeout(310)
            screenshot(page, frames, f'sequence-{i}')
        sweep = poses(page)
        assert first != sweep and sweep[0] == sweep[1]
        page.locator('#treatment-directory').evaluate('e => e.scrollIntoView({behavior:"instant"})')
        expect(page.locator('#foil-gallery')).not_to_have_attribute('data-auto-playing', '')
        offscreen = poses(page)
        page.wait_for_timeout(170)
        assert offscreen == poses(page)
        page.evaluate('scrollTo({top:0,behavior:"instant"})')
        expect(page.locator('#foil-gallery')).to_have_attribute('data-auto-playing', '')
        page.evaluate('''() => { Object.defineProperty(document, 'hidden', {configurable:true,value:true});
            document.dispatchEvent(new Event('visibilitychange')); }''')
        expect(page.locator('#foil-gallery')).not_to_have_attribute('data-auto-playing', '')
        page.evaluate('''() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }''')
        expect(page.locator('#foil-gallery')).to_have_attribute('data-auto-playing', '')
        page.emulate_media(reduced_motion='reduce')
        expect(page.get_by_role('button', name='Resume motion')).to_be_disabled()
        expect(page.locator('#foil-gallery')).not_to_have_attribute('data-auto-playing', '')
        before = poses(page)
        page.get_by_role('slider', name='Move the light horizontally').press('End')
        assert before != poses(page) and poses(page)[0] == poses(page)[1]
        page.evaluate('scrollTo({top:0,behavior:"instant"})')
        screenshot(page, frames, 'reduced-390')
        page.emulate_media(reduced_motion='no-preference')
        page.get_by_role('button', name='Resume motion').click()
        page.evaluate('scrollTo({top:0,behavior:"instant"})')
        expect(page.locator('#foil-gallery')).to_have_attribute('data-auto-playing', '')
        page.evaluate('''() => addEventListener('pagehide', () => {
          sessionStorage.setItem('lab-cleanup', String(!document.querySelector('#foil-gallery').hasAttribute('data-auto-playing')));
        })''')
        page.goto(base + '/card/')
        assert page.evaluate("sessionStorage.getItem('lab-cleanup')") == 'true'
        page.go_back()
        selection(page, 'surge')
        print('PASS synchronized idle sequence, offscreen, hidden tab, reduced manual state and cleanup', flush=True)
    with browser.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True) as ctx:
        install(ctx, base, art)
        page = ctx.new_page()
        page.goto(base + ROUTE)
        selection(page, 'surge')
        page.locator('#foil-specimens').evaluate('e => e.scrollIntoView({block:"start", behavior:"instant"})')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        cdp = ctx.new_cdp_session(page)
        stage = page.locator(HOST).first.bounding_box()
        x, y = stage['x'] + stage['width'] * .35, min(362, stage['y'] + 180)
        scroll = page.evaluate('scrollY')
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for travel in (25, 45, 70, 120):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y-travel}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_function('start => scrollY > start + 15', arg=scroll)
        screenshot(page, frames, 'landscape-touch')
        print('PASS landscape touch comparison allows a native vertical swipe', flush=True)
        page.locator('#foil-specimens').evaluate('e => e.scrollIntoView({block:"center", behavior:"instant"})')
        bounds = page.locator('#foil-specimens').bounding_box()
        x, y = round(bounds['x'] + bounds['width'] / 2), 195
        def two_points(gap):
            return [{'x': x - gap, 'y': y, 'id': 0}, {'x': x + gap, 'y': y, 'id': 1}]
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': two_points(30)})
        for gap in (45, 60, 85, 104, 137):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': two_points(gap)})
            page.wait_for_timeout(45)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_function('visualViewport.scale > 1.1')
        screenshot(page, frames, 'landscape-pinch')
        print('PASS landscape Chromium touch gesture zooms the page', flush=True)


def outages(browser, base, art, frames):
    with browser.new_context(viewport={'width': 1366, 'height': 768}, reduced_motion='reduce') as ctx:
        install(ctx, base, art)
        page = ctx.new_page()
        controller = '**/assets/js/foil-lab.js?*'
        page.route(controller, lambda route: route.abort())
        page.goto(base + ROUTE)
        expect(page.locator('#foil-quick-controls')).to_be_hidden()
        placeholder = page.locator('#foil-specimens').bounding_box()['y']
        page.unroute(controller)
        page.reload()
        selection(page, 'surge')
        assert abs(page.locator('#foil-specimens').bounding_box()['y'] - placeholder) <= 1
        print('PASS the cold toolbar reserves its footprint while the controller loads', flush=True)
    with browser.new_context(java_script_enabled=False, viewport={'width': 390, 'height': 844}) as ctx:
        install(ctx, base, art)
        page = ctx.new_page()
        page.goto(base + ROUTE)
        expect(page.get_by_role('heading', name='MTG Foil Laboratory')).to_be_visible()
        expect(page.locator('.foil-treatment')).to_have_count(18)
        expect(page.locator('.foil-specimen [data-field="inspect"]')).to_have_count(2)
        expect(page.locator('#foil-controls')).to_be_hidden()
        expect(page.locator('#foil-quick-controls')).to_be_hidden()
        expect(page.locator('#confetti details p').first).to_be_hidden()
        page.locator('#confetti summary').press('Enter')
        expect(page.locator('#confetti details p').first).to_be_visible()
        screenshot(page, frames, 'static-education')
    with browser.new_context(viewport={'width': 1366, 'height': 768}) as ctx:
        unavailable = {'06be8262-4636-4a2c-a0c8-de741cf45aed'}
        traffic = install(ctx, base, art, unavailable, broken_preset=True)
        page = ctx.new_page()
        page.goto(base + ROUTE)
        second = page.locator('[data-slot="1"]')
        expect(second.locator('.foil-art-unavailable')).to_be_visible()
        expect(second.locator('[data-field="inspect"]')).to_have_attribute('href', re.compile('printing=06be8262'))
        expect(second.locator('[data-field="label"]')).to_have_text('Surge Foil')
        screenshot(page, frames, 'artwork-unavailable')
        second.get_by_role('button', name='Retry artwork').click()
        selection(page, 'surge')
        assert any('06be8262' in uri and 'retry=' in uri for uri in traffic)
        unavailable.clear()
        page.goto(base + ROUTE + '?preset=galaxy')
        selection(page, 'surge')
        expect(page.locator('#foil-status')).to_contain_text('unavailable')
        assert page.url == base + ROUTE
        assert not any('api.scryfall.com' in uri for uri in traffic)
    print('PASS static education, blocked catalogue, recoverable artwork and rejected incompatible snapshot', flush=True)


def controls_and_links(browser, base, art):
    with browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True) as ctx:
        install(ctx, base, art)
        ctx.add_init_script('delete window.IntersectionObserver')
        page = ctx.new_page()
        page.goto(base + ROUTE + '#confetti')
        selection(page, 'confetti')
        expect(page.locator('meta[name="robots"]')).to_have_attribute('content', 'noindex,follow')
        assert page.url.endswith('?preset=confetti#confetti')
        page.locator('#foil-specimens').evaluate('e => e.scrollIntoView({behavior: "instant", block: "center"})')
        expect(page.locator('#foil-gallery')).to_have_attribute('data-auto-playing', '')
        page.wait_for_function("Number(document.querySelector('#foil-quick-light').value) !== 0")
        sample = """() => {
            const axis = name => Number(document.querySelector('#foil-'+name).value)/100;
            const expected = ManaScoutPrinting.lightResponse([axis('view-x'), axis('view-y')], [axis('light-x'), axis('light-y')]);
            const actual = [...document.querySelectorAll('#foil-specimens .ms-physical')].map(host =>
                ['--px','--py'].map(key => parseFloat(host.style.getPropertyValue(key))));
            return actual.every(([x,y]) => Math.abs(expected.x-x) < .01 && Math.abs(expected.y-y) < .01)
              && axis('quick-light') === axis('light-x');
        }"""
        assert page.evaluate(sample)
        page.evaluate("document.querySelector('#foil-play').click()")
        freeze = poses(page)
        page.wait_for_timeout(150)
        assert poses(page) == freeze and page.evaluate(sample)
        page.evaluate("document.querySelector('#foil-play').click()")
        page.wait_for_function("document.querySelector('#foil-gallery').hasAttribute('data-auto-playing')")
        assert page.evaluate(sample)
        page.evaluate('scrollTo({top:document.body.scrollHeight,behavior:"instant"})')
        expect(page.locator('#foil-gallery')).not_to_have_attribute('data-auto-playing', '')
        page.locator('.foil-treatment-index summary').click()
        page.get_by_role('navigation', name='Foil treatment sections').get_by_role('link', name='Galaxy Foil').click()
        expect(page.locator('#foil-preset')).to_have_value('confetti')
        assert page.url.endswith('?preset=confetti#galaxy')
        page.reload()
        expect(page.locator('#foil-preset')).to_have_value('confetti')
        print('PASS mobile controls track actual paint, hold on pause and resume with bounded no-observer visibility', flush=True)

    product = runpy.run_path(str(Path(__file__).with_name('browser-phase10.py')))
    with browser.new_context(viewport={'width': 1024, 'height': 768}) as ctx:
        install(ctx, base, art)
        page = ctx.new_page()
        page.goto(base + ROUTE)
        cases = page.evaluate("""() => {
            const data = JSON.parse(document.querySelector('#foil-lab-data').textContent);
            const choices = [...document.querySelectorAll('.foil-treatment [data-preset]')];
            return choices.map(button => {
              const parent = button.closest('article');
              const preset = data.presets.find(entry => entry.id === button.dataset.preset);
              return [parent.id, preset.id, preset.examples.map(key => data.examples[key])
                .find(sample => sample.label === parent.querySelector('h3').textContent)];
            });
        }""")
        cards = []
        for _, _, sample in cases:
            cards.append({**sample['card'], 'games': ['paper'], 'oracle_id': sample['oracle'],
                          'released_at': sample['date'], 'type_line': 'Artifact',
                          'object': 'card', 'image_uris': {'normal': sample['scan']}})
        product['install'](ctx, art, cards)
        for treatment, preset, sample in cases:
            page.goto(base + ROUTE + '#' + treatment)
            expect(page.locator('#foil-preset')).to_have_value(preset)
            if sample['finish'] == 'nonfoil':
                continue
            for path in {sample['url'], product['exact_url'](sample['card'], sample['finish'])}:
                page.goto(base + path)
                selected = page.locator('#card-details .ms-finish-lab-link')
                expected = ROUTE if preset == 'surge' else ROUTE + '?preset=' + preset
                expect(selected).to_have_attribute('href', expected)
            if treatment in ('confetti', 'cosmic'):
                selected.click()
                selection(page, preset)
        print('PASS every legacy treatment anchor and all foil handoffs from exact Search and existing guides', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', required=True)
    parser.add_argument('--artwork', type=Path, required=True)
    parser.add_argument('--frames', type=Path)
    parser.add_argument('--presets-only', action='store_true')
    args = parser.parse_args()
    if args.frames:
        args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        if not args.presets_only:
            responsive(browser, args.base_url, args.artwork, args.frames)
        comparisons(browser, args.base_url, args.artwork, args.frames)
        if not args.presets_only:
            lifecycle(browser, args.base_url, args.artwork, args.frames)
            outages(browser, args.base_url, args.artwork, args.frames)
            controls_and_links(browser, args.base_url, args.artwork)
        browser.close()


if __name__ == '__main__':
    main()
