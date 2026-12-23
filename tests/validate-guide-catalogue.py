"""All-guide catalogue audit and negative sitemap regressions; no live/browser claims."""
from datetime import date, datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
import argparse
import json
import re
import unittest
import xml.etree.ElementTree as ET
from fragment_targets import has_fragment

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://manascout.co.uk'
NS = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9'}


def check_sitemap(xml, expected, as_of):
    root = ET.fromstring(xml)
    assert root.tag == '{' + NS['s'] + '}urlset', 'Wrong sitemap root/namespace'
    entries = root.findall('s:url', NS)
    assert len(entries) == len(expected), 'Unexpected URL count'
    found = {}
    for entry in entries:
        loc = entry.findall('s:loc', NS)
        lastmod = entry.findall('s:lastmod', NS)
        assert len(loc) == 1, 'Every URL needs exactly one loc'
        assert len(lastmod) == 1, 'Every URL needs exactly one lastmod'
        url, day = loc[0].text or '', lastmod[0].text or ''
        assert url not in found, 'Duplicate URL'
        assert re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', day), 'Date must be YYYY-MM-DD'
        assert date.fromisoformat(day) <= as_of, 'Future lastmod'
        assert not entry.findall('s:changefreq', NS) and not entry.findall('s:priority', NS), 'No speculative crawl hints'
        found[url] = day
    assert set(found) == set(expected), 'Missing or renamed canonical URL'
    return found


class SitemapRegressionTests(unittest.TestCase):
    def xml(self, body):
        return '<urlset xmlns="' + NS['s'] + '">' + body + '</urlset>'

    def entry(self, loc='https://example.test/', day='2026-11-01'):
        return '<url><loc>' + loc + '</loc><lastmod>' + day + '</lastmod></url>'

    def check(self, xml, expected=None):
        return check_sitemap(xml, expected or {'https://example.test/'}, date(2026, 11, 4))

    def test_valid_calendar_dates_and_past_dates(self):
        self.assertEqual(self.check(self.xml(self.entry(day='2024-02-29')))['https://example.test/'], '2024-02-29')

    def test_missing_lastmod(self):
        with self.assertRaises(AssertionError): self.check(self.xml('<url><loc>https://example.test/</loc></url>'))

    def test_duplicate_lastmod(self):
        with self.assertRaises(AssertionError): self.check(self.xml(self.entry().replace('</url>', '<lastmod>2026-11-02</lastmod></url>')))

    def test_duplicate_loc(self):
        with self.assertRaises(AssertionError): self.check(self.xml(self.entry().replace('</url>', '<loc>https://example.test/</loc></url>')))

    def test_missing_loc(self):
        with self.assertRaises(AssertionError): self.check(self.xml('<url><lastmod>2026-11-01</lastmod></url>'))

    def test_invalid_format_and_timestamps(self):
        for day in ['2026-1-01', '2026-11-4', '2026-11-01T12:00:00Z', 'tomorrow']:
            with self.subTest(day=day), self.assertRaises(AssertionError): self.check(self.xml(self.entry(day=day)))

    def test_invalid_calendar_day(self):
        with self.assertRaises(ValueError): self.check(self.xml(self.entry(day='2026-02-30')))

    def test_future_date(self):
        with self.assertRaises(AssertionError): self.check(self.xml(self.entry(day='2026-11-05')))

    def test_duplicate_urls_even_when_entry_count_is_correct(self):
        with self.assertRaises(AssertionError): self.check(self.xml(self.entry() * 2), {'https://example.test/', 'https://example.test/card/'})

    def test_renamed_or_missing_url(self):
        with self.assertRaises(AssertionError): self.check(self.xml(self.entry(loc='https://example.test/wrong/')))


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.tags, self.ids = [], []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if a.get('id'): self.ids.append(a['id'])

    handle_startendtag = handle_starttag


def json_nodes(text):
    nodes = []
    for attrs, body in re.findall(r'<script\b([^>]*)>(.*?)</script>', text, re.S):
        if 'application/ld+json' not in attrs: continue
        data = json.loads(body)
        nodes.extend(data.get('@graph', [data]))
    return nodes


