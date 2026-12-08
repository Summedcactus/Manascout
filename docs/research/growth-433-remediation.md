# Growth 4.3.3 product remediation

## Released baseline

Fetched `main` at `6b3752733cf1f1851cb794538426037d7632fea2` and `DEVELOPMENT` at `423423b5b68bc37201bc8078e7195b07798e87d8`. They shared tree `4b0f4d751526d4740fa2ade44c289c309ed6fdee`. DEVELOPMENT had no unique commits and fast-forwarded by one release merge commit.

| What the visitor saw | Confirmed cause | Correction |
| --- | --- | --- |
| Pale mobile edges with no snow | Gutter measurement yielded 6–8px on many phones and hid any lane below 10px. The mobile CSS still painted a pale rail. Chromium measured both lanes hidden at 390px. | Dark root paint and two dedicated mobile background lanes under foreground content, with inward fade, sparse flakes and moving blue-grey mist. No layout width is reserved for the lanes. |
| Seasonal appearance missing from three products | Atmosphere initialisation targeted only home, archive and guides. | Use the same paint and seasonal clock for Lab, Deck Studio and Original MTG Printings. Those three return to their standard appearance at expiry. Utilities remain outside the seasonal scope. |
| The displayed light differed from the controls | The 30 FPS controller moved the cards and only updated the range inputs on pause or manual input. | The same rounded pose drives both the cards and sliders. A manual input freezes the current pose, Reset centres all axes, and Resume eases from that pose. Numeric readouts are visual and the native ranges expose their own values. Fixed readout widths keep surrounding controls steady as values gain digits. |
| Treatment handoff could open the wrong pair | The selected-card link used a handwritten map of treatment anchors. Bare hashes always loaded the default Sol Ring pair. | Generate handoffs from the Lab catalogue. Exact comparison links carry the supported preset. Legacy hash entry selects its preferred pair. In-page directory jumps retain the current pair. |
| Mobile selector below both cards | Comparison selection lived in the secondary controls panel. | Comparison, Pause and Reset are now above the cards. Mobile light scrub and optional larger cards stay alongside the specimens. The advanced axes and sharing controls remain available. The cold layout reserves the toolbar footprint while the script loads. |
| Offscreen fallback never started | Without IntersectionObserver, the visibility flag never changed. | The fallback measures the stage on scroll and resize, one queued frame at a time. Offscreen, pagehide, hidden tab and reduced-motion paths stop the sweep. |
| Expanding evidence moved nearby tiles sideways | Open entries spanned every grid column. | Native disclosure expands within its column and preserves the ordering and horizontal position of nearby tiles. |
| The same foil could resolve differently | A legacy `surface()` resolver knew fewer treatments and fell back to Traditional on conflicts. | `material()` defines the profile and label. `surface()` returns that profile for compatibility. COTW uses the same resolver, so the environment or card name never supplies a treatment. |

## Exact materials

All 17 preset URLs and 18 directory entries remain. Their authoritative records and controls are in [the Lab catalogue](../../data/foil-lab.json). Traditional retains a broad sweep, Surge holds diagonal bands, Galaxy holds points, Confetti holds angular fragments, Etched has restrained metallic grain, Halo has a displaced arc, Textured has directional grain, Fracture has irregular seams, Facet has separate planes, Cosmic has narrow interference bands, Double Rainbow has two offset spectra, Gleaming Gold has a warm metallic highlight, and Nonfoil has no foil overlay.

Mana Foil uses five distinct schematic markers lit at fixed positions. Step-and-Compleat shows a stationary ring-and-stroke motif under the moving light. The patterns indicate the documented material structure. Exact placement, orientation, coverage and reflectivity on FDN #381 and Phyrexian ONE #418 remain unverified. The renderer excludes schematic material from approved coverage masks. [Foundations collecting guide](https://magic.wizards.com/en/news/feature/collecting-foundations) · [Phyrexia collecting guide](https://magic.wizards.com/en/news/feature/collecting-phyrexia-all-will-be-one)

