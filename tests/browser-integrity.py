"""Offline Chromium release gate. All responses use exact ID, Oracle query or original request URL."""
import argparse
import gzip
import json
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageChops
import re
from urllib.parse import urlsplit, parse_qs, unquote
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:8743')
parser.add_argument('--art', type=Path)
parser.add_argument('--out', type=Path, default=Path('/tmp/integrity'))
parser.add_argument('--suite', default='archive,pricing,comparison,lab,week,deck')
parser.add_argument('--widths', default='390,1440')
parser.add_argument('--baseline', action='store_true')
args = parser.parse_args()
args.out.mkdir(exist_ok=True,parents=True)
fixture = json.loads(gzip.decompress(Path('tests/fixtures/release-2026.json.gz').read_bytes()))
cards = fixture['cards']
sol = cards['8ee443cc-e17a-493b-9c93-1f9e141a30e4']
surge = cards['06be8262-4636-4a2c-a0c8-de741cf45aed']
griselbrand = cards[fixture['weekly'][-1]]
errors = []

def expand(record):
    if not record or 'ids' not in record:
        return record
    return {**record, 'data':[cards[key] for key in record['ids']]}

def serve(route):
    req = route.request
    url = urlsplit(req.url)
    if req.url.startswith(args.base + '/'):
        return route.continue_()
    if url.hostname == 'cards.scryfall.io':
        img = Path(url.path).name
        if args.art and (args.art / img).exists():
            return route.fulfill(path=args.art / img)
        # Uniform calibration image for measuring optics where original artwork is absent.
        return route.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#555"/></svg>')
    if url.hostname not in ['api.scryfall.com','api.frankfurter.dev']:
        return route.abort()
    q = {k:v[0] for k,v in parse_qs(url.query).items()}
    key = unquote(url.path.removeprefix('/cards/'))
    data = expand(fixture['responses'].get(req.url))
    if url.hostname == 'api.frankfurter.dev' and data:
        assert data['date'] == '2026-12-23'
    elif key == 'collection':
        ids = req.post_data_json['identifiers']
        data = {'object':'list','data':[cards[x['id']] for x in ids if x.get('id') in cards],'not_found':[x for x in ids if x.get('id') not in cards]}
    elif key in cards:
        data = cards[key]
    elif key == 'named':
        name = q.get('exact',q.get('fuzzy','')).casefold()
        data = next((c for c in [sol,griselbrand,*cards.values()] if c['name'].casefold()==name),None)
    elif key == 'autocomplete':
        data = {'object':'catalog','data':[c['name'] for c in [sol,griselbrand] if c['name'].lower().startswith(q['q'].lower())]}
    elif key == 'search' and not data:
        oracle = re.search('oracleid:([a-f0-9-]{36})',q.get('q',''))
        if oracle and oracle[1] in fixture['pages'] and 'is:commander' not in q['q']:
            pages = fixture['pages'][oracle[1]]
            index = int(q.get('page',1))-1
            if 0 <= index < len(pages):
                data = expand(pages[index])
    elif '/' in key and not data:
        data = next((c for c in cards.values() if key.lower()==(c['set']+'/'+c['collector_number']).lower() and c['lang']=='en'),None)
    if data is None:
        if key=='search' and 'commander' in q.get('q',''):print('Unmatched',req.url,flush=True)
        return route.fulfill(status=404,json={'object':'error','status':404,'details':'No recorded result.'})
    route.fulfill(status=data.get('status',200),json=data)

def pixels(image):
    return image.get_flattened_data() if hasattr(image, "get_flattened_data") else image.getdata()

def snap(selector,tag):
    node = page.locator(selector).first
    node.scroll_into_view_if_needed()
    page.wait_for_timeout(210)
    target=args.out/(tag+'-'+str(width)+'.png')
    if tag in ['settings','generated']:
        page.locator('#generation-heading').evaluate('e=>e.scrollIntoView({block:"start"})')
        page.screenshot(path=target)
    else:
        node.screenshot(path=target,animations='disabled',timeout=9000)
    image=Image.open(target).convert('RGB')
    if tag=='prices':
        red=sum(r>70 and r>2*g and r>1.5*b for r,g,b in pixels(image.resize((80,40))))
        assert red > 2100, 'Crimson price panel no longer dominates the selected price area'
    if tag in ['comparison','inspection','settings','generated']:
        assert image.width>160 and image.height>120 and len(set(pixels(image.resize((64,64)))))>50
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), (tag,width,'overflow')

