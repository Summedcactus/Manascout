# Visual acceptance

## Separate acceptance gates

| Stage | Evidence required |
| --- | --- |
| Technical | Established regression suite and targeted contracts, keyboard and scrolling checks, reduced motion, no horizontal overflow, correct layout boundaries and provider-off network evidence. |
| Integration | A visitor can discover and use the feature by starting at the homepage and following native links. Inspect mobile, keyboard and relevant no-JavaScript entry. |
| Visual | A reviewer opens representative full-viewport images and animation from the actual site. Record what they see on every affected surface, what they would accept and any differences that require revision. Keep state, scroll and viewport comparable. |
| Physical evidence | Document the exact source record and physical evidence and label any digitally illustrated characteristics. |
| Publishing artifact | Inspect the content and fingerprints in the candidate artifact. Compare its served bytes with the approved artifact. |
| Owner | The owner explicitly accepts the rendered candidate. The owner retains manual release control. |
| Production | After an authorised release, inspect live HTTP responses, exact loaded asset fingerprints, console, content state and visual output on ordinary and fresh sessions. Compare both sessions with the approved release candidate. |

A generated screenshot is an artifact. Visual acceptance needs a review of its content. When animation is part of the requirement, use frames several seconds apart or a recording. A running animation can paint very little or remain concealed. Inspect it through the cycle at normal scale, with typical site data and with a fresh visit. A local staged render or build artifact supports release review. Public delivery needs a live visit.

## Review surfaces

| Surface | What to look at |
| --- | --- |
| Atmosphere and snowfall | Recognisable effect within several seconds. Natural luminance and motion through the cycle. Check that the decorative layer is behind content and clipped to measured space, while navigation, contrast, controls and consent remain usable. Test reduced motion and the automatic return to the standard appearance. |
| Card of the Week and specialist foils | Confirm configured card, exact UUID, artwork, finish label and handoffs. Reflection stays on the physical card surface while it tilts and returns to rest. Artwork remains readable. Verify the reduced-motion state and a fixture for any historical card the change affects. |
| Homepage Search | One search entry. Check names, set/collector number and artist intent. Look at loading, exact printing and finish selection, result controls, Back and clear states. |
| Guides and comparisons | Static opening remains useful. Read the comparison captions and verify exact previews, focus, artwork crops and long labels. Compare the foil treatment with its reference identity. Preserve the editorial distinctions and the canonical route. |
| Deck Studio | Review selected art and finish, mobile navigation and filters, stable layout during generation, export and import controls and persistence after reload. Try native keyboard actions. |
| Mobile navigation and consent | Scroll with touch, open and close search or preferences, check visible focus and touch target sizes. Horizontal motion is confined to purpose-built list or table surfaces. Test the real consent interface after release. |

Use widths **320, 390, 768, 1024, 1280, 1366, 1440 and 1920px** for affected full-page releases. Include a 1366 × 768 laptop viewport and portrait mobile heights. Record browser, fixture, timezone, reduced-motion preference, starting state and shots or clips. Use cold and warm navigation where cache or activation matters. A measured region can support acceptance when it demonstrates meaningful size, contrast and safe placement. Pair that measurement with the reviewed full viewport. Report physical foil limitations, third-party access failures and any unverified devices or environments.

## Publishing and cache checks

For the shared presentation and navigation assets, run `python scripts/sync-presentation-versions.py` after editing. It replaces the historical query chains for the managed assets with the same `v=<content hash>` used by the staging tool. Run its check and the staging verification. Other assets continue to follow the existing publishing process. Confirm the approved branch revision in the Pages job, then compare the deployed files with the approved hashes from a fresh page load. Verify the warm load separately. Record the actual HTTP status, source URL, asset response headers and any console errors before signing off production.


Run `python scripts/verify-collector-release.py` against the reviewed source checkout. Run it against a served publishing artifact with `--source <artifact-directory> --base-url <local-origin>`. After the manual branch release, use the approved checkout and run `python scripts/verify-collector-release.py --base-url https://manascout.co.uk`. It checks the expected HTML and asset bytes, canonical entry points, content types and sitemap. Follow it with a browser visit to test actual interaction, the cache and consent. [Collector release notes](research/growth-431-remediation.md)
