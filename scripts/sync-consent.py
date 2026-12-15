#!/usr/bin/env python3
"""Maintain CookieYes's early head tag and static preference controls."""

import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
START = "<!-- Start cookieyes banner -->"
END = "<!-- End cookieyes banner -->"
CMP = (
    '<script id="cookieyes" type="text/javascript" async '
    'src="https://cdn-cookieyes.com/client_data/4008ba32bd192bfe35763f8b5ba535c4/script.js"></script>'
)
SETTINGS_FEEDBACK = '<script defer src="/assets/js/cookie-settings.js"></script>'
SETTINGS = '<button type="button" class="cky-banner-element">Cookie settings</button>'
AD_SCRIPTS = (
    '<script defer src="/assets/js/ads-config.js"></script>',
    '<script defer src="/assets/js/infolinks.js"></script>',
)


def sync_page(source, editorial):
    generated_head = r"\n  " + re.escape(START) + r".*?" + re.escape(END)
    for script in AD_SCRIPTS:
        generated_head += rf"(?:\n  {re.escape(script)})?"
    source = re.sub(generated_head, "", source, flags=re.S)
    source = source.replace("\n      " + SETTINGS, "")
    # Start CookieYes early without blocking the document on its response.
    charset = re.search(r'<meta\s+charset="utf-8"\s*/?>', source, re.I)
    if not charset or not source.index("<head>") < charset.start() < source.index("</head>"):
        raise ValueError("Missing UTF-8 declaration in head")
    after_charset = charset.end()
    head_lines = [START, CMP, SETTINGS_FEEDBACK, END, *(AD_SCRIPTS if editorial else ())]
    head = "".join("\n  " + line for line in head_lines)
    source = source[:after_charset] + head + source[after_charset:]
    footer_start, footer_end = source.index("<footer"), source.index("</footer>")
    footer = source[footer_start:footer_end]
    insertion = footer.rindex("</a>") + len("</a>")
    footer = footer[:insertion] + "\n      " + SETTINGS + footer[insertion:]
    return source[:footer_start] + footer + source[footer_end:]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    pages = [ROOT / "index.html", ROOT / "404.html"]
    for section in ("about", "card", "contact", "deck", "foil-lab", "original-mtg-printings", "printing-identifier", "privacy", "support", "terms"):
        pages.extend(sorted((ROOT / section).rglob("index.html")))
    stale = []
    for page in pages:
        source = page.read_text()
        updated = sync_page(source, page.is_relative_to(ROOT / "card"))
        if updated != source:
            if args.check:
                stale.append(str(page.relative_to(ROOT)))
            else:
                page.write_text(updated)
    if stale:
        parser.exit(1, "Consent markup is stale: " + ", ".join(stale) + "\n")
    print(f"CookieYes markup verified for {len(pages)} public HTML pages.")


if __name__ == "__main__":
    main()
