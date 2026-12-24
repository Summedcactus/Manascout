#!/usr/bin/env python3
"""Build the published Foil Laboratory content from the reviewed evidence ledger."""
import argparse
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlencode, urlsplit

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / 'foil-lab/index.html'
PRESENTATION = ROOT / 'assets/js/printing-presentation.js'
FINISHES = {'nonfoil': 'Nonfoil', 'foil': 'Foil', 'etched': 'Etched'}
LANGUAGES = {'en': 'English', 'ph': 'Phyrexian'}
STATUS = {'flat': 'Flat scan', 'control': 'Nonfoil control', 'animated': 'Illustrative simulation',
          'plain': 'Plain preview', 'unresolved': 'Exact example unverified'}


def read(path):
    return json.loads((ROOT / path).read_text())


def link_to(card, finish, guides):
    guide = guides.get(card['name'])
    query = {'printing': card['id'], 'finish': finish}
    if not guide:
        query = {'q': card['name'], **query}
    return (f'/card/{guide}/' if guide else '/') + '?' + urlencode(query) + '#card-details'


def validated_catalogue():
    research = read('docs/research/collector-evidence-v1.json')
    content = read('data/foil-lab.json')
    guides = {g['name']: g['slug'] for g in read('data/guides.json')}
    evidence = {entry['key']: entry for entry in research['examples']}
    evidence.update({e['key']: e for e in read('docs/research/materials-2026.json')['examples']})
    treatments = content['treatments']
    by_example = {item['example']: item for item in treatments if item['example']}
    keys = {key for preset in content['presets'] for key in preset['examples']} | set(by_example)
    entries = {}
    for key in sorted(keys):
        source, _, extra_finish = key.partition(':')
        item = evidence[source]
        paper = item['printing']
        finish = extra_finish or item['finish']
        assert finish in paper['finishes'] and finish in FINISHES, key
        assert paper['id'] and paper['oracleId'] and paper['illustration']['id'], key
        scan = paper['illustration']['scan']
        assert urlsplit(scan).netloc == 'cards.scryfall.io' and scan.startswith('https://'), key
        material = by_example.get(source)
        if finish == 'nonfoil':
            material = by_example['wildfire']
        status = material['status'] if material else 'animated'
        label = material['name'] if material else 'Traditional Foil'
        if status == 'plain':
            profile = 'unavailable'
        elif item['catalogueTreatment'] and finish == 'foil':
            profile = item['catalogueTreatment']
        else:
            profile = finish
        card = {'id': paper['id'], 'name': paper['name'], 'set': paper['set'],
                'set_name': content['sets'][paper['set']], 'collector_number': paper['collectorNumber'],
                'lang': paper['language'], 'artist': paper['illustration']['artist'], 'finishes': paper['finishes'],
                'promo_types': paper['promo']['types'] or [], 'frame_effects': paper['frame']['effects'] or []}
        publisher = next((claim['sourceUrl'] for claim in item['claims'] if claim['quality'] == 'publisher'), None)
        token = item['catalogueTreatment'] if finish == 'foil' else None
        entries[key] = {'card': card, 'oracle': paper['oracleId'], 'frame': paper['frame'],
                        'illustration': paper['illustration']['id'], 'scan': scan, 'date': paper['releaseDate'],
                        'finish': finish, 'finishName': FINISHES[finish], 'label': label, 'profile': profile, 'token': token or finish,
                        'language': LANGUAGES[paper['language']], 'status': STATUS[status],
                        'evidence': 'Publisher documentation and catalogue identity' if publisher else 'Catalogue identity',
                        'url': link_to(card, finish, guides), 'catalogue': paper['catalogueSource'], 'publisher': publisher}
    presets = content['presets']
    assert len({preset['id'] for preset in presets}) == len(presets)
    by_preset = {preset['id']: preset for preset in presets}
    assert content['default'] in by_preset
    assert len({item['id'] for item in treatments}) == len(treatments)
    pairs = set()
    combinations = set()
    for preset in presets:
        left, right = (entries[key] for key in preset['examples'])
        pair = frozenset((entry['card']['id'], entry['finish']) for entry in (left, right))
        assert len(pair) == 2 and pair not in pairs, preset['id']
        pairs.add(pair)
        assert left['profile'] != right['profile'] or (
            left['profile'] == 'unavailable' and left['label'] != right['label']
        ), preset['id']
        combination = frozenset(entry['profile'] if entry['profile'] != 'unavailable' else entry['label']
                                for entry in (left, right))
        assert combination not in combinations, preset['id']
        combinations.add(combination)
        same_art = left['illustration'] == right['illustration']
        assert same_art == (preset['kind'] == 'matched'), preset['id']
        if same_art:
            assert left['oracle'] == right['oracle'] and left['language'] == right['language'], preset['id']
            assert left['frame'] == right['frame'] or 'border' in preset['note'].lower(), preset['id']
    for item in treatments:
        preferred = item['preferredComparison']
        if item['example'] is None:
            assert preferred is None, item['id']
            continue
        target = item.get('comparisonExample', item['example'])
        assert target in by_preset[preferred]['examples'], item['id']
        assert entries[target]['label'] == item['name'], item['id']
    return content, entries


