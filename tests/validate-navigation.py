"""Verify published inspection routes, external evidence and disabled purchase actions."""
import argparse
from collections import Counter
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
GROWTH_46 = json.loads((ROOT / "docs/research/growth-46-printings.json").read_text())["records"]
RECORDS.update({card["id"]: card for card in GROWTH_46.values()})
RECORDS.update({card["id"]: card for card in json.loads((ROOT / "docs/research/december-references.json").read_text())})
LAB_EVIDENCE = json.loads((ROOT / "docs/research/collector-evidence-v1.json").read_text())["examples"]
LAB_EVIDENCE += json.loads((ROOT / "docs/research/materials-2026.json").read_text())["examples"]
LAB_RECORDS = {
    card["id"]: {"name": card["name"], "oracle_id": card["oracleId"], "lang": card["language"],
                 "finishes": card["finishes"], "games": ["paper"]}
    for entry in LAB_EVIDENCE for card in [entry["printing"]]
}
EDITORIAL = json.loads((ROOT / "data/foil-editorial.json").read_text())["articles"]
EDITORIAL_PAGES = {f"/foil-lab/{article['slug']}/" for article in EDITORIAL.values()}
LAB_RECORDS.update({
    card["id"]: card for card in json.loads(
        (ROOT / "docs/research/foil-editorial/exact-printings.json").read_text())["records"].values()
})
EVIDENCE = json.loads((ROOT / "docs/research/growth-35-marketplace-evidence.json").read_text())
MARKETPLACE_EVIDENCE = {
    (f"/card/{slug}/", record["section"], record["href"]): record["purpose"]
    for slug, records in EVIDENCE.items() for record in records
}
EVIDENCE_HOSTS = {"cardtrader.com", "facetofacegames.com"}
DISABLED_RETAILERS = {"cardmarket.com", "magicmadhouse.co.uk", "chaoscards.co.uk"}
LOCAL_HOSTS = {"manascout.co.uk", "www.manascout.co.uk"}
COMMERCE_LABEL = re.compile(r"^(?:buy(?:\s|$)|shop(?:\s|$)|view on |search (?:cardmarket|magic madhouse|chaos cards)|purchase options)", re.I)


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.links = []
        self.forms = []
        self.current = None
        self.sections = []
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "section":
            self.sections.append(values.get("aria-labelledby", values.get("id", "")))
        if tag == "form" and values.get("action"):
            self.forms.append(values["action"])
        if tag == "a":
            self.current = values
            values["section"] = self.sections[-1] if self.sections else ""
            values["label"] = ""
            values["line"] = self.getpos()[0]
            self.links.append(values)
        if tag == "img" and self.current is not None:
            self.current["image_alt"] = values.get("alt")

    def handle_endtag(self, tag):
        if tag == "a":
            self.current = None
        if tag == "section" and self.sections:
            self.sections.pop()

    def handle_data(self, data):
        if self.current is not None:
            self.current["label"] += data


def verify_printing(uri, records):
    query = parse_qs(uri.query)
    assert len(query["printing"]) == 1, uri.geturl()
    record = records[query["printing"][0]]
    finish = query.get("finish")
    assert finish and len(finish) == 1 and finish[0] in record["finishes"], uri.geturl()
    assert "paper" in record["games"] and record["oracle_id"] and record["lang"], record
    return record


