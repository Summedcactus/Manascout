"""Synchronise native primary navigation in the branch-published HTML."""
import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PRIMARY = re.compile(r'(<nav\b[^>]*aria-label="Primary navigation"[^>]*>)(.*?)(</nav>)', re.S)
SEARCH = re.compile(r'<button\b[^>]*id="guide-search-toggle"[^>]*>.*?</button>', re.S)
AUXILIARY = {
    "/about/": (("/about/", "About"),),
    "/contact/": (("/contact/", "Contact"),),
    "/privacy/": (("/privacy/", "Privacy"), ("/terms/", "Terms")),
    "/terms/": (("/privacy/", "Privacy"), ("/terms/", "Terms")),
    "/original-mtg-printings/": (("/about/", "About"),),
    "/support/": (("/about/", "About"),),
}
LINKS = (("/", "Search"), ("/card/", "Card Guides"), ("/foil-lab/", "Foil Lab"), ("/deck/", "Deck Studio"))


def navigation(page, content):
    items = (*LINKS, *AUXILIARY.get(page, ()))
    links = []
    for href, title in items:
        current = "page" if page == href else "location" if href in ("/card/", "/foil-lab/") and page.startswith(href) else ""
        link = href + "?source=nav" if href == "/deck/" and 'href="/deck/?source=nav"' in content else href
        state = f' aria-current="{current}"' if current else ""
        links.append(f'<a href="{link}"{state}>{title}</a>')
    quick_search = SEARCH.search(content)
    if quick_search:
        links.append(quick_search[0])
    return "\n        " + "\n        ".join(links) + "\n      "


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    pages = [ROOT / "index.html", *ROOT.glob("*/index.html"), *ROOT.glob("card/*/index.html"),
             *ROOT.glob("foil-lab/*/index.html")]
    changed = []
    count = 0
    for path in sorted(pages):
        route = "/" + path.relative_to(ROOT).as_posix().removesuffix("index.html")
        # Read bytes to preserve the remainder of mixed-generation guide HTML.
        source = path.read_bytes().decode("utf-8")
        updated, replacements = PRIMARY.subn(lambda m: m[1] + navigation(route, m[2]) + m[3], source)
        count += replacements
        if source != updated:
            changed.append(path.relative_to(ROOT).as_posix())
            if not args.check:
                path.write_bytes(updated.encode("utf-8"))
    if args.check and changed:
        parser.exit(1, "Stale primary navigation in " + ", ".join(changed) + "\n")
    print(f"Primary navigation checked on {count} pages ({len(changed)} changed).")


if __name__ == "__main__":
    main()
