"""Optional deterministic Chromium Phase 3 journeys. Synthetic records, no real card facts."""
import asyncio,argparse,json,subprocess
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.async_api import async_playwright
async def main():
 ap=argparse.ArgumentParser();ap.add_argument('--base-url',default='http://127.0.0.1:8765');ap.add_argument('--output',default='/tmp/manascout-phase3');ap.add_argument('--chromium',default='/usr/bin/chromium');ap.add_argument('--no-sandbox',action='store_true');ap.add_argument('--ignore-https-errors',action='store_true');args=ap.parse_args();out=Path(args.output);out.mkdir(parents=True,exist_ok=True);checks=[];errors=[]
 def check(name,ok):
  checks.append({'check':name,'passed':bool(ok)});print(json.dumps(checks[-1]),flush=True);assert ok,name
 fixtures=json.loads(subprocess.check_output(['node','-e',"const {raw}=require('./tests/helpers/cards.cjs');console.log(JSON.stringify([raw(1,{name:'Sol Ring',set:'cmm',collector_number:'396'}),raw(2,{name:'Sol Ring',oracle_id:raw(1).oracle_id,set:'tst',collector_number:'2'}),raw(3,{name:'Krenko, Mob Boss',type_line:'Legendary Creature — Goblin Warrior',power:'3',toughness:'3'}),raw(4,{name:'Lightning Bolt',type_line:'Instant'}),raw(5,{name:'Sol Ring',set:'bad',collector_number:'5',oracle_id:raw(4).oracle_id}),raw(6,{name:'Mountain',type_line:'Basic Land — Mountain'})]));"],text=True))
 async def route_catalogue(route):
  u=urlsplit(route.request.url);q=parse_qs(u.query);path=u.path
  if path=='/cards/collection':
   ids=[x['id'] for x in json.loads(route.request.post_data)['identifiers']];await route.fulfill(json={'data':[c for c in fixtures if c['id'] in ids]});return
  if path=='/cards/search':
   query=q.get('q',[''])[0]
   if 'Ambiguous' in query:result=fixtures[:2]
   elif 'Missing' in query:await route.fulfill(status=404,json={'object':'error'});return
   elif 'oracleid:' in query:
    oracle=query.split('oracleid:',1)[1].split()[0].strip(')');result=[c for c in fixtures if c['oracle_id']==oracle];result=result[:1] if 'is:commander' in query else result
   else:result=[c for c in fixtures if ('!"'+c['name']+'"') in query][:1]
   await route.fulfill(json={'object':'list','data':result,'has_more':False,'total_cards':len(result)});return
  if path=='/cards/autocomplete':await route.fulfill(json={'data':['Sol Ring']});return
  if path=='/cards/named':c=next((c for c in fixtures if c['name']==q.get('exact',q.get('fuzzy',['']))[0]),fixtures[0])
  else:
   parts=path.split('/');c=next((c for c in fixtures if parts[-1]==c['id'] or len(parts)>=4 and c['set']==parts[2] and c['collector_number']==parts[3]),None)
  if c:await route.fulfill(json=c)
  else:await route.fulfill(status=404,json={'object':'error'})
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=args.chromium,headless=True,args=['--no-sandbox'] if args.no_sandbox else [])
  async def context(**kwargs):
   c=await b.new_context(ignore_https_errors=args.ignore_https_errors,accept_downloads=True,reduced_motion='reduce',**kwargs);await c.route('https://api.scryfall.com/**',route_catalogue);await c.route('https://api.frankfurter.dev/**',lambda r:r.abort());return c
  ctx=await context(viewport={'width':1280,'height':900});page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept() if d.type=='beforeunload' else d.dismiss())
  await page.goto(args.base_url+'/deck/');await page.locator('#deck-import').click();check('native modal focus enters input',await page.locator('#portable-text').evaluate('e=>e===document.activeElement'))
  raw='Commander\n1 Krenko, Mob Boss\nDeck\n1 Sol Ring (CMM) 396 [foil]\n4 Lightning Bolt\n94 Mountain\nMaybeboard\n1 Sol Ring'
  await page.locator('#portable-text').fill(raw);await page.locator('#portable-preview').click();await page.wait_for_function("!document.getElementById('portable-accept').disabled")
  check('preview shows exact/generic/commander counts','VERIFIED EXACT PRINTING' in await page.locator('#portable-review').inner_text() and 'PRINTING UNSPECIFIED' in await page.locator('#portable-review').inner_text() and 'Krenko' in await page.locator('#portable-review-summary').inner_text())
  check('preview has not mutated deck',await page.locator('.ds-deck-entry').count()==0)
  await page.locator('#portable-accept').click();await page.wait_for_function("!document.getElementById('deck-portable').open");check('accepted quantities and commander/maybeboard retained',await page.locator('.ds-deck-entry').count()==5 and await page.locator('[data-zone=commander] .ds-deck-entry').count()==1 and await page.locator('[data-zone=maybeboard] .ds-deck-entry').count()==1)
  check('full 100-card supplied fixture retained despite singleton warning','100 / 100' in await page.locator('#deck-count').inner_text() and 'copies' in await page.locator('#deck-issues').inner_text())
  check('generic records visibly labelled','printing unspecified' in await page.locator('#deck-entries').inner_text())
  await page.locator('#save-deck').click();await page.wait_for_function("document.getElementById('save-status-message').textContent.includes('Saved')");await page.reload();await page.wait_for_selector('.ds-deck-entry');check('save/reload preserves deck',await page.locator('.ds-deck-entry').count()==5)
  await page.locator('#deck-export').click();await page.locator('#portable-detailed').check()
  for ext in ['txt','csv','json']:
   async with page.expect_download() as download:await page.locator('#portable-'+ext).click()
   path=await (await download.value).path();contents=Path(path).read_text();(out/('deck.'+ext)).write_text(contents);check(ext.upper()+' download',bool(contents))
   if ext=='txt':check('TXT exact finish + generic without fabricated printing','Sol Ring (CMM) 396 [foil]' in contents and '4 Lightning Bolt\n' in contents and 'Maybeboard' in contents)
   if ext=='csv':check('CSV exact UUID/finish and commander',fixtures[0]['id'] in contents and 'foil' in contents and '"true"' in contents)
   if ext=='json':check('JSON provenance explicitly versioned',json.loads(contents)['version']==2 and json.loads(contents)['deck']['schemaVersion']==2)
  await page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})");await page.locator('#portable-copy').click();check('clipboard failure preserves selectable text',await page.locator('#portable-output').is_visible() and 'Sol Ring' in await page.locator('#portable-output').input_value())
  await page.keyboard.press('Escape');check('Escape closes and returns focus',not await page.locator('#deck-portable').evaluate('e=>e.open') and await page.locator('#deck-export').evaluate('e=>e===document.activeElement'))
  # New import preview + cancel never replaces current draft, even when entirely valid.
  before=await page.locator('#deck-entries').inner_text();await page.locator('#deck-import').click();await page.locator('#portable-text').fill('1 Lightning Bolt');await page.locator('#portable-preview').click();await page.wait_for_function("!document.getElementById('portable-accept').disabled");await page.keyboard.press('Escape');check('existing deck protected on cancel',await page.locator('#deck-entries').inner_text()==before)
  await page.locator('#deck-import').click();await page.locator('#portable-text').fill('1 Missing (BAD) 999 [foil]\n1 Ambiguous');await page.locator('#portable-preview').click();await page.wait_for_function("document.getElementById('portable-status').textContent.startsWith('Import blocked')");check('unresolved and ambiguous block acceptance','UNRESOLVED' in await page.locator('#portable-review').inner_text() and 'AMBIGUOUS' in await page.locator('#portable-review').inner_text() and await page.locator('#portable-accept').is_disabled());check('failed exact requested identity retained','bad 999' in (await page.locator('#portable-review').inner_text()).lower())
  await page.keyboard.press('Escape');check('failed import no mutation',await page.locator('#deck-entries').inner_text()==before)
  await page.locator('#deck-import').click();await page.locator('#portable-kind').select_option('csv');await page.locator('#portable-text').fill('Qty,Name\n1,"broken');await page.locator('#portable-preview').click();await page.wait_for_function("document.getElementById('portable-status').textContent.includes('Unclosed')");check('malformed CSV announced without mutation',await page.locator('#portable-accept').is_disabled() and await page.locator('#deck-entries').inner_text()==before)
  await page.locator('#portable-file').set_input_files({'name':'too-big.txt','mimeType':'text/plain','buffer':b'x'*250001});await page.wait_for_function("document.getElementById('portable-status').textContent.includes('250 KB')");check('oversized uploaded file rejected',await page.locator('#portable-accept').is_disabled())
  await page.locator('#portable-file').set_input_files({'name':'binary.txt','mimeType':'text/plain','buffer':b'\xff\x00'});await page.wait_for_function("document.getElementById('portable-status').textContent.includes('encoded data')");check('invalid UTF8 rejected',await page.locator('#portable-accept').is_disabled());await page.keyboard.press('Escape')
  # Documented CSV upload and preview, cancellation protects the original.
  await page.locator('#deck-import').click();await page.locator('#portable-file').set_input_files({'name':'deck.csv','mimeType':'text/csv','buffer':b'qty,card name,set code,collector_number,finish\n1,Sol Ring,CMM,396,foil'});await page.locator('#portable-preview').click();await page.wait_for_function("!document.getElementById('portable-accept').disabled");check('CSV file mapping preview','qty → quantity' in await page.locator('#portable-review-summary').inner_text());await page.locator('#portable-accept').click();await page.wait_for_function("!document.getElementById('deck-portable').open");check('CSV opens separate draft keeping previous saved deck',await page.locator('.ds-deck-entry').count()==1 and await page.locator('#saved-decks option').count()>=2)
  # Existing JSON restoration opens a distinct draft, unchanged schema.
  await page.locator('#backup-file').set_input_files(str(out/'deck.json'));await page.wait_for_function("document.querySelectorAll('.ds-deck-entry').length===5");check('existing JSON recovery intact',await page.locator('.ds-deck-entry').count()==5)
  for width in [320,390]:
   await page.set_viewport_size({'width':width,'height':844});await page.locator('#deck-import').click();await page.locator('#portable-kind').select_option('text');await page.locator('#portable-text').fill('1 Missing (BAD) 999 [foil]');await page.locator('#portable-preview').click();await page.wait_for_function("document.getElementById('portable-status').textContent.startsWith('Import blocked')");check(f'import modal no page overflow {width}',await page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));check(f'confirmation readable/tappable {width}',await page.locator('#portable-accept').evaluate('e=>e.getBoundingClientRect().width<=innerWidth && e.getBoundingClientRect().height>=44'));await page.locator('#deck-portable').screenshot(path=str(out/f'import-{width}.png'));await page.locator('#portable-accept').scroll_into_view_if_needed();await page.locator('#deck-portable').screenshot(path=str(out/f'import-confirm-{width}.png'));await page.keyboard.press('Escape');await page.locator('#deck-export').click();check(f'export no page overflow {width}',await page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));await page.keyboard.press('Escape')
  # Whole comparison shared through a fragment; clean context never auto-saves.
  await page.goto(args.base_url+'/?q=Sol%20Ring');await page.wait_for_selector('#card-details .ms-compact-card');await page.wait_for_selector('#ms-print-body [data-compare-id]');await page.locator('#card-details [data-compare-id]').click();await page.locator('#ms-print-body [data-compare-id][aria-pressed=false]').first.click();check('two versions selected before sharing',await page.locator('.cmp-grid article').count()==2);await page.get_by_text('Save and export',exact=True).click();await page.get_by_role('button',name='Copy comparison link',exact=True).click();shared=await page.locator('.cmp-links').input_value();check('whole comparison identity-only bounded link','#compare=v1:' in shared and len(shared)<300 and 'price' not in shared)
  clean=await context(viewport={'width':390,'height':844});other=await clean.new_page();other.on('pageerror',lambda e:errors.append(str(e)));await other.goto(shared);await other.wait_for_function("document.querySelector('.cmp-status')?.textContent.startsWith('Shared comparison opened')");check('clean context reconstructs two exact choices',await other.locator('.cmp-grid article').count()==2);check('shared state not autosaved',await other.evaluate("localStorage.getItem('manascout.comparisons.v1')===null"));await other.get_by_text('Save and export',exact=True).click();await other.get_by_role('button',name='Save in this browser',exact=True).click();check('explicit save after sharing works',await other.evaluate("JSON.parse(localStorage.getItem('manascout.comparisons.v1')).saved.length===1"));check('canonical remains homepage utility',await other.locator('link[rel=canonical]').get_attribute('href')=='https://manascout.co.uk/')
  failure=await context()
  unavailable=urlsplit(shared).fragment.rsplit(',',1)[1].split('~')[0]
  await failure.route('https://api.scryfall.com/cards/'+unavailable,lambda r:r.abort())
  fp=await failure.new_page()
  await fp.goto(shared)
  await fp.wait_for_function("document.querySelector('.cmp-status')?.textContent.startsWith('Shared comparison opened')")
  losing=fp.locator('.cmp-grid article').filter(has=fp.locator(f'[data-remove^="{unavailable}:"]'))
  check('unavailable shared UUID remains represented',
        await fp.locator('.cmp-grid article').count()==2 and
        unavailable in await losing.locator('.cmp-technical dd').first.text_content() and
        'no substitute' in (await losing.locator('.cmp-technical').text_content()).lower())
  await fp.goto(args.base_url+'/#compare=broken');await fp.wait_for_selector('.cmp-status');check('malformed shared state useful error and search survives','Invalid' in await fp.locator('.cmp-status').inner_text() and await fp.locator('#search-input').count()==1)
  mixed=f"compare=v1:{fixtures[0]['id']}~foil,{fixtures[3]['id']}~foil"
  await other.evaluate('hash => location.hash = hash',mixed)
  await other.wait_for_function("document.querySelector('.cmp-status')?.textContent.includes('different gameplay')")
  check('mixed gameplay shared comparison rejected retaining prior choices',
        await other.locator('.cmp-grid article').count()==2 and
        await other.locator(f"[data-remove^=\"{fixtures[3]['id']}:\"]").count()==0)
  restricted=await context();await restricted.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('restricted')}})");rp=await restricted.new_page();await rp.goto(args.base_url+'/deck/');await rp.locator('#deck-import').click();await rp.locator('#portable-text').fill('1 Sol Ring (CMM) 396 [foil]');await rp.locator('#portable-preview').click();await rp.wait_for_function("!document.getElementById('portable-accept').disabled");await rp.locator('#portable-accept').click();await rp.wait_for_function("!document.getElementById('deck-portable').open");check('restricted storage import remains usable in memory',await rp.locator('.ds-deck-entry').count()==1);await rp.locator('#deck-export').click();async_download=rp.expect_download();
  async with async_download as dl:await rp.locator('#portable-json').click()
  check('restricted storage JSON recovery export',bool(await (await dl.value).path()))
  check('reduced motion preference',await page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"));check('no uncaught native page errors',not errors);(out/'report.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'errors':errors},indent=2));await b.close()
asyncio.run(main())
