"""Permanent collector navigation and release-fingerprint contracts."""
from pathlib import Path
import re
import runpy
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
RELEASE = runpy.run_path(str(ROOT / "scripts/verify-collector-release.py"))
STAGE = runpy.run_path(str(ROOT / "scripts/stage-asset-versions.py"))


class ReleaseContract(unittest.TestCase):
    def test_released_navigation_is_native_and_has_a_valid_destination(self):
        for public_path, body in STAGE["publishable_files"](ROOT).items():
            if not public_path.endswith("index.html"):
                continue
            with self.subTest(page=public_path):
                nav = RELEASE["Document"](body).primary
                self.assertEqual(list(nav)[:4], ["/", "/card/", "/foil-lab/", "/deck/"])
                self.assertTrue(all((ROOT / path.lstrip("/") / "index.html").is_file() for path in nav))
                if public_path.startswith("card/") and public_path != "card/index.html":
                    self.assertEqual(nav["/card/"], "location")
                self.assertEqual(nav["/foil-lab/"], "page" if public_path.startswith("foil-lab/") else None)

    def test_release_artifact_inventory_detects_stale_bytes_not_just_file_names(self):
        expected = RELEASE["inventory"](ROOT)
        with TemporaryDirectory() as directory:
            stage = Path(directory)
            files, _ = STAGE["prepare"](ROOT)
            for path, body in files.items():
                output = stage / path
                output.parent.mkdir(parents=True, exist_ok=True)
                output.write_bytes(body)
            actual = RELEASE["inventory"](stage)
            for name in actual:
                if not name.endswith("/"):
                    self.assertEqual(actual[name], expected[name], name)
            updated = stage / "assets/css/home.css"
            updated.write_bytes(updated.read_bytes() + b"\n/* stale */\n")
            with self.assertRaisesRegex(ValueError, "stale.*home.css"):
                RELEASE["inventory"](stage)

    def test_every_contextual_treatment_link_resolves_to_a_static_section(self):
        app = (ROOT / "assets/js/app.js").read_text()
        mapping = app.split("const labTreatment = Object.freeze({", 1)[1].split("});", 1)[0]
        targets = re.findall(r': "([a-z-]+)"', mapping)
        html = (ROOT / "foil-lab/index.html").read_bytes()
        self.assertGreater(len(targets), 12)
        self.assertTrue(set(targets) <= RELEASE["Document"](html).ids)


if __name__ == "__main__":
    unittest.main(verbosity=2)
