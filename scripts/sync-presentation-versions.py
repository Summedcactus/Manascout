"""Synchronise the shared presentation and navigation asset URLs used by branch-published HTML."""
import argparse
from hashlib import sha256
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[1]
STAGE = runpy.run_path(str(ROOT / "scripts/stage-asset-versions.py"))
ASSETS = {
    "assets/css/printing-presentation.css",
    "assets/css/style.css",
    "assets/css/home.css",
    "assets/css/guide-editorial.css",
    "assets/css/deck-studio.css",
    "assets/js/app.js",
    "assets/js/printing-identifier-catalogue.js",
    "assets/js/printing-identifier-model.js",
    "assets/js/deck-printing-selector.js",
    "assets/js/deck-appearance.js",
    "assets/js/deck-health.js",
    "assets/js/deck-identity.js",
    "assets/js/deck-quality.js",
    "assets/js/comparisons.js",
    "assets/js/printing-identifier.js",
    "assets/js/deck-client.js",
    "assets/js/deck-data.js",
    "assets/js/deck-generator.js",
    "assets/js/deck-store.js",
    "assets/js/deck-studio.js",
    "assets/js/scryfall-client.js",
    "assets/js/guide-catalogue.js",
    "assets/js/scoutboard.js",
    "assets/js/printing-presentation.js",
}


def updates():
    files = STAGE["publishable_files"](ROOT)
    hashes = {asset: sha256(files[asset]).hexdigest()[:STAGE["HASH_LENGTH"]] for asset in ASSETS}
    for name, raw_bytes in files.items():
        if not name.endswith(".html"):
            continue
        html = raw_bytes.decode("utf-8")
        changes = []
        for start, end, extensions in STAGE["AssetReferences"](html).references:
            current = html[start:end]
            asset, _ = STAGE["local_asset"](current, extensions, name, ROOT, files) or (None, None)
            if asset in hashes:
                versioned = STAGE["version_url"](current, hashes[asset])
                if versioned != current:
                    changes.append((start, end, versioned))
        if changes:
            for start, end, versioned in reversed(changes):
                html = html[:start] + versioned + html[end:]
            yield ROOT / name, html


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    modified = []
    for page, html in updates():
        modified.append(page.relative_to(ROOT).as_posix())
        if not args.check:
            page.write_bytes(html.encode("utf-8"))
    if args.check and modified:
        parser.exit(1, "Stale presentation versions in " + ", ".join(modified) + "\n")
    print(f"Presentation versions {'verified' if args.check else 'updated'} ({len(modified)} files changed).")


if __name__ == "__main__":
    main()
