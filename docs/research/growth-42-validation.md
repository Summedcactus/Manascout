# Growth 4.2 validation and performance

The released comparator was DEVELOPMENT `9ad1afca623e3246df08841f72b05d995866cbcb`, with main still at `2ae4a22f20296ec51667e7cc29e60fd27175e3ed`. The staged site is byte-derived from branch-published HTML and deterministic asset hashes. The source-level validator recorded **75 guides, 81 sitemap URLs, 85 public HTML pages, 783 exact static links, 536 printing identities and 10 weekly identities**. All protected guide differences were shared asset versions only. Homepage changes are confined to the material presentation and asset versions. Sitemap dates, editorial metadata, experiment timing and disabled providers are unchanged.

## Acceptance

| Gate | Status |
| --- | --- |
| Technical | The local suite passed 1,350 JavaScript cases with zero failures, plus static and Python checks. The browser sweep exercised all 75 guides and covered shared exact state, navigation, rendering, comparison, Deck Studio, archive, keyboard and pointer/touch. |
| Staged visual | Reviewed historical and current captures, opposing material lighting, sequential idle and return frames and reduced-motion stills in Chromium. Responsive checks included 320, 390, 768, 1024, 1280, 1366, 1440 and 1920px, plus landscape 844 × 390 touch. Reflections remain clipped in the shared face. Native vertical scrolling was observed. The pinch gesture is allowed by policy, although the headless zoom attempt did not change the viewport scale. |
| Physical | Exact optical calibration remains pending. The ledger records the scope of publisher and catalogue evidence and the desired footage. |
| Owner | Review of rendered materials and calibrated footage is pending. |
| Public production | Pending an authorised manual deployment. Chromium was available locally. Native Firefox, WebKit/Safari and real-device zoom and compositor behaviour were not available in this environment. |

The asset contract recorded **41 cold JS/CSS requests, zero warm server requests and zero asset 404s** across six visited routes. The existing 41 versioned assets are unchanged in count. The two shared assets and two homepage-only assets received new content fingerprints. The winter checks matched December behaviour and January expiry separately from card rendering.

## Performance method

The synthetic frame tests used Chromium 154, deterministic responses, December London time, cold navigation and 100 consecutive `requestAnimationFrame` samples once each selected surface was decoded and in view. Layout shifts use non-input entries. CDP provides layout count, style recalculations, document nodes and JS heap snapshots. Concurrent runs intentionally establish a noisy shared-host range, while narrow repeats isolate the issues that appeared near the tails. Field Core Web Vitals and native GPU use were not measured.

| Surface | Width | Baseline p95, two passes | Candidate p95, two passes | Baseline p99 | Candidate p99 |
| --- | ---: | --- | --- | --- | --- |
| Smaug | 390 | 17–18 ms | 17–34 ms | 18–23 ms | 18–37 ms |
| Smaug | 1366 | 31–42 ms | 36–44 ms | 46–47 ms | 46–48 ms |
| Exact Search | 390 | 17–37 ms | 18–29 ms | 21–46 ms | 22–45 ms |
| Exact Search | 1366 | 18–19 ms | 41–47 ms | 31–34 ms | 52–60 ms |
| Two-card comparison | 390 | 17–44 ms | 18–40 ms | 20–48 ms | 19–47 ms |
| Two-card comparison | 1366 | 38–48 ms | 41–46 ms | 45–49 ms | 49–51 ms |
| Deck Studio exact preview | 390 | 17–43 ms | 17–33 ms | 21–46 ms | 20–43 ms |
| Deck Studio exact preview | 1366 | 17–46 ms | 36–37 ms | 19–63 ms | 46–53 ms |

All first-pass medians were 16 ms. The foil sweep produces additional style recalculation on visible foil, especially on mobile where the old light was still. No repeated measurement of card geometry was introduced by this sweep. The paired samples had up to eight full layouts in the measured windows, with layouts chiefly associated with live content mounting. There were a few long tasks across the busy desktop navigation samples. The matched desktop Search fixture is nonfoil, and both builds recorded zero active reflections there.

### Isolated desktop repeats

After the other local test jobs ended, three alternating released/candidate repeats at 1366 × 768 did not reproduce the high Search tail on the candidate. The sample counted four layouts on each exact Search run and two on each Smaug run. Candidate Smaug had 52–53 style recalculations in the window versus 8–9 on the released build, consistent with continuously moving visible light. The three isolated candidate runs for each route had zero long tasks during the measurement window.

| Surface | Released p95 | Candidate p95 | Released p99 | Candidate p99 |
| --- | --- | --- | --- | --- |
| Exact Search | 17–18 ms | 17–19 ms | 20–88 ms | 27–31 ms |
| Smaug | 18 ms | 18–19 ms | 21–47 ms | 21–38 ms |

The isolated medians remained 16 ms. Whole-page JS heap snapshots were about 4.0–4.2 MB for candidate Search and 3.9–4.0 MB for candidate Smaug. The released ranges were about 4.0 MB and 3.7–4.0 MB respectively. These snapshots describe allocation at capture time and cannot establish retention across a long visit. Uncompressed shared presentation assets grew from 46,350 to 60,941 bytes combined. The locally compressed equivalents grew from 12,993 to 17,318 bytes. No extra file requests accompany this change. [Release acceptance and manual checks](growth-42-physical-renderer.md)
