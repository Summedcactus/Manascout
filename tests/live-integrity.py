"""Run separately from deterministic tests. Persist the response bodies and request outcomes."""
import datetime
import gzip
import json
from pathlib import Path
import subprocess
import sys
import time
from urllib.parse import urlencode, urlsplit

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
api = 'https://api.scryfall.com/cards/'
manifest = out / 'requests.jsonl'
count = 0

def fetch(url):
    global count
    assert url.startswith(api) and urlsplit(url).hostname == 'api.scryfall.com'
    assert count < 10
    count += 1
    time.sleep(.25)
    proc = subprocess.run(['curl','--silent','--show-error','--max-time','20',
        '--user-agent','ManaScoutQA/1.0 (manascout.co.uk)','--header','Accept: application/json',
        '--write-out',r'\n%{http_code}',url],capture_output=True,check=False)
    body, _, status = proc.stdout.rpartition(b'\n')
    file = f'response-{count:02}.json.gz'
    (out / file).write_bytes(gzip.compress(body,mtime=0))
    row = dict(url=url,status=status.decode(),file=file,utc=datetime.datetime.now(datetime.timezone.utc).isoformat())
    with manifest.open('a') as f:
        f.write(json.dumps(row)+'\n')
    assert proc.returncode == 0 and status == b'200', row
    return json.loads(body)

sol = fetch(api+'named?exact=Sol%20Ring')
assert sol['oracle_id']=='6ad8011d-3471-4369-9d68-b264cc027487'
next_page = sol['prints_search_uri']+'&include_extras=true&include_multilingual=true&include_variations=true'
results = {}
for page in range(5):
    result = fetch(next_page)
    for card in result['data']:
        assert card['id'] not in results
        if card.get('oracle_id') != sol['oracle_id']:
            faces = card.get('card_faces',[])
            assert card['layout']=='reversible_card' and not card.get('oracle_id') and len(faces)==2
            assert all(f['oracle_id']==sol['oracle_id'] and f['name']=='Sol Ring' for f in faces)
            print('Reversible identity',card['id'],card['set'],card['collector_number'])
        results[card['id']]=card
    if not result['has_more']:
        break
    next_page=result['next_page']
assert not result['has_more'] and len(results)==result['total_cards']
assert 'surgefoil' in results['06be8262-4636-4a2c-a0c8-de741cf45aed']['promo_types']
print('Sol Ring',len(results),'records,',sum('paper' in c['games'] for c in results.values()),'paper')
for path, token in [('sld/796%E2%98%85','rainbowfoil'),('spg/102','firstplacefoil'),('fin/568','chocobotrackfoil')]:
    record=fetch(api+path)
    assert token in record['promo_types'] and 'foil' in record['finishes']
    print(record['name'],record['id'],token)
card=fetch(api+'inr/485')
assert card['id']=='9bc860fe-af9e-44d8-82e6-da0a24466378'
print('Griselbrand',card['legalities']['commander'],card.get('game_changer'),card['prices'])
assert card['legalities']['commander']=='legal' and card.get('game_changer')
params=urlencode(dict(q='f:commander game:paper (!"Swamp" t:basic t:land)',unique='prints',order='eur',dir='asc',include_extras='false'))
page=fetch(api+'search?'+params)
assert all(c['name']=='Swamp' for c in page['data'])
priced=[c for c in page['data'] if 'nonfoil' in c['finishes'] and float(c['prices'].get('eur') or 0)>0]
assert priced
print('Priced Swamp alternatives in one page',len(priced),'of',len(page['data']))
print('PASS',count,'paced GETs')
