# Growth 3.3 release review

## What the released build shows

The owner could see all 75 guides and reported that the released December effect was practically invisible. GitHub Pages run [46674314121](https://github.com/Summedcactus/Manascout/actions/runs/46674314121) checked out `41188b2b83b477125d09aebd26b0eee211a4c8ae`, ran its built-in Jekyll build with the repository root as source, uploaded `github-pages`, and deployed successfully before this work. The local stage utility does not run in that workflow.

The downloadable deployed-build artifact matches the commit bytes for the homepage, archive, two sampled guides and both presentation assets. Released CSS SHA-256 was `710397788fe8d3d6ea493953997bafeff01e9ba0f851263b3b2a569d44380411`; JS was `716cabe6e393282496fa16a31ee1b04f5c3e89b1d61c9c96d5759c1f5d6130f1`. The archive stylesheet URL omitted a historical token that other templates had. All inspected URLs resolved to the same asset by path. Nothing in these artifacts proves what a particular CDN edge or user cache served.

Chromium rendered that artifact using the normal 1 December clock. It set `data-winter` on home, archive and Gifts Given with no uncaught error in those checks. The fixed decorative layer stacked at zero behind content. The four-pixel lane was measured at 1024, 1280 and 1366px, even when a laptop layout had more than 100 clear pixels on each side. The small flakes fell across 240px over 37–46 seconds and the paint itself was muted. An intentionally retained *hidden* consent-shaped element without the provider's expected hiding class made the old selector suppress all snow. This establishes the CSS failure mode. It does not establish whether a live CookieYes installation produced that precise retained node.

Direct production connections returned the environment proxy’s CONNECT 403. The public crawler returned inconsistent older archive content and could not retrieve the relevant JS. Live HTTP/cache response headers, direct hostname redirects, active browser consoles, actual CookieYes DOM states and production screenshots remain unverified. Production acceptance is pending, including any remaining CDN or stale-client-cache hypothesis.

## Correction

- Winter maintains the four ordinary mist motions. The winter-only colours are cooler and brighter with graduated edges; an edge wash maintains a silver hint as the animated mist fades. Standard colours and motion are restored outside the one-time December 2026 window.
- Measured foreground and header bounds determine two clipped snowfall lanes. Width changes and header changes refit the lanes through ResizeObserver. The CSS clips the two layers per edge, with sizes from less than one pixel to nearly two pixels in radius, staggered 14- and 21-second fall cycles and slight lateral drift. At 1366 × 768 the unexpanded home and archive use about 111px per side. A page widened for Search can narrow its lanes. Phones with less than ten usable pixels show mist only.
- Atmosphere is decorative, aria-hidden and pointer-transparent. The snow is behind and outside foreground content. Removing the global CookieYes selector leaves the provider to display and layer its own controls. Seasonal code reads no cookie choice. Consent-shaped fixtures cover first visit, necessary only, reject all, accept all, custom, reopened and reclosed preferences, returning and cleared site data. Provider-off tests are separate from simulated grants/withdrawals and do not represent live CookieYes verification.
- The archive gains a compact Happy Holidays spotlight. Gifts Given, Snow Mercy and Stocking Tiger are verified English silver-bordered paper foils with no sanctioned Constructed legality including Commander. Each uses an exact reference image, the latter two open exact external catalogue records, and Gifts Given links to its permanent guide. The archive feature hides with winter expiry, using the same date boundary and override. The permanent guide count and all sitemap dates remain unchanged. [Holiday evidence](growth-33-holiday-promos.json)
- The two presentation assets use the identical content hash in source-published and staged HTML. `python scripts/sync-presentation-versions.py --check` runs in the existing core runner. All other asset URLs, hosting configuration and Pages workflow are preserved. Source and staged paths are still distinct validation environments.

## Visual review

Reviewed full laptop renders of the released build and release candidate. The original laptop frame shows nearly flat black outer edges. The candidate’s silver banks and individual white flakes register at normal viewing size. The middle of the home hero retains its contrast and the search box stays clear. At 390px the softer frosted edges frame the archive controls, with the scrollable filter row retaining its prior behaviour. The holiday panel is readable and the thumbnails align with their exact labels. On narrow screens the winter effect relies on frost rather than flakes crossing interactive content.

The full-viewport package also contains motion, reduced-motion and January frames for home, archive, Sol Ring, Gifts Given and the remediated Black Lotus guide, plus Deck Studio and the Original MTG Printings reference. The accompanying browser suite checks painted clusters inside the measured lanes and clean foreground during reduced motion, checks movement in sequential laptop frames, and covers the timed expiry, returning navigation and simulated persisted `pageshow`. A simulated persisted event exercises the restoration handler. A real production back-forward cache restoration requires owner verification on the live host.

## Visitor journeys and preserved material

| Surface | Checks and scope |
| --- | --- |
| Homepage and Search | One search bar and the same placeholder; name, exact printing/number and artist fixtures, pending cancellation, loading and error recovery, history, result selection, responsive tables and comparison remain in their existing contracts. Fog and snow do not receive input. |
| Card of the Week | Smaug remains Week 10, HOB #249, UUID `43c56e15-ba46-4a27-b9b0-55cde9f8c933`, Gleaming Gold. The existing physical-surface checks verify reflection clipping and angle response. Week 007 still selects Ulamog MH3 #383 in foil. |
| Legacy COTW test | The previous timeout on both Growth 3.2 and its baseline was the assumption that Cosmic Spider-Man was always active. The test now uses the historical HTML fixture for that journey, current shared reflection and printing hooks, and modelled Analytics consent. A separate pass against the actual homepage confirms current Smaug and its exact surface. The archived journey still exercises touch, keyboard, foiling, the bounded commander action, persistence, analytics privacy and a network-failure path. |
| Guides and comparisons | The seven Growth 3.1 guides and twelve Growth 3.2 comparisons retain their headings, sources, artwork and exact preview links. Guide editorial bodies, canonicals and metadata are unchanged from Growth 3.2. Reviewed first-printing, serialized, foil, alternate-name, artwork checklist and rules-led coverage through the existing and targeted browser contracts. |
| Deck Studio | Generation, import/export, persistence, presets, exact handoffs, foil selection, mobile filters and keyboard behaviour remain covered. Deck Studio has no seasonal DOM or spotlight. |
| Original MTG Printings | Static resource, archive discoverability and canonical preserved. The reference has no seasonal DOM or spotlight. |

The final 75-guide manifest, archive membership and structured listing agree. The expected 81 canonical sitemap URLs and 85 public HTML files are unchanged. Static guide content is useful without JavaScript. Existing noindex query-state handling, user bookmarks, robots directives and host routing are preserved. The separate GSC connector’s aggregate submitted count cannot establish how many URLs Google indexed. Live alternate hosts, HTTP-to-HTTPS behaviour and robots headers are owner checks when the current environment cannot access production.

## CTR and US measurement

The authorised Web report’s latest finalised date is **29 November**. Rechecking 28 November–1 December returned 376 impressions and four clicks for 28 November and 349 impressions and three clicks for 29 November. Later rows remain outside finalised reporting. The 3–29 November baseline remains **4,437 impressions, 48 clicks, 1.08% CTR**. US **1,805 impressions, 17 clicks, 0.94% CTR, position 6.86**. UK **758 impressions, 10 clicks, 1.32% CTR, position 17.08**. Desktop **1,707 impressions, 14 clicks, 0.82% CTR**. Mobile **2,702 impressions, 34 clicks, 1.26% CTR**. The prior high-opportunity set's roughly 0.41% combined CTR uses a selected set of guides. [Page, country, device and observed queries](growth-32-gsc.json)

After release, record the UTC production deployment time and the point when the new CSS/JS hashes first appear publicly. Compare completed periods of matching lengths and distinguish these rows.

| Report | Breakdowns and metrics |
| --- | --- |
| Sitewide | Web impressions, clicks, CTR and average position for equal-length periods. |
| Country and device | US and UK separately; desktop and mobile separately; include counts and average position before interpreting CTR shifts. |
| Individual guides | Canonical-by-canonical baseline and follow-up for the new seven and the twelve remediations. Record first observed impressions and any URL Inspection result. Separate the four snippet edits from the eight editorial-only edits. |
| Query cohorts | Separate exposed card-name, exact edition, artwork and treatment queries. Mark new phrases as hypotheses until actually observed. Retain suppressed-query and small-sample limitations. |
| Protected CTR experiment | Preserve the 28 November–11 December window. Wait for finalised data, then use the original controls separately. |

Seasonal styling, archive spotlight/enhanced discovery, earlier catalogue expansion and shared asset URL changes can affect traffic and engagement. Preserve UK defaults and report US evidence independently. The homepage, nine protected guides and their metadata were preserved apart from the two shared presentation URLs. No result from this phase establishes increased CTR.

## Owner release and external settings

1. Review the green DEVELOPMENT check, the local staged visual package and this assessment. Open and merge the PR manually when ready.
2. After the authorised Pages release, open the live homepage, archive, and a representative guide in the owner’s usual browser profile, then in a fresh private profile. Record the first December frame and another after several seconds. Try the initial cookie banner, Reject All, Necessary Only, custom preferences, closing and reopening preferences, and a returning visit. Verify the controls remain on top and visible snowfall remains outside them.
3. In each profile inspect Network for the HTML and both `printing-presentation` assets, and record the loaded URLs, response status, body hash, `Cache-Control`, `ETag` and `Age` where present. Compare warm navigation and a fresh request. In Console record the browser clock and seasonal state with `new Date().toISOString()` and `document.querySelector('.ms-edge-atmosphere')?.hasAttribute('data-winter')`. Check weekday or UTC timezone assumptions only against the stated Europe/London boundary. Compare console errors and rendered asset hashes with the approved candidate.
4. In Search Console choose the verified HTTPS property. Use **Sitemaps**, submit `sitemap.xml` if the existing exact submission is absent or needs a manual resubmission, and confirm the fetch status. Use **URL Inspection** to review the [grouped plain-text URLs](growth-33-url-inspection.txt), including indexed and live views and Google-selected canonicals. Successful sitemap fetch and source indexability alone do not establish indexed coverage.
5. Keep GA4 and Infolinks disabled for this release. Growth 4 requires an owner-approved GA4 property and web-stream ID, privacy and consent review, and live affirmative consent, withdrawal, GPC, DNT and duplicate-initialisation verification before activation. Infolinks needs confirmed account and domain approval for the existing publisher/site pair, owner review of route restrictions, consent and the existing ads.txt arrangement, and a separate real-network check before any activation. Integration readiness proves neither account approval nor revenue. Ko-fi, retailers, credentials, ad inventory and external settings remain unchanged.

[Visual acceptance standard](../visual-acceptance.md) · [Growth 3.2 individual decisions](growth-32-remediation.md)
