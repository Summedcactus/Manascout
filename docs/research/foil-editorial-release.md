# Foil Lab collector guides

Reviewed on 14 December 2026. The 18-entry directory covers the same materials and uses the same 17 comparison presets. The comparison remains above guide discovery. The new introduction and all article content ship in the initial HTML. Native links join the directory, articles, card guides and exact printings.

## Editorial scope

Twelve guides have standalone pages. Traditional, Etched, Surge, Galaxy, Confetti, Textured, Step-and-Compleat, Gleaming Gold, Fracture, Cosmic, Double Rainbow and Neon Ink each answer a distinct identification or purchase question. Nonfoil remains the matched control in the hub and Traditional guide. Halo, Facet, Mana, Raised and standalone Rainbow retain concise identification help in the hub. Stronger physical evidence would support a longer account of those treatments.

Owner-supplied Surge observations apply to the copies the owner handled. The Ulamog article uses the owner’s existing preference for ordinary borderless #383. Instructions for checking other foils use exact specimens, seller-photo checks, and comparisons that identify where the artwork or frame changes. Raised and Neon Ink retain plain scans. Mana and Step-and-Compleat retain schematic motifs. Standalone Rainbow has no verified reference. None of the previews has been calibrated for a physical copy.

The exact-record ledger preserves Scryfall UUID, language, available finishes, artist, collector number, illustration identity, scan provenance and selected finish. We reviewed 35 records on 9 December and re-fetched all 35 on 14 December. The UUIDs, language, Oracle and illustration identities, collector numbers, frames, finishes and scan URLs still matched. One record was evaluated and excluded as a standalone Rainbow example. The Phase 4.3 publisher ledger supplies product terminology and the limited-run estimates. The Wizards and public search endpoints could not be fetched in the review environment. Historical publisher statements remain identified as such. No physical photographs were commissioned or generated for this release. [Exact-record ledger](foil-editorial/exact-printings.json) · [Publisher and evidence ledger](collector-evidence-v1.json) · [Earlier foil research](growth-43-foil-lab-printings.md) · [Existing Ulamog editorial](growth-44-ulamog-editorial.md)

## Search evidence

The connected Search Console page report for 3–13 December recorded **60 impressions, 0 clicks** for the Foil Lab, with mean reported position 14.43. A separate query-and-page report for 15 November–13 December returned 29 disclosed rows containing “foil”. “Etched foil lotus petal” showed 2 impressions and 1 click for the card guide. “Smaug the magnificent mtg gold foil” showed 51 impressions and 0 clicks. “Traditional foil” showed 1 impression and 0 clicks for the Lab. These are distinct reporting dimensions and date filters. They cannot be combined into one visibility total. Query absence does not establish lack of demand. Live SERP, autocomplete, People Also Ask and physical-video verification were unavailable through the restricted outbound connection. Existing research records catalogue, publisher, marketplace and scanner workflows. ManaScout’s distinct proposition is a short identification decision, a matched or clearly differentiated visual pair, and a direct handoff to the exact printing. [Existing competitive review](growth-41-search-intelligence.md#competing-resources) · [Growth 4.4 search evidence](growth-44-editorial-acquisition.md)

Retain the recorded Growth 4.4 observations. This release adds contextual treatment links on Sol Ring, Rhystic Study and Mana Crypt among the previously monitored pages. Record those three as navigation changes when comparing segments after release. Their titles, descriptions, H1s and previous editorial remain intact. The six other amended card guides are Lotus Petal, Ulamog, the Defiler, Smaug the Magnificent, Sheoldred, the Apocalypse, Ancient Tomb and Doubling Season. The new pages enter the existing sitemap under the clean Foil Lab directory. After a manual release and indexing confirmation, compare equivalent periods for page and query clicks and impressions. Maintain separate Web and Image views. Public launch and acquisition measurements are pending.

## Maintaining the candidate

The treatment manifest selects the standalone routes and the concise notes for directory-only treatments. The Foil Lab treatment data supplies the authoritative preset and the existing rendering layer supplies the finish name. The editorial manuscripts and printing ledger supply the article body and exact sources. The generator emits ordinary HTML and maintains its sitemap block. No catalogue API calls or additional foil renderer are used by the article pages. Private editorial notes and drafts are held outside the publishable tree.

Run the existing staging and fingerprint scripts before an authorised manual release. [Treatment manifest](../../data/foil-editorial.json) · [Article generator](../../scripts/sync-foil-editorial.py) · [Visual acceptance standard](../visual-acceptance.md)

```sh
python scripts/sync-foil-lab.py --check
python scripts/sync-foil-editorial.py --check
python tests/run-deck-studio.py
python scripts/stage-asset-versions.py build --output /tmp/manascout-foil-review
python scripts/stage-asset-versions.py check --output /tmp/manascout-foil-review
python scripts/verify-collector-release.py --source /tmp/manascout-foil-review
```