Raised Foil BLB #353 remains a labelled plain preview while the relief area is unverified. The Neon Ink SPG #17a preview retains the printed colour and documents the missing optical mask. Independent Rainbow Foil remains an educational entry pending a verified printing. Explicit Rainbow metadata retains its name and shows an unavailable optical preview. [Bloomburrow collecting guide](https://magic.wizards.com/en/news/feature/collecting-bloomburrow) · [Ixalan collecting guide](https://magic.wizards.com/en/news/feature/collecting-the-lost-caverns-of-ixalan) · [Exact evidence ledger](collector-evidence-v1.json)

Week 010 remains Smaug the Magnificent HOB #249, Gleaming Gold Foil. The guide text, canonicals and sitemap are preserved. Protected search experiment pages received only shared presentation and asset fingerprint updates. No traffic outcome was measured.

## Candidate validation

The 390px released archive had no snow paint. In the candidate the parent background remains dark, the snow is visible on both sides and later captures locate flakes at different heights. Browser verification separates the snow paint from the background mist. The 390px Lab review also found that a two-row selector pushed the cards too far down, so the final layout places its three main controls on one row at ordinary phone widths. Both card faces fit in the first 390 × 844 viewport. Expanded directory entries retain their neighbours' positions in the row.

Rendered checks ran at 320, 360, 390, 430, 768, 1024, 1280, 1366, 1440 and 1920px, plus 844 × 390 landscape in Chromium. The touch gesture reached 2.98× page zoom. Fixed-geometry sequences cover each preset at five illumination positions, and same-scan controls isolate optical differences at 390 and 1366px. Chromium also exercised already decoded Smaug artwork and failed artwork with an explicit retry while catalogue access was blocked.

The dependency-free suite passed 1,359 JavaScript cases and the static validators. The legacy smoke checks now wait for the selected specimen, table and current error states. The catalogue fixture covers autocomplete, an exact synthetic language variant and set lookup. Historical comparison checks use the named Save and export control and verify exact failure identity inside Technical details. Search analytics assertions check the current bounded enums for intent and result band.

The source and deterministic stage each passed the 14-entry HTTP verifier. Source SHA-256 `d73c982e47f3978aa97c35b482af8bc3d83fa2ad4f4133f49495ce3336b79d0b`. Stage SHA-256 `22cd00f63aa61ada8abbeaaed63bde3f7bdcca93e014cea137ea3bf2483b991c`. The stage contains 139 files and 43 versioned assets. Chromium made 43 cold and zero warm JS/CSS server requests across seven routes, with zero asset 404s. The inventory remains 75 guides, 82 sitemap URLs, 86 public HTML pages, 802 exact links and ten weekly identities. Public HTTP verification and native device testing remain open.

All 21 staged Chromium suites and the separate standard edge-mist check passed. The Phase 1–5 historical smoke runs passed 71, 28, 44, 157 and 197 checks respectively. The current weather checks also revalidated live expiry across restored tabs in two time zones.

In two isolated 100-frame samples per build and viewport, the Lab had a 16 ms median frame interval at 390 and 1366px. The 95th percentile ranged from 19 to 20 ms for both builds. The cold layout diagnostic exposed a 0.042 shift when the new toolbar appeared. Reserving its space reduced the final laptop Lab samples to 0.0073, with zero measured shift during the settled sweep. The archive showed variable startup shifts as its existing sections rendered in both builds. Archive and weekly animation samples had the same 16 ms median and zero measured shift while settled. These are Chromium measurements on a shared machine.

## Manual production acceptance

1. After the authorised release, verify that the Pages build identifies the approved revision. Run `python scripts/verify-collector-release.py --base-url https://manascout.co.uk` from the approved checkout. Compare actual bytes, content types, cache and the source manifest. Check a fresh visit and a returning visit.
2. Open home, Card Guides, a guide, Lab, Deck Studio and Original MTG Printings on a real phone and at laptop width. During December, watch one complete short sample of snow and mist. Scroll the listings, try normal browser zoom, and open and dismiss CookieYes. Check that the visual layers stay below the controls.
3. Open the Confetti and Cosmic selections, watch the highlights with the cards still, and use Pause, both axes, Reset and Resume. Follow a selected foil from Search or a guide into the matching comparison. Reload a shared comparison and inspect its exact printing. Check keyboard focus and Back.
4. Inspect Smaug with a warm image cache and an unavailable catalogue. Check that its exact artwork, highlight and links are present. Verify reduced motion, the January boundary and next-load restoration. Owner approval and public production acceptance are separate from the locally served artifact.
