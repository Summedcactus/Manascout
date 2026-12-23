"""Produce an isolated review tree using the publisher's own consent-only snippet."""
import argparse
from pathlib import Path
import re
import runpy
import shutil

ROOT = Path(__file__).resolve().parents[1]
consent = runpy.run_path(str(ROOT / "scripts/sync-consent.py"))
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("snippet", type=Path, help="Trusted Google Privacy & Messaging bootstrap HTML supplied by publisher")
parser.add_argument("destination", type=Path, help="New review directory outside the checkout")
args = parser.parse_args()
snippet = args.snippet.read_text().strip()
if args.destination.resolve().is_relative_to(ROOT) or args.destination.exists():
    parser.error("Choose a new destination outside the source tree")
if not re.search(r"<script\b", snippet, re.I) or re.search(r"adsbygoogle|cookieyes|googletagmanager|doubleclick", snippet, re.I):
    parser.error("Expected a consent-only tag. Advertising and analytics must stay disabled")
if any(number != "2249291081711812" for number in re.findall(r"pub-(\d+)", snippet)):
    parser.error("Unexpected publisher ID")
pages = {}
for page in [ROOT/"404.html", *ROOT.glob("index.html"), *ROOT.glob("*/index.html"), *ROOT.glob("card/*/index.html"), *ROOT.glob("foil-lab/*/index.html")]:
    source = page.read_text()
    if source.count(consent["CMP"]) != 1 or source.count(consent["SETTINGS"]) != 1:
        parser.error(f"Unexpected consent markup on {page}")
    start = source.index(consent["START"])
    end = source.index(consent["END"]) + len(consent["END"])
    source = source[:start] + snippet + '\n  <script defer src="/assets/js/google-choices.js"></script>' + source[end:]
    source = source.replace(consent["SETTINGS"], '<button type="button" data-google-choices>Privacy choices</button><small role="status" data-choices-status></small>')
    if page.parent.name == 'privacy':
        source = re.sub(r'<p>ManaScout uses CookieYes.*?</p>', '<p>This review version uses Google Privacy &amp; Messaging to manage consent. Use Privacy choices to revisit or withdraw your decision. Advertising and analytics are disabled.</p>',source)
    pages[page.relative_to(ROOT)] = source
args.destination.mkdir(parents=True)
shutil.copytree(ROOT/"assets",args.destination/"assets")
for file in ["robots.txt","ads.txt","sitemap.xml"]:
    shutil.copyfile(ROOT/file,args.destination/file)
for path, source in pages.items():
    target = args.destination/path
    target.parent.mkdir(exist_ok=True,parents=True)
    target.write_text(source)
print(f"Prepared {len(pages)} review pages. Review disclosures and verify consent signals before deployment.")