def archive():
    for path in ['/','/card/sol-ring/']:
        page.goto(args.base+path,wait_until='domcontentloaded')
        if path=='/':
            field = page.locator('#search-input')
            field.fill('Sol Ring')
            field.press('Enter')
        status = page.locator('#printings-status')
        page.locator('#ms-print-body tr').first.wait_for()
        print(path,width,status.inner_text(),flush=True)
        suffix = 'home' if path=='/' else 'guide'
        if args.baseline:
            snap('#printings-container','before-'+suffix)
            continue
        page.locator('#ms-show-languages').check()
        for count in (175,350,441):
            expect(status).to_contain_text(str(count)+' verified catalogue records')
            if count == 441:
                expect(status).to_contain_text('436 printings')
            if count < 441:
                expect(status).to_contain_text('loaded records')
                page.locator('#ms-load-printings').click()
        expect(status).not_to_contain_text('loaded records')
        expect(page.locator('#ms-load-printings')).to_have_count(0)
        page.locator('.ms-archive-options summary').first.click()
        page.locator('#ms-print-treatment').select_option('surgefoil')
        expect(page.locator('#ms-print-body')).to_contain_text('#836')
        page.locator('#ms-print-body button.ms-print-name').filter(has_text='#836').first.click()
        expect(page.locator('#ms-market')).to_contain_text('WHO #836')
        expect(page.locator('#ms-market')).to_contain_text('Surge Foil')
        assert surge['id'] in page.url and 'finish=foil' in page.url
        snap('#ms-market',suffix+'-surge')
        snap('.ms-live-printings',suffix+'-filtered')

def pricing():
    page.goto(args.base+'/card/griselbrand/?printing='+griselbrand['id']+'&finish=foil',wait_until='domcontentloaded')
    page.locator('#ms-print-body tr').first.wait_for()
    if args.baseline:
        snap('.ms-snapshot-options','before-prices')
        page.locator('.ms-snapshot-options summary').first.click()
        snap('.snapshot','before-prices-open')
        return
    market=page.locator('#ms-market')
    expect(market).to_contain_text('INR #485')
    expect(market).to_contain_text('EUR £')
    expect(market).to_contain_text('USD £')
    print(market.inner_text(),flush=True)
    assert market.bounding_box()['y'] < page.locator('.ms-live-printings').bounding_box()['y']
    expect(market.locator('b')).to_have_text('£54.64 – £110.12')
    assert market.locator('b').evaluate('el=>parseFloat(getComputedStyle(el).fontSize)')>=22
    snap('#ms-market','prices')
    snap('.snapshot','highlights')
    page.locator('#ms-selected-finish').select_option('nonfoil')
    expect(market.locator('strong')).to_contain_text('Nonfoil')
    assert 'finish=nonfoil' in page.url
    snap('#ms-market','prices-nonfoil')

def comparison():
    exact = griselbrand['id']
    page.goto(args.base+'/card/griselbrand/#compare=v1:'+exact+'~foil,'+exact+'~nonfoil',wait_until='domcontentloaded')
    articles=page.locator('.cmp-grid article')
    expect(articles).to_have_count(2)
    for i,finish in enumerate(['foil','nonfoil']):
        article = articles.nth(i)
        expect(article.locator('[data-ms-physical]')).to_have_attribute('data-ms-physical',exact)
        expect(article.locator('[data-ms-physical]')).to_have_attribute('data-surface',finish)
        expect(article.locator('[data-art-ready]')).to_have_count(1)
        expect(article.locator('[data-cmp-price]')).to_contain_text(['£110.12','£82.57'][i])
        assert article.locator('img').bounding_box()['width']>=95
    snap('.cmp-grid','comparison')
    page.reload(wait_until='domcontentloaded')
    expect(articles.nth(0).locator('.cmp-finish')).to_contain_text('Traditional Foil')

