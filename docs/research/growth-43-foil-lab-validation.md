# Growth 4.3 Foil Laboratory validation

The release starts from DEVELOPMENT `11a8dea49a14b3ee49f2f71b844e2950eaaf06c7`. Main was `2ae4a22f20296ec51667e7cc29e60fd27175e3ed`. The clean sitemap adds only `/foil-lab/` at 2026-12-03. Publisher, SEO and catalogue tests still verify unique exact routes and the previous per-page dates. The homepage, protected guides, ownership file, analytics configuration and both shared renderer files remain byte-identical. [Implementation and release checks](growth-43-foil-lab.md)

## Test and visual evidence

| Gate | Result |
| --- | --- |
| Technical | **Pass.** The dependency-free runner recorded 1,357 JavaScript cases with zero failures, plus Python and static checks. Seven permanent Lab cases cover canonical source, reproducible assets, identities, evidence, shared presets and performance boundaries. Chromium verified all 14 presets, malformed share state, motion, keyboard, touch, exact handoffs, clipboard success and fallback, reduced motion, provider configuration and artwork recovery. |
| Visual | **Pass in the staged Chromium review.** Desktop, mobile and landscape images, nine entry widths and sequential motion were opened and reviewed. Portrait visitors can adjust the light beside the cards or expand them. Labels retain the finish and verification context when only a plain preview is available. Both supported hero cards stay on the rounded shared face. |
| Educational | **Pass for the reviewed scope.** Eighteen entries teach exact identification and separate appearance, printing, frame and level of evidence. Three principal pairs share an illustration, and the Rhystic Study control shares one record and two supported finishes. The HTML and primary exact links remain usable with JavaScript disabled. |
| Physical | Publisher documentation supports individual claims about treatment names and features. The Lab’s models remain illustrative. Exact optical calibration and footage reuse permission remain open. |
| Owner | Staged visual approval and the requested exact-printing footage remain pending. |
| Production | An authorised release and public HTTP/cache and Google canonical checks remain pending. Chromium was the available local engine. Real touch hardware, Firefox and Safari/WebKit remain unverified. |

The outbound validator recorded 86 public HTML pages, 75 guides, 802 static exact links and 10 weekly identities. Nineteen static links belong to the Lab. Guided WHO #836 and unguided UNF #487 restored their exact UUIDs and foil finish in separate browser handoffs. The stage keeps the existing pricing, Search, Deck Studio and Card of the Week behaviours. Seasonality was checked separately. Consent retained a single settings button, and optional providers remained off. The asset contract recorded 43 cold JS/CSS server requests, zero warm requests and zero asset 404s across seven staged routes.

## Matched performance

Growth 4.2 has no public Lab route. The control uses the same Lab markup, dimensions, stylesheet, two exact Sol Ring images and released renderer files. It leaves the two card hosts on the renderer’s independent idle cycles. The candidate uses the synchronized Lab controller. Chromium 154.0.8037.57 captured 100 consecutive frames after decode at 390 × 844 and 1366 × 768. The initial runs were under concurrent regression load and had high tails in both modes. Three isolated alternating repeats per width are reported below.

| Width | Released p50 | Lab p50 | Released p95 | Lab p95 | Released p99 | Lab p99 |
| --- | --- | --- | --- | --- | --- | --- |
| 390 | 16.7 ms | 16.7 ms | 16.7–16.8 ms | 16.7 ms | 16.8 ms | 16.7–16.8 ms |
| 1366 | 16.7 ms | 16.7 ms | 16.7–16.8 ms | 16.7–16.8 ms | 16.8 ms | 16.8 ms |

Each isolated window recorded zero long tasks, zero layouts and zero layout shift. The Lab did 101–102 style recalculations per window against 100–103 in the released control. Candidate JS heap snapshots were roughly 2.8–2.9 MB and control snapshots were 2.9–3.0 MB. They describe allocation at one point, with no long-visit memory conclusion. A batch of six rapid changes took 7–11 ms of local synchronous work and left only the current two hosts. The default loaded six first-party CSS/JS references, two artwork requests and no catalogue API request. Browser lifecycle coverage checked that input freezes offscreen and when hidden, stops on navigation and can be reconstructed on return. The timings describe this synthetic Chromium run. Field performance remains pending.