guide_names = {"/card/" + item["slug"] + "/": item["name"] for item in GUIDES}
stats = dict(pages=0, guides=0, exact_links=0, lab_exact_links=0)
lab_ids = set()
outbound = []
seen_evidence = Counter()
assert len({card["id"] for card in LEDGER}) == len(LEDGER)
for file in sorted(ROOT.rglob("*.html")):
    text = file.read_text()
    if text.startswith("google-site-verification:"):
        continue
    stats["pages"] += 1
    path = "/" + file.relative_to(ROOT).as_posix().removesuffix("index.html")
    parsed = Links(text)
    for action in parsed.forms:
        target = urlsplit(urljoin(HOST + path, action))
        assert target.scheme == "https" and target.hostname in LOCAL_HOSTS, (file, action)
    names, internal_art = [], []
    for link in parsed.links:
        href = link.get("href")
        if not href:
            continue
        dest = urlsplit(urljoin(HOST + path, href))
        assert dest.scheme in {"https", "http", "mailto", "tel"}, (file, href)
        assert "data-ms-merchant" not in link and "sponsored" not in link.get("rel", "").split(), (file, href)
        if dest.hostname not in LOCAL_HOSTS:
            host = (dest.hostname or dest.scheme).removeprefix("www.")
            label = " ".join((link.get("aria-label") or link["label"]).split())
            assert not any(host == h or host.endswith("." + h) for h in DISABLED_RETAILERS), (file, href)
            assert "image_alt" not in link and not COMMERCE_LABEL.search(label), (file, href, label)
            evidence_key = path, link["section"], href
            if any(host == h or host.endswith("." + h) for h in EVIDENCE_HOSTS):
                assert evidence_key in MARKETPLACE_EVIDENCE, (file, "unreviewed marketplace link", link)
                seen_evidence[evidence_key] += 1
            outbound.append(dict(page=str(file.relative_to(ROOT)), line=link["line"], href=href,
                                 host=dest.hostname or dest.scheme, label=label, section=link["section"],
                                 target=link.get("target", "_self"), artwork=False,
                                 purpose=MARKETPLACE_EVIDENCE.get(evidence_key, "")))
        if dest.hostname != "manascout.co.uk" or "printing" not in parse_qs(dest.query):
            continue
        is_lab = path == "/foil-lab/" or path in EDITORIAL_PAGES
        record = verify_printing(dest, LAB_RECORDS if is_lab else RECORDS)
        stats["exact_links"] += 1
        if is_lab:
            stats["lab_exact_links"] += 1
            lab_ids.add(parse_qs(dest.query)["printing"][0])
        if dest.path in guide_names:
            expected = guide_names[dest.path]
            assert record["name"].split(" // ")[0] == expected, (file, href, record)
            if dest.path == path:
                names.append(record["name"])
                if link.get("image_alt"):
                    internal_art.append(link)
        elif dest.path == "/":
            assert parse_qs(dest.query).get("q") == [record["name"]], (file, href)
        elif path in EDITORIAL_PAGES and dest.path == "/deck/":
            query = parse_qs(dest.query)
            assert query.get("card") == [record["name"]] and query.get("source") == ["guide"], (file, href)
            assert guide_names.get(query["guide"][0]) == record["name"], (file, href)
        elif is_lab:
            raise AssertionError((file, href, "Foil Laboratory must lead to an exact guide or Search route"))
    if path in guide_names:
        assert names and internal_art, (path, "missing accessible exact artwork route")
        stats["guides"] += 1

assert stats["pages"] == len(GUIDES) + len(EDITORIAL_PAGES) + 12 and stats["guides"] == len(GUIDES), stats
assert stats["exact_links"] - stats["lab_exact_links"] >= 783 and len(RECORDS) >= 536, stats
assert stats["lab_exact_links"] > 0, stats
assert seen_evidence == Counter(MARKETPLACE_EVIDENCE.keys()), seen_evidence
homepage = (ROOT / "index.html").read_text()
weekly = json.loads(re.search(r'id="card-week-archive-data"\s+type="application/json"\s*>(.*?)</script>', homepage, re.S)[1])
assert weekly["currentWeek"] == 12
assert [entry["week"] for entry in weekly["entries"]] == list(range(1, weekly["currentWeek"] + 1))
for entry in weekly["entries"]:
    card = RECORDS[entry["printingId"]]
    assert (card["name"], card["set"], card["collector_number"]) == (entry["card"], entry["setCode"], entry["collectorNumber"])
    assert entry["finish"] in card["finishes"], entry
assert weekly["entries"][-3]["printingId"] == "43c56e15-ba46-4a27-b9b0-55cde9f8c933"
assert weekly["entries"][-2]["status"] == "archived"
assert weekly["entries"][-1]["printingId"] == "9bc860fe-af9e-44d8-82e6-da0a24466378"
assert weekly["entries"][-2]["printingId"] == GROWTH_46["msh/394"]["id"]
assert [entry["week"] for entry in weekly["entries"] if entry["status"] == "current"] == [weekly["currentWeek"]]
print(f"PASS {stats['pages']} public pages, {stats['guides']} guide routes, {stats['exact_links']} exact HTML links, {len(RECORDS)} verified records and {weekly['currentWeek']} weekly identities")
print(f"PASS Foil Laboratory adds {stats['lab_exact_links']} exact HTML links from {len(lab_ids)} exact identities, including {len(lab_ids - RECORDS.keys())} identities beyond the original ledger")
print(f"PASS {len(outbound)} external anchors, zero external artwork links, zero purchase actions and {len(seen_evidence)} scoped marketplace citations")

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--inventory", type=Path, help="Write a JSON inventory of public static outbound anchors.")
args = parser.parse_args()
if args.inventory:
    report = {**stats, "by_host": dict(sorted(Counter(row["host"] for row in outbound).items())),
              "by_page": dict(sorted(Counter(row["page"] for row in outbound).items())),
              "external_anchors": outbound}
    args.inventory.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
