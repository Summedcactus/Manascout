"""Local release check. Replay retrieved catalogue records and inject price changes."""
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base, art = sys.argv[1:]
records = json.loads(Path('docs/research/december-references.json').read_text())
cards = [dict(c, object='card', set_name='Innistrad Remastered' if c['set']=='inr' else c['set'],
              legalities={'commander': c['commander']}, type_line='Legendary Creature — Demon',
              image_uris={'normal':f"https://cards.scryfall.io/normal/front/{c['id'][0]}/{c['id'][1]}/{c['id']}.jpg"})
         for c in records if c['name']=='Griselbrand']
poster = next(c for c in cards if c['collector_number']=='485')
batches = []

def route(r):
    u = urlsplit(r.request.url)
    if u.hostname == 'localhost':
        return r.continue_()
    if u.hostname == 'cards.scryfall.io':
        file = Path(art) / Path(u.path).name
        if file.exists():
            return r.fulfill(path=file)
    if u.hostname == 'api.frankfurter.dev':
        currency = u.path.split('/')[-2]
        return r.fulfill(json=dict(base=currency,quote='GBP',date='2026-12-23',rate=.83655 if currency=='EUR' else .78195))
    if u.hostname == 'api.scryfall.com':
        if u.path == '/cards/collection':
            ids = r.request.post_data_json['identifiers']
            assert len(ids) <= 75 and {'id':poster['id']} in ids
            batches.append(ids)
            if len(batches)>1:
                return r.fulfill(status=503,json={})
            return r.fulfill(json={'data':[dict(poster,prices={'eur_foil':'100'})]})
        if u.path == '/cards/search':
            return r.fulfill(json=dict(data=cards,has_more=False,total_cards=len(cards)))
        if poster['id'] in u.path or u.path.endswith('/named'):
            return r.fulfill(json=poster)
    r.abort()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in (390,1363):
        page = browser.new_page(java_script_enabled=False, viewport=dict(width=width,height=936))
        page.route('**/*',route)
        page.goto(base)
        assert page.locator('#card-week-image').evaluate('e=>e.naturalWidth')==488
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('PASS initial JPEG without scripts',width,flush=True)
        page.close()
    page=browser.new_page(reduced_motion='reduce')
    page.route('**/*',route)
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base+'/card/griselbrand/?printing='+poster['id']+'&finish=foil')
    price=page.locator('[data-selected-price]')
    expect(price).to_contain_text('Markets differ')
    print(price.inner_text(),flush=True)
    button=page.get_by_role('button',name='Refresh Prices').first
    button.click()
    expect(price).to_have_text('Est. £83.66')
    expect(page.locator('.ms-price-refresh small').first).to_contain_text('Unrefreshed')
    assert 'finish=foil' in page.url and poster['id'] in page.url
    page.evaluate('''() => { const now=Date.now(); Date.now=()=>now+86401000; window.dispatchEvent(new Event("pageshow")); }''')
    expect(page.locator('.ms-price-refresh small').first).to_contain_text('Refreshed 0')
    expect(price).to_have_text('Est. £83.66 · Cached or stale')
    assert not errors, errors
    print('PASS exact foil, partial refresh, expiry, failed retrieval and stale fallback')

    # Load an actual stored local draft, verify both automatic and manual updates.
    import subprocess
    seed = json.loads(subprocess.check_output(['node','-e',"""
        const {MemoryStorage}=require('./tests/helpers/memory-storage.cjs');
        const {card,raw}=require('./tests/helpers/cards.cjs');
        const m=require('./assets/js/deck-model.js'),p=require('./assets/js/deck-store.js');
        const storage=new MemoryStorage();
        const deck=m.add(m.createDeck({format:'modern'}),card(777,{prices:{eur:'1'}}),{quantity:3,finish:'nonfoil'});
        p.createStore({storage}).save(deck);
        console.log(JSON.stringify({card:raw(777),values:Object.fromEntries(storage.values)}));
    """]))
    calls=[]
    def draft(r):
        if urlsplit(r.request.url).path == '/cards/collection':
            assert r.request.post_data_json['identifiers']==[{'id':seed['card']['id']}]
            calls.append(1)
            return r.fulfill(json={'data':[dict(seed['card'],prices={'eur':'20' if len(calls)==1 else '30'})]})
        route(r)
    page=browser.new_page()
    page.route('**/*',draft)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("Object.assign(localStorage,"+json.dumps(seed['values'])+")")
    page.goto(base+'/deck/')
    total=page.locator('#deck-valuation')
    expect(total).to_contain_text('£50.19')
    page.get_by_role('button',name='Refresh Prices').first.click(timeout=10000)
    expect(total).to_contain_text('£75.29')
    assert not errors,errors
    print('PASS stored draft refreshed and repriced three nonfoil copies')

    page=browser.new_page()
    page.route('**/*',route)
    page.clock.install(time='2026-12-31T23:59:45Z')
    page.goto(base)
    expect(page.locator('.ms-edge-atmosphere[data-winter]')).to_have_count(1)
    page.clock.fast_forward(16000)
    expect(page.locator('.ms-edge-atmosphere[data-winter]')).to_have_count(0)
    expect(page.locator('.ms-winter-snow')).to_have_count(0)
    expect(page.locator('.weekly-theme-griselbrand')).to_have_count(1)
    print('PASS open tab seasonal cutoff and independent poster theme')

    page=browser.new_page(viewport=dict(width=390,height=844))
    page.route('**/*',route)
    page.on('pageerror', lambda e:errors.append(str(e)))
    batches.clear()
    page.goto(base+'/card/griselbrand/#compare=v1:'+poster['id']+'~foil,'+poster['id']+'~nonfoil')
    expect(page.locator('[data-cmp-price]')).to_have_count(2)
    page.locator('.cmp-current > details > summary').click()
    page.locator('[data-cmp=save]').click()
    page.goto(base+'/card/griselbrand/')
    page.locator('.cmp-library summary').click()
    page.locator('.cmp-saved [data-open]').first.click()
    expect(page.locator('[data-cmp-price]').first).to_contain_text('£54.65')
    page.locator('.ms-archive-options summary').first.click()
    page.locator('#printing-sort').select_option('price-asc')
    page.locator('.cmp-current .ms-price-refresh button').click()
    expect(page.locator('[data-cmp-price]').first).to_have_text('Est. £83.66')
    expect(page.locator('[data-cmp-price]').last).to_have_text('Price unavailable')
    expect(page.locator('#printing-sort')).to_have_value('price-asc')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('PASS saved comparison, mobile width, distinct finishes and retained price sort')