def alt(entry):
    card = entry['card']
    return f"{card['name']}, {card['set'].upper()} #{card['collector_number']}, illustrated by {card['artist']}"


def specimen(entry, slot):
    card = entry['card']
    e = escape
    plain = entry['profile'] == 'unavailable'
    return f'''        <article class="foil-specimen" data-slot="{slot}">
          <p class="foil-specimen-finish" data-field="label">{e(entry['label'])}</p>
          <div class="foil-specimen-art" data-field="art">
            <img src="{e(entry['scan'])}" width="488" height="680" decoding="async" alt="{e(alt(entry))}">
          </div>
          <h3 data-field="name">{e(card['name'])}</h3>
          <p class="foil-specimen-set" data-field="set">{e(card['set_name'])} · {card['set'].upper()} #{e(card['collector_number'])}</p>
          <p class="foil-specimen-status" data-field="preview"{'' if plain else ' hidden'}>Plain preview · simulation unavailable</p>
          <a class="foil-inspect" data-field="inspect" href="{e(entry['url'])}" aria-label="Inspect this printing of {e(card['name'])}, {card['set'].upper()} #{e(card['collector_number'])}, {e(entry['label'])}">Inspect this printing →</a>
          <details class="foil-specimen-evidence">
            <summary>Printing evidence</summary>
            <p class="foil-specimen-credit" data-field="credit">{e(card['artist'])} · {e(entry['language'])} · <time datetime="{entry['date']}">{entry['date'][:4]}</time></p>
            <p class="foil-specimen-status"><span data-field="finish">Physical finish · {entry['finishName']}</span> · <span data-field="status">{entry['status']}</span></p>
            <p data-field="evidence">{entry['evidence']}</p>
            <a data-field="catalogue" href="{e(entry['catalogue'])}">Catalogue record</a>
            <a data-field="publisher"{f' href="{e(entry["publisher"])}"' if entry['publisher'] else ' hidden'}>Publisher documentation</a>
          </details>
        </article>'''


def directory(content, entries, editorial):
    e = escape
    pieces = []
    for item in content['treatments']:
        entry = entries.get(item['example'])
        sample = ''
        compare = ''
        if entry:
            card = entry['card']
            sample = (f'<a href="{e(entry["url"])}" title="Inspect this exact printing">'
                      f'{e(card["name"])} · {card["set"].upper()} #{e(card["collector_number"])}</a>')
            sample += f'<a href="{e(entry["catalogue"])}">Catalogue record</a>'
            if entry['publisher']:
                sample += f'<a href="{e(entry["publisher"])}">Publisher documentation</a>'
            compare = (f'<button type="button" data-preset="{e(item["preferredComparison"])}" '
                       f'class="foil-directory-compare" aria-label="Compare {e(item["name"])}" hidden>Compare <span aria-hidden="true">↑</span></button>')
        links = f'<div class="foil-treatment-links">{sample}</div>' if sample else ''
        note = item.get('limitation') or ('Plain preview' if item['status'] == 'plain' else '')
        note_text = f'<p class="foil-treatment-status">{e(note)}</p>' if note else ''
        article = editorial['articles'].get(item['id'])
        guide = f'<a class="foil-guide-link" href="/foil-lab/{e(article["slug"])}/">Read the {e(item["name"])} guide</a>' if article else ''
        extra = editorial['hubNotes'].get(item['id'])
        extra_text = f'<p>{e(extra)}</p>' if extra else ''
        pieces.append(f'''      <article class="foil-treatment" id="{item['id']}">
        <h3>{e(item['name'])}</h3>
        <p class="foil-treatment-summary">{e(item['summary'])}</p>
        {note_text}
        <div class="foil-treatment-actions">{compare}{guide}</div>
        <details name="foil-treatment-details">
          <summary>Identification details</summary>
          <p>{e(item['description'])}</p>
          <p><strong>What to inspect</strong> {e(item['inspect'])}</p>
          {extra_text}
          {links}
        </details>
      </article>''')
    return '\n'.join(line.rstrip() for piece in pieces for line in piece.splitlines())