def audit():
    files = sorted((ROOT / 'card').glob('*/index.html'))
    phase101 = json.loads((ROOT / 'docs/phase10-1-guides.json').read_text())
    manifest = json.loads((ROOT / 'data/guides.json').read_text())
    count = len(manifest)
    assert len(files) == count, 'Unexpected permanent guide count'
    slugs = [f.parent.name for f in files]
    assert sorted(guide['slug'] for guide in manifest) == slugs
    directory = (ROOT / 'card/index.html').read_text()
    listing = next(n for n in json_nodes(directory) if n.get('@type') == 'ItemList')
    assert listing['numberOfItems'] == count and len(listing['itemListElement']) == count
    urls = [ORIGIN + '/card/' + s + '/' for s in slugs]
    assert sorted(i['url'] for i in listing['itemListElement']) == urls
    assert [i['position'] for i in listing['itemListElement']] == list(range(1, count + 1))
    archive = [a['href'] for tag, a in Page(directory).tags if tag == 'a' and 'hub-guide' in a.get('class', '').split()]
    assert len(archive) == len(set(archive)) == count
    assert sorted(archive) == ['/card/' + s + '/' for s in slugs]
    assert re.search(fr'id="hub-status"[^>]*>\s*{count} guides', directory)
    assert f'All <span id="hub-total">{count}</span> Guides' in directory
    expected = set(urls + [ORIGIN + '/', ORIGIN + '/about/', ORIGIN + '/card/', ORIGIN + '/deck/', ORIGIN + '/support/', ORIGIN + '/original-mtg-printings/', ORIGIN + '/foil-lab/'])
    foil = json.loads((ROOT / 'data/foil-editorial.json').read_text())
    foil_articles = {f"{ORIGIN}/foil-lab/{article['slug']}/" for article in foil['articles'].values()}
    expected.update(foil_articles)
    expected.add(ORIGIN + '/printing-identifier/')
    dates = check_sitemap((ROOT / 'sitemap.xml').read_text(), expected, datetime.now(timezone.utc).date())
    evidence = json.loads((ROOT / 'docs/card-guide-research-3b.json').read_text())['sitemap_lastmod']['entries']
    # Preserve historical evidence; overlay only the five documented Phase 5 editorial changes.
    for g in json.loads((ROOT / 'docs/us-search-baseline.json').read_text())['guides'].values():
        item = g['sitemap']
        evidence[item['url']] = {'lastmod': item['lastmod'], 'basis': item['basis']}
    evidence.update(json.loads((ROOT / 'docs/phase6-search-growth.json').read_text())['sitemap'])
    evidence.pop(ORIGIN + '/contact/')
    evidence[ORIGIN + '/deck/'] = {'lastmod': '2026-11-22', 'basis': 'Deck Studio gained visible landing content.'}
    evidence[ORIGIN + '/original-mtg-printings/'] = {'lastmod': '2026-11-30', 'basis': 'Original printings reference added.'}
    evidence[ORIGIN + '/foil-lab/'] = {'lastmod': foil['reviewed'], 'basis': 'Foil Laboratory introduction and editorial discovery added.'}
    evidence.update({url: {'lastmod': foil['reviewed'], 'basis': 'Reviewed foil identification guide added.'}
                     for url in foil_articles})
    evidence[ORIGIN + '/printing-identifier/'] = {'lastmod': '2026-12-14', 'basis': 'Guided printing identification added.'}
    evidence[ORIGIN + '/support/'] = {'lastmod': '2026-11-30', 'basis': 'Voluntary support page added.'}
    evidence[ORIGIN + '/about/'] = {'lastmod': '2026-11-27', 'basis': 'Publisher methodology and corrections page added.'}
    for slug in phase101['guides']:
        evidence[ORIGIN + '/card/' + slug + '/'] = {'lastmod': phase101['reviewed'], 'basis': 'New researched collector guide.'}
    expansion = json.loads((ROOT / 'docs/research/growth-31-printings.json').read_text())
    for slug in expansion['guides']:
        evidence[ORIGIN + '/card/' + slug + '/'] = {'lastmod': expansion['reviewed'], 'basis': 'New researched collector guide.'}
    evidence[ORIGIN + '/card/'] = {'lastmod': expansion['reviewed'], 'basis': 'The directory gained seven guide entries.'}
    remediation = json.loads((ROOT / 'docs/research/growth-32-printings.json').read_text())
    for slug, guide in remediation['guides'].items():
        if 'figures' in guide:
            evidence[ORIGIN + '/card/' + slug + '/'] = {
                'lastmod': remediation['reviewed'], 'basis': 'Exact collector comparison added.'}
    evidence.update(json.loads((ROOT / "docs/research/growth-46-editorial-ledger.json").read_text())["sitemap"])
    evidence.update(json.loads((ROOT / "docs/research/december-sitemap.json").read_text()))
    assert set(evidence) <= expected
    assert all(dates[url] == record['lastmod'] and record['basis']
               for url, record in evidence.items() if url != ORIGIN + '/card/')
    assert dates[ORIGIN + '/card/'] >= evidence[ORIGIN + '/card/']['lastmod']
    assert all(dates[ORIGIN + f"/card/{guide['slug']}/"] == guide['lastmod'] for guide in manifest)
    records, outliers = [], []
    for file, url in zip(files, urls):
        relative = file.relative_to(ROOT).as_posix()
        text = file.read_text()
        page = Page(text)
        assert len(page.ids) == len(set(page.ids)), ('Duplicate IDs', relative)
        canon = [a.get('href') for t, a in page.tags if t == 'link' and a.get('rel') == 'canonical']
        assert canon == [url], (relative, 'Canonical', canon)
        title = re.findall(r'<title>(.*?)</title>', text, re.S)
        assert len(title) == 1 and title[0].strip(), (relative, 'Missing title')
        for name in ['description', 'robots']:
            meta = [a.get('content', '').strip() for t, a in page.tags if t == 'meta' and a.get('name') == name]
            assert len(meta) == 1 and meta[0], (relative, 'Missing metadata', name)
        body = [a for t, a in page.tags if t == 'body']
        assert len(body) == 1 and body[0].get('data-card-name'), (relative, 'Missing card identity')
        for name in ['card-details', 'printings-status', 'printings-container']:
            assert page.ids.count(name) == 1, (relative, name)
        scripts = [a.get('src', '').split('?')[0] for t, a in page.tags if t == 'script']
        assert '/assets/js/app.js' in scripts and '/assets/js/card-page.js' in scripts
        for tag, attrs in page.tags:
            for field in ['aria-labelledby', 'aria-describedby', 'aria-controls']:
                assert all(x in page.ids for x in attrs.get(field, '').split()), (relative, field)
            for field in ['href', 'src']:
                value = attrs.get(field, '')
                parsed = urlsplit(value)
                if not value or parsed.scheme or parsed.netloc: continue
                target = ROOT / unquote(parsed.path).lstrip('/') if parsed.path.startswith('/') else file.parent / unquote(parsed.path) if parsed.path else file
                if target.is_dir(): target /= 'index.html'
                assert target.exists(), (relative, 'Broken local link', value)
                if parsed.fragment:
                    dest = page if target.resolve() == file.resolve() else Page(target.read_text())
                    assert has_fragment(parsed.fragment, dest.tags), (relative, 'Missing fragment', value)
        nodes = json_nodes(text)
        types = [n.get('@type') for n in nodes]
        reasons = []
        if not {'WebPage', 'Article', 'BreadcrumbList'} <= set(types): reasons.append('Does not use the full WebPage / Article / BreadcrumbList graph')
        article = next((n for n in nodes if n.get('@type') == 'Article'), None)
        webpage = next((n for n in nodes if n.get('@type') == 'WebPage'), None)
        if article:
            if not article.get('citation'): reasons.append('Article has no citation list')
            if not article.get('dateModified'): reasons.append('Article has no dateModified')
            if webpage and (webpage.get('mainEntity', {}).get('@id') != article.get('@id') or article.get('mainEntityOfPage', {}).get('@id') != webpage.get('@id')): reasons.append('Article/WebPage linkage differs from the current pattern')
        if 'printing-guide' not in body[0].get('class', '').split(): reasons.append('Uses the earlier shared guide layout, without printing-guide scope')
        if '/assets/css/guide-editorial.css' not in [a.get('href', '').split('?')[0] for t, a in page.tags if t == 'link']: reasons.append('Does not load guide-editorial.css')
        if reasons: outliers.append({'path': relative, 'reasons': reasons})
        records.append({'path': relative, 'card_name': body[0]['data-card-name'], 'canonical': url, 'lastmod': dates[url], 'schema_types': types, 'local_links_assets_aria': 'pass', 'metadata': 'pass', 'unique_explorer_ids': 'pass'})
    return {'reviewed': expansion['reviewed'], 'guide_count': len(files), 'registry_count': len(slugs), 'itemlist_count': len(archive), 'sitemap_unique_urls': len(dates), 'sitemap_lastmod_counts': {d: list(dates.values()).count(d) for d in sorted(set(dates.values()))}, 'pages': records, 'structural_outliers_for_final_audit': outliers, 'preservation': 'Seven new collector guides and a revised directory. Historical guide dates are preserved.', 'limitations': ['Static validation does not prove visual/mobile rendering, physical foil appearance, live API responses, marketplace stock or indexing.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--report')
    args = parser.parse_args()
    result = unittest.TextTestRunner(verbosity=1).run(unittest.defaultTestLoader.loadTestsFromTestCase(SitemapRegressionTests))
    if not result.wasSuccessful(): raise SystemExit(1)
    report = audit()
    if args.report: (ROOT / args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(f"PASS {report['guide_count']} guides: registry, directory, metadata, canonicals, unique explorer IDs, ARIA and local links/assets")
    print(f"PASS {report['sitemap_unique_urls']} unique sitemap URLs: one loc/lastmod per entry, valid non-future dates and URL-specific history evidence")
    print('LASTMOD', report['sitemap_lastmod_counts'])
    print('REPORT structural outliers for separate final audit:', len(report['structural_outliers_for_final_audit']))
    for item in report['structural_outliers_for_final_audit']: print('OUTLIER', item['path'], '; '.join(item['reasons']))
