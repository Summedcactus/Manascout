# Growth 4.3.1 collector integration and visual remediation

## Release and root causes

The two fetched branches had the same tree `f39815a97e7bb641bcddfa572a7df5934de294b3`. DEVELOPMENT `2bbdf44afe6b065dd6bcfd6591b349179fde604f` was one commit behind main and had no unique commits. It fast-forwarded to `4fec099796bc3580a476d17149399697b3b986d8` before work. The Pages build checked out that main SHA and ran Jekyll 3.10 from the repository root. The build log listed the Lab, homepage, archive, CSS, JS, original imagery and sitemap in the artifact. The deploy job reported success and evaluated the custom-domain environment URL. The core-check job also passed. [Pages run](https://github.com/Summedcactus/Manascout/actions/runs/47097992170) · [Post-merge checks](https://github.com/Summedcactus/Manascout/actions/runs/47097993232)

The released homepage had neither a Lab feature nor a primary-nav link. The archive had a simple body link and no primary-nav link. These omissions existed in the release source. The proxy refused the custom domain with HTTP 403 for the HTTPS routes, the www host and the HTTP entry. Its refusal also blocked direct DNS-over-HTTPS and transfer of the Pages ZIP, though the Actions connector retrieved the build and deploy logs. Accordingly the public response body, redirect chain, cache headers and delivered bytes cannot be attested here. The repository points Pages to `manascout.co.uk` and registers no service worker. No Pages configuration changed. A successful prior deployment indicates which build was uploaded. It cannot establish the release served to a visitor. [Branch CNAME](../../CNAME)

The released asset versions were `4ba562db1de4a7d6` for home CSS, `7083544bbe226b5d` and `aa9e48515de65472` for shared presentation CSS/JS, `537e1ee31e0cde9c` for Scoutboard, and `b973380a7a733954` and `241179e617ad31cb` for Lab CSS/JS. These are source expectations. Public header or byte comparisons remain pending.

Chromium reproduced a separate COTW defect on the release tree. The exact 488px-wide Smaug image was decoded before the shared deferred renderer was installed and catalogue requests were blocked. Scoutboard's image flag became true while the shared face never became ready. Computed reflection was hidden and its clock paused. The first corrected build exposed a second layering defect. The weekly image had an explicit stacking level over the decorative layers, so they still painted behind it. A visible animation clock alone did not detect that problem. [Shared renderer](../../assets/js/printing-presentation.js) · [Weekly scene](../../assets/js/scoutboard.js)

## Corrections

- Search remains the first homepage action. An illustrated collector entry directly underneath opens the Lab. It uses two still reference thumbnails of the verified WHO Sol Ring pair. No new animation or third-party script runs for the homepage feature. The archive gives the Lab and Original MTG Printings their own resource entries outside the filtered directory. The shared primary-nav generator gives 85 eligible pages the same four native links and sets current-page or current-section state. Existing guide quick Search remains in the navigation. Contextual links in selected foil printings lead to the relevant directory section, and Original MTG Printings links directly to the directory. [Generator](../../scripts/sync-primary-navigation.py)
- The shared renderer now checks decoded cards on startup, insertion, source changes, recorded load/error and page restoration. The physical card clips the reflection and edge above its image. Weekly failure shows a retry for the existing image identity, and catalogue failure keeps the verified weekly card and exact links. The weekly scene continues pausing when offscreen, in Search, in hidden documents or under reduced motion. The shared pointer controller hands the card back to its idle phase when interaction ends.
- Week 010 stays Smaug the Magnificent HOB #249, English, Ted Nasmith, UUID `43c56e15-ba46-4a27-b9b0-55cde9f8c933`, Gleaming Gold Foil. The physical face has a short sweep with a bright champagne highlight against the warmer base reflection. Faster suspension and a separated shadow add depth. The effect remains clipped at the rounded card edge. Historic identities and the Cosmic Spider-Man environment remain as authored. The verification material follows the selected catalogue finish, independent of the scene. [Evidence ledger](collector-evidence-v1.json)
- The Lab retains its 14 exact comparisons and 18 directory entries. Greater spectral separation in Traditional, stronger stationary Surge bands under moving light and a directional lobe within Halo sharpen differences. Galaxy retains fixed points, Confetti fixed angular fragments, Etched fine metal grain, Textured a restrained directional texture, Fracture irregular seams and Facet distinct polygonal fragments. Nonfoil has no foil layer. Step-and-Compleat supplies an illustrative sweep with the documented but unreproduced symbol pattern explicitly described. The newly illustrated MH3 #383z Double Rainbow uses two offset spectra, scoped to the publisher-described variant. Physical spectrum geometry, relief and coverage remain uncalibrated. Mana, Raised, Cosmic and Neon Ink retain labelled plain previews. Independent Rainbow needs an exact verified reference. [MH3 publisher reference](https://magic.wizards.com/en/news/feature/collecting-modern-horizons-3) · [Reviewed Lab data](../../data/foil-lab.json)
- The protected CTR observation remains 28 November–11 December 2026. Titles, descriptions, H1s, opening answers, catalogue facts, canonical locations and editorial content were preserved. Record the manual release date as a confound for additional product navigation, the homepage feature and guide-to-Lab links. Analytics and advertising remain disabled.

## Read-only release check

Run these from the approved branch checkout. Use the source checkout for the current Pages branch publication, or point `--source` at the actual extracted Pages artifact if available. The deterministic staging tree provides a separate, locally served static publishing check. Its page-byte fingerprint differs because it also versions historical first-party assets.

```sh
python scripts/sync-primary-navigation.py --check
python scripts/sync-presentation-versions.py --check
python scripts/sync-foil-lab.py --check
python scripts/verify-collector-release.py
python scripts/stage-asset-versions.py build --output /tmp/manascout-collector-stage
python scripts/stage-asset-versions.py check --output /tmp/manascout-collector-stage
python -m http.server 8765 --bind 127.0.0.1 --directory /tmp/manascout-collector-stage
```

From a second terminal, run `python scripts/verify-collector-release.py --source /tmp/manascout-collector-stage --base-url http://127.0.0.1:8765`. The verifier derives a release fingerprint from the approved pages, selected asset bytes, sitemap and original visual assets. It checks status, content type, final URL, asset versions and bytes.

After the authorised manual branch release, run `python scripts/verify-collector-release.py --base-url https://manascout.co.uk` in an environment with public access. Confirm the approved commit in Pages, then open the public homepage at ordinary laptop and mobile widths. Enter the Lab through both homepage routes and Card Guides. Try the shared light and an exact printing handoff. Watch Smaug for several seconds, interact and let it resume, then repeat with reduced motion. Check cold and warm navigation, consent open and dismissed, and fresh artwork. Verify `www`, HTTP-to-HTTPS, slash canonicalisation and effective Robots headers. A release mismatch should be investigated using the returned URL, cache headers, expected fingerprint and actual SHA before changing any hosting settings.

## Physical evidence and outstanding approval

Capture the exact WHO #245/#836 pair for matching artwork, then material-specific examples under two directional lights and a fixed diffuse reference. HOB #249 needs neutral and warm light to separate the printed gold from its optical response. MH3 #383z needs its actual spacing and coverage established. FDN #381 needs motif placement, BLB #353 needs raking-light relief location, SPM #242 needs exact directional footage, SPG #17a needs ink/frame boundaries, and ONE #418 needs approved reproduction reference for the symbol scale and placement. Owner approval and public production acceptance follow manual release independently. [Physical standard](../physical-foil-standard.md)

## Browser evidence

The first review exposed that animation state and actual paint disagreed. The second review inspected baseline and corrected scenes at ordinary laptop and mobile sizes. The homepage candidate shows Search and the illustrated Lab action together at 1366 × 768. The archive entries remain distinct from the filters. The four primary destinations remain visible without horizontal page scrolling. The Lab keeps both printing labels, exact scans and the mobile light scrubber. The bright area on Traditional moves smoothly while the anchored Surge bands brighten in succession. Galaxy points, metallic Etched grain, the separate Double Rainbow lobes and the labelled plain Mana specimen were also reviewed. The normalized face crop showed no reflection beyond the rounded edge.

Smaug looks visibly suspended, and the champagne highlight moves on the face within one second in the desktop capture. In six matched frames at approximately 0, 1, 2, 4, 6 and 9 seconds, baseline Smaug showed 0% changed pixels across the fixed central region at both sizes. The corrected drawing changed approximately 80% at 1 second on desktop and 38% on mobile using an eight-level RGB difference. This isolates the material from pose, the pointer and the surrounding mist. Those percentages describe the recorded frames. The Lab comparison also showed earlier Surge movement at 1366 px, with 32.4% of the sampled region changing by 2 seconds on the corrected build versus 18.0% in the baseline. The paired images and authored labels support visual acceptance. Physical foil calibration remains open.

The permanent Chromium discovery suite follows actual links and checks the exact selected result, native keyboard entry, Back, pause, reset, copy, the original-printings resource, a Deck Studio handoff and the archive's filtered and no-JavaScript states. It covers 320, 360, 390, 430, 768, 844 × 390 landscape, 1024, 1280, 1366, 1440 and 1920. The weekly cases include a delayed renderer with early-decoded artwork, no API, initially unavailable artwork, explicit retry, pointer release, offscreen pause and reduced motion. The native-cache journey restores the same exact Galaxy example and lets the light slider work after reload. Where live art is blocked, its retry remains available. In a separate command the current Scryfall Smaug response was HTTP 200 and matched all selected identity attributes. The direct exact art URL also returned image/jpeg. The browser replay with unmocked external URL access was incomplete because external requests were rejected; the staged reference fixture and the public delivery evidence are reported separately.

The source main sections, title, H1, descriptions and canonicals were byte-compared for all 75 permanent guides. The standing validation recorded 86 public HTML pages under its convention, 82 sitemap URLs, 802 static exact links, ten weekly identities, 899 outward citations or service anchors, zero outward artwork links and zero purchase actions. The asset-browser contract measured 43 cold JS/CSS requests, zero warm server requests and zero asset 404s across seven routes. The verified served candidate contained 139 staging files and 43 versioned assets. Its static publishing fingerprint is `9526ddf5e2a45cedfcfcf9baba8c242db2745b1d653dc44571104e083967ca95`. The intended authored-source fingerprint is `0d90199f951bff76ae9593df8718ec8f194065222441f23c6d59f4c5987963a2`.

### Synthetic frame performance

Chromium 154 at 390 and 1366px recorded 100 frame intervals per sample on the homepage, weekly card, Lab, guide, exact Search, comparison and Deck Studio. The first parallel run was noisy under the two-CPU environment, with the mobile Lab candidate median briefly at 32.5 ms. Two focused alternating repeats returned a 16 ms median for both builds on all four weekly and Lab combinations. The mobile Lab still showed a wider upper frame-time tail. Its two focused candidate samples had zero long tasks, zero measured layouts and zero layout shift. Six preset changes in the measured desktop browser runs took 18–24 ms on the candidate versus 58–70 ms on the baseline. No extra JS or CSS request was introduced on the measured routes. The homepage adds two still scan requests and the Lab continues using zero live catalogue requests for the reviewed examples.

| Surface | Width | Released p95 / p99 | Corrected p95 / p99 |
| --- | ---: | --- | --- |
| Card of the Week | 390 | 45–50 / 47–66 ms | 49–50 / 58–70 ms |
| Card of the Week | 1366 | 47 / 50–56 ms | 46–48 / 50 ms |
| Lab | 390 | 18–37 / 19–45 ms | 21–46 / 50–57 ms |
| Lab | 1366 | 46–54 / 59–65 ms | 49–53 / 52–62 ms |

The established browser checks also verified offscreen and hidden-tab suspension, native touch scrolling, reduced motion and retirement of old preview hosts. Frame times and layout-shift values are synthetic. Native Safari and actual mobile GPU behaviour require owner review.

### Regression scope

The current browser suites exercised the stage with fixture art and catalogue data. The coverage included the full 75-guide sweep, all 14 Lab presets, Search, comparison sharing, archive, Deck Studio, consent, seasonal expiry, atmosphere and historical weekly materials. The previous browser test for Original MTG Printings now locates the accessible resource inside the new archive section. Its keyboard journey, pattern and provider checks remain. The edge-mist wall-clock check exceeded its 3.6-second tolerance while several Chromium suites ran concurrently. The dedicated rerun passed all four widths at 2.96–3.21 seconds. The recovered warm preview check verified that blocked live artwork keeps both its verified selection and a working retry. Older optional browser phases 1, 2, 3 and 5 were run on both builds. Phase 1 timed out waiting for live autocomplete in both, and Phases 2, 3 and 5 timed out on the same retired visibility expectation for `.detail-grid`. Their current contract replacements passed. Phase 4 passed 157 checks across 21 generator journeys. Phase 6 source and Phase 6.1 browser suites passed.

| Gate | Candidate status |
| --- | --- |
| Technical | Current dependency-free and browser contracts, including the restored weekly failure paths. Historical and live-network limitations are detailed above. |
| Integration | Homepage primary navigation, illustrated entry, Card Guides resource, useful guide treatment links and the exact Deck Studio handoff tested. |
| Visual | Baseline and corrected views and sequences reviewed on laptop and mobile in Chromium. Smaug's highlight is visibly moving and clipped. |
| Physical evidence | The distinction between illustrative lighting and physical calibration is documented. Actual calibration remains pending. |
| Publishing artifact | The production-equivalent static artifact matched all expected HTTP statuses, content types and fingerprints locally. |
| Owner | Pending review and approval. |
| Public production | Pending authorised manual release and a public smoke check. |
