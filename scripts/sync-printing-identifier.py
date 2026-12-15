"""Synchronise Identifier script fingerprints and links to reviewed foil articles."""
from hashlib import sha256
import argparse
import json
from pathlib import Path
import re
import runpy

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "printing-identifier/index.html"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    source = PAGE.read_text()
    evidence = json.loads((ROOT / "docs/research/collector-evidence-v1.json").read_text())["examples"]
    catalogue = json.loads((ROOT / "data/foil-lab.json").read_text())["treatments"]
    articles = json.loads((ROOT / "data/foil-editorial.json").read_text())["articles"]
    identities = {entry["key"]: entry for entry in evidence}
    routes = {}
    for treatment in catalogue:
        key = treatment["id"]
        if key not in articles:
            continue
        record = identities[treatment["example"]]
        # Traditional and Etched use the documented base finish rather than a specialist tag.
        token = record["catalogueTreatment"] or record["finish"]
        routes[token] = "/foil-lab/" + articles[key]["slug"] + "/"
    source, count = re.subn(r'(<script type="application/json" id="identifier-foil-guides">).*?(</script>)',
                            lambda match: match[1] + json.dumps(routes, separators=(",", ":")) + match[2], source)
    assert count == 1
    notes = json.loads((ROOT / "data/printing-identifier-notes.json").read_text())
    checked = json.loads((ROOT / "docs/research/printing-identifier-records.json").read_text())
    printing_notes = {checked[ref]["id"]: note for ref, note in notes.items()}
    for note in notes.values():
        route, marker = note["source"].split("#", 1)
        assert re.fullmatch(r"/card/[a-z0-9-]+/", route), route
        assert f'id="{marker}"' in (ROOT / route.lstrip("/") / "index.html").read_text(), note
    source, count = re.subn(r'(<script type="application/json" id="identifier-printing-notes">).*?(</script>)',
                            lambda match: match[1] + json.dumps(printing_notes, ensure_ascii=False,
                                                               separators=(",", ":")).replace("<", "\\u003c") + match[2], source)
    assert count == 1

    def version(match):
        path = match[1]
        return path + "?v=" + sha256((ROOT / path.lstrip("/")).read_bytes()).hexdigest()[:16]

    source = re.sub(r'(/assets/(?:js|css)/[-.a-z0-9]+\.(?:js|css))(?:\?v=[a-f0-9]+)?(?=")', version, source)
    source = runpy.run_path(str(ROOT / "scripts/sync-consent.py"))["sync_page"](source, editorial=False)
    if args.check:
        if source != PAGE.read_text():
            parser.exit(1, "Printing Identifier requires synchronisation.\n")
    else:
        PAGE.write_text(source)
    print(f"Printing Identifier verified with {len(routes)} reviewed foil guide links.")


if __name__ == "__main__":
    main()
