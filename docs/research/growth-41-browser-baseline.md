# Growth 4.1 browser and performance baseline

Measured 3 December 2026 using Chromium 154.0.8037.57 on the deterministic local staged build, `Europe/London` seasonal context and deterministic Scryfall and artwork responses. The new evidence module is unreferenced. The released ancestry and candidate produced identical fingerprints for the 41 referenced shared assets. The extra staged file is the unreferenced evidence module. The measurements below describe a shared cloud host with no throttle. Use the same browser, viewports, fixtures, focus and starting state for later comparisons and repeat any outlier in isolation. [Visual acceptance procedure](../visual-acceptance.md)

## Rendering and navigation

Frame times sample `requestAnimationFrame` deltas for about 1.2 seconds once the relevant feature is visible. Each route is measured at 390 × 844 in a Chromium mobile/touch context and 1366 × 768 on desktop. Layout-shift sums are synthetic observer readings excluding entries flagged as recent input. They include product readiness and any scripted movement from the measurement setup, and do not represent field CLS. Asset counts reflect first-party JS and CSS requested by that navigation.

| Surface | p50, mobile / desktop | p95, mobile / desktop | Layout-shift sum, mobile / desktop | JS/CSS assets |
| --- | --- | --- | --- | --- |
| Homepage | 16 / 16 ms | 23 / 40 ms | 0 / .0119 | 16 |
| Active Smaug weekly section | 16 / 16 ms | 26 / 43 ms | 0 / 0 | 16 |
| Homepage exact Sol Ring Search | 16 / 16 ms | 32 / 33 ms | 0 / .078 | 16 |
| Sol Ring guide and explorer | 16 / 16 ms | 18 / 36 ms | 0 / .774 | 17 |
| Two exact Spock printings in comparison | 16 / 16 ms | 23 / 34 ms | 0 / .0646 | 16 |
| Deck Studio exact preview | 16 / 16 ms | 20 / 17 ms | .0001 / .0386 | 27 |

A desktop Sol Ring trace reproduced about .065 of non-input shift both with and without a scripted scroll. The live table appeared about 2.5–2.9 seconds after navigation and the guide main expanded from about 1,121 to 1,320 pixels. The existing stylesheet widens the main element when the table becomes visible. The earlier .774 run remains an unexplained outlier. Treat the reproducible width change as a separate baseline constraint when evaluating future renderer work.

Across six representative routes Chromium recorded **41 cold server JS/CSS requests, zero warm server JS/CSS requests and zero asset 404s**. The checked routes were home, archive, Heroic Intervention, Sol Ring, original printings and Deck Studio, with comparison exercised on the staged flow. The responsive printing suite also covered 320, 360, 390, 430, 768, 820, 1024, 1280, 1440 and 1920 pixels. The historical and current comparisons used 390 and 1366 to cover the portrait and laptop cases. [Asset regression](../../tests/browser-asset-version-contract.py) · [Printing regression](../../tests/browser-phase10.py)

## Weekly-card replay and visual review

- Historical Weeks 1–3 and the current Search presentation were rendered with identical catalogue artwork per comparison, the released presentation CSS at each ref, and normalized start/interaction states. Historical visual reference captures include idle and pointer angle. The old scenes are not identical compositions and the preview is larger than the historical weekly examples. The restored-design target is the controllable lighting and depth, with current legibility and responsive layout.
- Reviewed mobile and desktop renderings show Thassa’s stronger local blue response, Rhystic Study’s broad blue sweep and Wildfire’s warm light outside a nonfoil card. Current shared Search has more restrained neutral contrast. The first Thassa archive layout squeezes the companion article on mobile, which makes it unsuitable as a layout template. Current Smaug retains readable artwork and title, a distinctly gold product frame, a dark independent environment and usable guide and deck links. Its printed stock optics remain unmeasured.
- All sampled weekly scenes reached a 16 ms median. Historical p95 ranged from 17–33 ms and the same printings in present Search were 17–35 ms. The separately captured Smaug stage was 17 ms on mobile and 30 ms on desktop, with a 17 ms reduced-motion desktop capture. Higher p95 values in the broader surface run reflect measuring at different points of readiness. There was no horizontal overflow or uncaught page error in the representative candidate run.
- Chromium emulation verified native touch press/drag/release and vertical scrolling around the physical card. The established archive and navigation suites exercised keyboard activation and focus. Reduced motion disabled dynamic card and stage activity. Moving the stage out of the viewport paused its animation, and the shared card’s offscreen state paused its idle effects. [Detailed historical findings](growth-41-foil-history.md) · [Touch and motion regression](../../tests/browser-phase101.py)

## Acceptance boundaries

| Decision | Status and evidence |
| --- | --- |
| Technical | Static and Chromium tests establish the unchanged product behaviour and content-version baseline. Exact restoration, comparison, seasonal behaviour and Deck Studio were exercised locally with deterministic data. |
| Visual | Representative staged desktop and mobile replays reviewed. Frame pairs verify observable scene differences under the recorded inputs. No intentional runtime visual change. Real-device iOS Safari and refresh-rate variation remain unmeasured. |
| Physical reference | Pending. Browser captures and static card scans cannot validate reflective appearance. Match exact print, language and finish with reviewable footage before approving a treatment. [Physical reference workflow](../physical-foil-standard.md) |
| Public production | Pending. The environment returned an access-proxy HTTP 403 for this origin. An authorised release needs live HTTP, loaded fingerprints, cold/warm and consent checks. Google’s selected canonical needs authorised URL Inspection separately. |

For Growth 4.2, repeat the same interaction and offscreen cases, check full cards remain legible across the motion cycle, and investigate any persistent increase in frame-time tails, layout shifts or asset work with a matched replay. Compare the decorative stage separately from the exact physical surface. Keep reduced motion and touch scrolling inside the acceptance criteria.
