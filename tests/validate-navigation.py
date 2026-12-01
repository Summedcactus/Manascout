"""Verify published inspection routes and link identity without a browser or network."""
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
HOST = "https://manascout.co.uk"
GUIDES = json.loads((ROOT / "data/guides.json").read_text())
LEDGER = json.loads((ROOT / "docs/research/growth-34-printings.json").read_text())
RECORDS = {card["id"]: card for card in LEDGER}


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.links = []
        self.current = None
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "a":
            self.current = values
            self.links.append(values)
        if tag == "img" and self.current is not None:
            self.current["image_alt"] = values.get("alt")

    def handle_endtag(self, tag):
        if tag == "a":
            self.current = None


def verify_printing(uri):
    query = parse_qs(uri.query)
    assert len(query["printing"]) == 1, uri.geturl()
    record = RECORDS[query["printing"][0]]
    finish = query.get("finish")
    assert finish and len(finish) == 1 and finish[0] in record["finishes"], uri.geturl()
    assert "paper" in record["games"] and record["oracle_id"] and record["lang"], record
    return record


guide_names = {"/card/" + item["slug"] + "/": item["name"] for item in GUIDES}
stats = dict(pages=0, guides=0, exact_links=0)
assert len(RECORDS) == len(LEDGER)
for file in sorted(ROOT.rglob("*.html")):
    text = file.read_text()
    if text.startswith("google-site-verification:"):
        continue
    stats["pages"] += 1
    path = "/" + file.relative_to(ROOT).as_posix().removesuffix("index.html")
    links = Links(text).links
    names, internal_art = [], []
    for link in links:
        href = link.get("href")
        if not href:
            continue
        dest = urlsplit(urljoin(HOST + path, href))
        if "image_alt" in link and path in guide_names:
            assert dest.hostname == "manascout.co.uk", (file, href)
        if dest.hostname != "manascout.co.uk" or "printing" not in parse_qs(dest.query):
            continue
        record = verify_printing(dest)
        stats["exact_links"] += 1
        if dest.path in guide_names:
            expected = guide_names[dest.path]
            assert record["name"].split(" // ")[0] == expected, (file, href, record)
            if dest.path == path:
                names.append(record["name"])
                if link.get("image_alt"):
                    internal_art.append(link)
        elif dest.path == "/":
            assert parse_qs(dest.query).get("q") == [record["name"]], (file, href)
    if path in guide_names:
        assert names and internal_art, (path, "missing accessible exact artwork route")
        stats["guides"] += 1

assert stats["pages"] == 85 and stats["guides"] == len(GUIDES) == 75, stats
homepage = (ROOT / "index.html").read_text()
weekly = json.loads(re.search(r'id="card-week-archive-data"\s+type="application/json"\s*>(.*?)</script>', homepage, re.S)[1])
assert weekly["currentWeek"] == 10
assert [entry["week"] for entry in weekly["entries"]] == list(range(1, 11))
for entry in weekly["entries"]:
    card = RECORDS[entry["printingId"]]
    assert (card["name"], card["set"], card["collector_number"]) == (entry["card"], entry["setCode"], entry["collectorNumber"])
    assert entry["finish"] in card["finishes"], entry
assert weekly["entries"][-1]["printingId"] == "43c56e15-ba46-4a27-b9b0-55cde9f8c933"
print(f"PASS {stats['pages']} public pages, {stats['guides']} guide routes, {stats['exact_links']} exact HTML links, {len(LEDGER)} verified records and 10 weekly identities")