def replace(html, section, body):
    pattern = re.compile(rf'(<!-- BEGIN {section} -->\n)(.*?)(^[ \t]*<!-- END {section} -->)', re.S | re.M)
    html, matches = pattern.subn(lambda match: match[1] + body + '\n' + match[3], html)
    assert matches == 1, section
    return html


def render(html):
    content, entries = validated_catalogue()
    editorial = read('data/foil-editorial.json')
    e = escape
    preset = next(item for item in content['presets'] if item['id'] == content['default'])
    html = replace(html, 'TREATMENT JUMPS', '\n'.join(f'        <a href="#{item["id"]}">{e(item["name"])}</a>' for item in content['treatments']))
    html = replace(html, 'PRESET OPTIONS', '\n'.join(f'            <option value="{item["id"]}">{e(item["name"])}</option>' for item in content['presets']))
    html = replace(html, 'COMPARISON NOTE', f'        <span id="foil-pair-kind">Same illustration</span> <span id="foil-pair-note">{e(preset["note"])}</span>')
    html = replace(html, 'DEFAULT SPECIMENS', '\n'.join(specimen(entries[key], index) for index, key in enumerate(preset['examples'])))
    links = [f'        <li><a href="/foil-lab/{e(article["slug"])}/">{e(item["name"])}</a></li>'
             for item in content['treatments'] if (article := editorial['articles'].get(item['id']))]
    html = replace(html, 'FOIL EDITORIAL GUIDE LINKS', '\n'.join(links))
    html = replace(html, 'TREATMENT DIRECTORY', directory(content, entries, editorial))
    data = {'default': content['default'], 'presets': content['presets'], 'examples': entries,
            'search': {item['id']: item['aliases'] for item in content['treatments']}}
    html = replace(html, 'LAB DATA', '  <script type="application/json" id="foil-lab-data">\n    ' +
                   json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + '\n  </script>')
    assets = ('assets/css/foil-lab.css', 'assets/js/foil-lab.js')
    for name in assets:
        hash16 = sha256((ROOT / name).read_bytes()).hexdigest()[:16]
        html, matches = re.subn(rf'/{re.escape(name)}(?:\?v=[^"<>]*)?', f'/{name}?v={hash16}', html)
        assert matches == 1, name
    return html


def lab_navigation(source):
    content, entries = validated_catalogue()
    routes = {}
    for item in content['treatments']:
        example = item.get('comparisonExample', item['example'])
        token = entries[example]['token'] if example else item['token']
        assert re.fullmatch(r'[a-z0-9-]+', token) and token not in routes
        routes[token] = [item['id'], item['preferredComparison']]
    pattern = re.compile(r'(  // BEGIN GENERATED LAB NAVIGATION\n).*?(  // END GENERATED LAB NAVIGATION)', re.S)
    block = f'  const labDefault = {json.dumps(content["default"])};\n'
    block += f'  const labTreatments = {json.dumps(routes, separators=(",", ":"))};\n'
    result, count = pattern.subn(lambda match: match[1] + block + match[2], source)
    assert count == 1
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    old = PAGE.read_text()
    new = render(old)
    presentation = PRESENTATION.read_text()
    navigation = lab_navigation(presentation)
    if args.check and (new != old or navigation != presentation):
        parser.exit(1, 'Foil Laboratory content or asset hashes need synchronisation.\n')
    if not args.check:
        if navigation != presentation:
            PRESENTATION.write_text(navigation)
        if new != old:
            PAGE.write_text(new)
    print('Foil Laboratory matches the reviewed catalogue.' if args.check else 'Foil Laboratory content synchronised.')


if __name__ == '__main__':
    main()