def lab():
    page.goto(args.base+'/foil-lab/',wait_until='domcontentloaded')
    for preset in ['surge','rainbow','silver','neon','cosmic','textured-raised','dazzle','first-place','chocobo-track','mana','step']:
        select = page.locator('#foil-preset')
        if preset not in select.locator('option').evaluate_all('opts=>opts.map(o=>o.value)'):raise AssertionError(preset)
        select.select_option(preset)
        panel=page.locator('#foil-specimens')
        expect(panel.locator('.ms-physical')).to_have_count(2)
        expect(panel.locator('[data-art-ready]')).to_have_count(2)
        if preset=='silver':
            # Same image on both sides. Moving the light must change only the foil pixels.
            page.add_style_tag(content='.ms-physical-shell,.ms-physical-drift {transform:none!important;transition:none!important}')
            def capture(x):
                panel.locator('.ms-physical').evaluate_all("""(nodes,x)=>nodes.forEach(n=>
                    ManaScoutPrinting.setLighting(n,{view:[0,0],light:[x,x],paused:true}))""",x)
                page.wait_for_timeout(450)
                return [Image.open(BytesIO(n.screenshot())).convert('RGB') for n in panel.locator('.ms-physical-face').all()]
            if page.locator('#foil-gallery[data-auto-playing]').count(): page.locator('#foil-play').click()
            left=capture(-.95)
            right=capture(.95)
            for i in range(2):
                w,h=left[i].size
                diff=ImageChops.difference(left[i],right[i]).crop((w//6,h//6,w*5//6,h*5//6))
                changed=sum(max(rgb)>=8 for rgb in pixels(diff))/(diff.width*diff.height)
                assert changed<.001 if i==0 else changed>.01, (i,changed)
        if preset=='cosmic':
            node=panel.locator('[data-surface=cosmicfoil] .ms-physical-face')
            node.scroll_into_view_if_needed()
            page.wait_for_timeout(450)
            a=node.screenshot()
            page.wait_for_timeout(900)
            diff=ImageChops.difference(Image.open(BytesIO(a)), Image.open(BytesIO(node.screenshot())))
            # Exclude transparent rounded corners that show the moving seasonal backdrop.
            x,y=diff.size
            assert diff.crop((x//12,y//12,x-x//12,y-y//12)).getbbox() is None, diff.getbbox()
        snap('#foil-specimens','lab-'+preset)

def week():
    page.goto(args.base+'/',wait_until='domcontentloaded')
    entries = json.loads(page.locator('#card-week-archive-data').text_content())['entries']
    assert len(entries)==12
    expect(page.locator('#ms-weekly-archive a[data-printing-resolved=true]')).to_have_count(11,timeout=15000)
    for entry in entries:
        num = entry['week']
        id = fixture['weekly'][num-1]
        assert entry['printingId']==id and entry['finish'] in cards[id]['finishes']
        selector = '#ms-weekly-archive a' if num<12 else '#card-week-link'
        link=page.locator(selector+'[href*="'+id+'"]')
        assert 'finish='+entry['finish'] in link.get_attribute('href')
        if num<=11:
            url=link.get_attribute('href')
            page.goto(args.base+url,wait_until='domcontentloaded')
            art=page.locator('#card-details [data-ms-physical="'+id+'"]').first
            expect(art.locator('[data-art-ready]')).to_have_count(1)
            expected={3:'nonfoil',6:'surgefoil',8:'nonfoil',10:'gleaminggold'}.get(num,'foil')
            expect(art).to_have_attribute('data-surface',expected)
            snap('#card-details [data-ms-physical="'+id+'"]','week-'+str(num))
            page.go_back(wait_until='domcontentloaded')
        else:
            snap('#card-of-the-week','week-12')

def deck():
    url = args.base+'/deck/?card=Griselbrand&printing='+griselbrand['id']+'&finish=nonfoil'
    page.goto(url,wait_until='domcontentloaded')
    expect(page.locator('#preview-name')).to_contain_text('Griselbrand')
    expect(page.locator('.ds-card-art [data-ms-physical]')).to_have_attribute('data-ms-physical',griselbrand['id'])
    expect(page.locator('.ds-card-art [data-ms-physical]')).to_have_attribute('data-surface','nonfoil')
    snap('dialog[open] .ds-card-art','inspection')
    page.locator('#preview-commander').click()
    if page.locator('#open-generation').is_visible():page.locator('#open-generation').click()
    page.locator('#generation-bracket').select_option('4')
    page.locator('#generation-budget').select_option('250')
    page.locator('#generation-secondary').select_option('value')
    page.locator('#generation-options summary').click()
    for k in ['ramp','draw']:page.locator('#generation-'+k).select_option('heavy')
    snap('#generation-controls','settings')
    page.locator('#generate-deck').click()
    expect(page.locator('#generate-deck')).to_have_text('Generate Deck',timeout=60000)
    print(page.locator('#generation-status').inner_text(),flush=True)
    expect(page.locator('#stat-count')).to_have_text('100 / 100')
    expect(page.locator('#generation-leaders')).to_contain_text('INR #485')
    snap('#generation-controls','generated')
    page.locator('#generate-deck').click()
    page.locator('#draft-confirm-cancel').click()
    expect(page.locator('#stat-count')).to_have_text('100 / 100')
    expect(page.locator('#generation-ramp')).to_have_value('heavy')
    page.wait_for_timeout(1500)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#generation-budget')).to_have_value('250')
    expect(page.locator('#generation-secondary')).to_have_value('value')
    expect(page.locator('#generation-draw')).to_have_value('heavy')
    # Close the URL inspection on reload before operating the draft panel.
    if page.locator('dialog[open]').count():
        page.keyboard.press('Escape')
    expect(page.locator('#generation-leaders')).to_contain_text('INR #485 · nonfoil')
    expect(page.locator('#stat-count')).to_have_text('100 / 100')
    expect(page.locator('#generate-deck')).to_be_enabled(timeout=30000)
    saved_id = page.locator('#saved-decks').input_value()
    assert saved_id
    page.locator('#generation-budget').select_option('50')
    page.locator('#generate-deck').click()
    page.locator('#draft-confirm-accept').click()
    expect(page.locator('#generation-status')).to_contain_text('already use the budget')
    expect(page.locator('#stat-count')).to_have_text('100 / 100')
    expect(page.locator('#generation-leaders')).to_contain_text('INR #485 · nonfoil')
    if not page.locator('#generation-options[open]').count():
        page.locator('#generation-options summary').click()
    edits = {'curve':'low','randomness':'mixed','removal':'heavy','wipes':'high','protection':'high',
             'tutors':'some','combo':'some','adherence':'strict','budget':'custom','strategy':'lifegain'}
    for key,value in edits.items():
        page.locator('#generation-'+key).select_option(value)
    page.locator('#generation-custom-budget').fill('253')
    page.locator('#generation-custom-budget').press('Tab')
    page.locator('#save-deck').click()
    page.wait_for_timeout(750)
    page.locator('#new-deck').click()
    expect(page.locator('#stat-count')).to_have_text('0 / 100')
    for key,default in {'budget':'','bracket':'2','draw':'normal','ramp':'normal','strategy':'auto','combo':'none'}.items():
        expect(page.locator('#generation-'+key)).to_have_value(default)
    page.locator('#saved-decks').select_option(saved_id)
    expect(page.locator('#stat-count')).to_have_text('100 / 100')
    for key,value in dict(edits,bracket='4',ramp='heavy',draw='heavy',secondary='value',tertiary='',**{'custom-budget':'253'}).items():
        expect(page.locator('#generation-'+key)).to_have_value(value)
    expect(page.locator('#generation-leaders')).to_contain_text('INR #485 · nonfoil')

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').is_file() else None,args=['--no-sandbox'])
    for width in map(int,args.widths.split(',')):
        for suite in args.suite.split(','):
            ctx=browser.new_context(viewport={'width':width,'height':900},timezone_id='Europe/London')
            ctx.route('**/*',serve)
            page=ctx.new_page()
            page.set_default_timeout(25000)
            expect.set_options(timeout=15000)
            page.clock.set_fixed_time('2026-12-23T16:00:00Z')
            page.on('pageerror',lambda error: errors.append(str(error)))
            try:
                globals()[suite]()
                assert not errors,errors
                print('PASS',suite,width,flush=True)
            except Exception as error:
                print('FAIL',suite,width,str(error)[:500],errors[:2],flush=True)
                page.screenshot(path=args.out/('failure-'+suite+'-'+str(width)+'.png'))
                raise
            finally:ctx.close()
    browser.close()
