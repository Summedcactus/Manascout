"""Verify the collector release as source, as an artifact or over read-only HTTP."""
import argparse
import hashlib
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import URLError
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
CANONICAL = "https://manascout.co.uk"
LAB = "/foil-lab/"
IDENTIFIER = "/printing-identifier/"
DOOM = "/card/doctor-doom/"
PAGES = {
    "/": ({"home-foil-lab", "card-week-image"}, {
        "/assets/css/style.css", "/assets/css/home.css", "/assets/css/printing-presentation.css",
        "/assets/js/app.js", "/assets/js/printing-presentation.js", "/assets/js/scoutboard.js",
    }),
    "/card/": ({"hub-resources-heading", "hub-directory"}, {
        "/assets/css/style.css", "/assets/js/printing-presentation.js",
    }),
    LAB: ({"foil-specimens", "foil-controls", "treatment-directory"}, {
        "/assets/css/style.css", "/assets/css/printing-presentation.css", "/assets/css/foil-lab.css",
        "/assets/js/printing-presentation.js", "/assets/js/foil-lab.js",
    }),
    IDENTIFIER: ({"identifier-name-form", "identifier-question", "identifier-results"}, {
        "/assets/css/printing-identifier.css", "/assets/js/printing-identifier.js",
        "/assets/js/printing-identifier-model.js", "/assets/js/printing-identifier-catalogue.js",
        "/assets/js/guide-catalogue.js", "/assets/js/url-state.js", "/assets/js/collector-evidence.js",
        "/assets/js/scryfall-client.js", "/assets/js/printing-presentation.js", "/assets/js/comparisons.js",
    }),
    DOOM: ({"doom-art-heading", "doom-gameplay-heading", "doom-drop-heading", "doctor-doom-printings-heading"}, {
        "/assets/css/guide-editorial.css", "/assets/js/guide-catalogue.js",
        "/assets/js/printing-presentation.js",
    }),
}
IMAGES = {
    "/assets/img/foil-lab-light.svg": "image/svg+xml",
    "/assets/img/foil-lab-share.png": "image/png",
    "/assets/img/manascout-share.png": "image/png",
}


class Document(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.ids = set()
        self.primary = {}
        self.assets = {}
        self.canonical = None
        self.in_nav = False
        self.feed(body.decode("utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if "id" in fields:
            self.ids.add(fields["id"])
        if tag == "nav":
            self.in_nav = fields.get("aria-label") == "Primary navigation"
        href = fields.get("href", "")
        if self.in_nav and tag == "a":
            self.primary[urlsplit(href).path] = fields.get("aria-current")
        if tag == "link" and fields.get("rel") == "canonical":
            self.canonical = href
        url = fields.get("src", "") if tag == "script" else href if tag == "link" else ""
        if url.startswith("/assets/"):
            self.assets[urlsplit(url).path] = url

    def handle_endtag(self, tag):
        if tag == "nav":
            self.in_nav = False


def digest(body):
    return hashlib.sha256(body).hexdigest()


def expect(condition, message):
    if not condition:
        raise ValueError(message)


def inventory(source):
    """Use the reviewed checkout/artifact as the release fingerprint."""
    entries = {}
    sitemap = (source / "sitemap.xml").read_bytes()
    urls = {node.text for node in ElementTree.fromstring(sitemap).findall(".//{*}loc")}
    articles = {url.removeprefix(CANONICAL) for url in urls if url.startswith(CANONICAL + LAB) and url != CANONICAL + LAB}
    on_disk = {f"{LAB}{page.parent.name}/" for page in (source / "foil-lab").glob("*/index.html")}
    expect(articles == on_disk, "Foil Lab article pages and sitemap membership differ")
    article_assets = {"/assets/css/style.css", "/assets/css/printing-presentation.css", "/assets/css/foil-lab.css",
                      "/assets/js/printing-presentation.js", "/assets/js/foil-editorial.js"}
    pages = {**PAGES, **{route: ({"foil-article-title", "foil-editorial-examples", "foil-article-sources"}, article_assets)
                        for route in sorted(articles)}}
    for route, (markers, assets) in pages.items():
        body = (source / route.lstrip("/") / "index.html").read_bytes()
        doc = Document(body)
        expect(markers <= doc.ids, f"{route}: missing markers {markers - doc.ids}")
        expect(doc.canonical == CANONICAL + route, f"{route}: incorrect canonical")
        expect({"/", "/card/", LAB, "/deck/"} <= doc.primary.keys(), f"{route}: incomplete primary navigation")
        current = doc.primary[LAB] == "location" if route in articles else doc.primary.get(route) == "page"
        if route == IDENTIFIER:
            current = all(state is None for state in doc.primary.values())
        elif route == DOOM:
            current = doc.primary["/card/"] == "location"
        expect(current, f"{route}: incorrect current navigation state")
        expect(assets <= doc.assets.keys(), f"{route}: missing assets {assets - doc.assets.keys()}")
        entries[route] = (digest(body), {"text/html"})
        for asset in sorted(assets):
            path = source / asset.lstrip("/")
            checksum = digest(path.read_bytes())
            url = doc.assets[asset]
            expect(parse_qs(urlsplit(url).query) == {"v": [checksum[:16]]}, f"{route}: stale {url}")
            entries[url] = (checksum, {"text/css"} if asset.endswith(".css") else {"text/javascript", "application/javascript"})
    expect(CANONICAL + LAB in urls, "Sitemap lacks the canonical Foil Lab URL")
    expect(CANONICAL + IDENTIFIER in urls, "Sitemap lacks the clean Printing Identifier URL")
    expect(CANONICAL + DOOM in urls, "Sitemap lacks the clean Doctor Doom guide URL")
    entries["/sitemap.xml"] = (digest(sitemap), {"text/xml", "application/xml"})
    for path, mime in IMAGES.items():
        entries[path] = (digest((source / path.lstrip("/")).read_bytes()), {mime})
    return entries


def verify_http(base_url, entries):
    valid = True
    for path, (expected, mimes) in entries.items():
        url = urljoin(base_url, path)
        try:
            with urlopen(Request(url, headers={"User-Agent": "ManaScout release smoke check"}), timeout=8) as response:
                mime = response.headers.get_content_type()
                headers = {key: response.headers[key] for key in ("Cache-Control", "Age", "ETag") if key in response.headers}
                checksum = digest(response.read())
                print(f"{path} → {response.geturl()} HTTP {response.status} {mime} {checksum[:16]} {headers}")
                expect(response.geturl() == url, f"Unexpected redirect for {path}")
                expect(response.status == 200 and mime in mimes, f"Unexpected status or content type for {path}")
                expect(checksum == expected, f"Release mismatch for {path}. Expected {expected[:16]}")
        except (OSError, ValueError, URLError) as error:
            print(f"FAIL {path} · {error}")
            valid = False
    return valid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT, help="Approved branch checkout or publishing artifact")
    parser.add_argument("--base-url", help="Optional public origin or local artifact server")
    args = parser.parse_args()
    try:
        entries = inventory(args.source)
    except (OSError, ValueError, ElementTree.ParseError) as error:
        parser.exit(1, f"FAIL candidate · {error}\n")
    fingerprint = digest("".join(f"{path} {value[0]}\n" for path, value in sorted(entries.items())).encode())
    print(f"PASS candidate contract · {len(entries)} entries · SHA-256 {fingerprint}")
    if args.base_url and not verify_http(args.base_url, entries):
        parser.exit(1, "HTTP delivery did not match the approved candidate.\n")
    if args.base_url:
        print(f"PASS HTTP delivery · {args.base_url}")


if __name__ == "__main__":
    main()
