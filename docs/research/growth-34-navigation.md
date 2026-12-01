# Growth 3.4 internal navigation

The baseline was released main `1ac49fb79c875b56cb41e7313d56fddffc0c1ebd`. DEVELOPMENT started at `31666e571f2f6ce454db79028b06b96f1d210889`, one commit behind with an identical tree and no unique commits. The fast-forward incorporated the release ancestry without creating a merge commit.

## Audit results

| Static occurrence | Before | After |
| --- | ---: | ---: |
| All public pages, external links | 1,534 | 893 |
| Permanent guides, external links | 1,509 | 868 |
| Permanent guides, direct Scryfall links | 507 | 210 |
| Permanent guides, external artwork links | 74 | 0 |
| Permanent guides, external links opening in the same tab | 1,349 | 708 |
| Sitewide, external artwork links | 76 | 0 |

An HTML parser counted `a[href]` instances, including repeated anchors on a page. It excluded canonical metadata, citations only in structured data, API requests, image asset requests and scripts. The 85-page convention excludes the separate Google ownership-verification file. Context distinguishes a CardTrader research record from a purchase link and a printing table from a source bibliography. Dynamic destinations are recorded separately because the chosen card, access to providers and current browser state affect which anchors exist. Source links retain their previous tab behaviour.

**653 visitor actions were internalised.** This includes 650 exact inspection links and three named Sliver discovery links whose original destinations specified no edition. Of the 653, 641 were in permanent guides, ten in Original MTG Printings and two in the archive spotlight. The last two surfaces retained their evidence as labelled links beside the inspection area. That accounts for the difference between 653 reroutes and the net reduction of 641 external anchors. Another 59 static fallback links now explicitly label their retained catalogue source.

The machine-readable report includes domain and purpose counts and separate entries for every guide, including removed destinations. The deliverable includes parseable before and after occurrence inventories with page, line, position, label, context, tab behaviour, artwork, action and any exact identity. Run-time templates and format choices are listed separately. No first-party link was left awaiting an exact UUID. Independent reachability of all retained third-party pages is outside the verified scope. [Per-guide and aggregate report](growth-34-link-audit.json) · [Dynamic navigation inventory](growth-34-runtime-links.json)

## Exact-printing contract

- `ManaScoutURLState` checks the printing UUID and the supported finish tokens and resolves card names to the generated guide registry. Supported multi-face names also match by the first face. A guided example uses `/card/sol-ring/?printing=<uuid>&finish=nonfoil#card-details`. An unguided example uses `/?q=Snow+Mercy&printing=<uuid>&finish=foil#card-details`. Exact printed names on alternate-name cards remain connected to their canonical Oracle identity. The UUID retains set, collector number, language and treatment together. Those attributes are not editable URL aliases.
- Every migrated static link is a real anchor. For unmodified same-path clicks, the shared explorer pushes the exact URL and selects its printing in the current document. Modified clicks and cross-page links use native navigation. Reload and history restore read the same UUID and finish. The explorer rejects unavailable or mismatched exact records and leaves a retry action at the retained URL.
- Legacy guide reference artwork is refreshed with the same internal exact link when its live image changes. The independent, separately labelled citation may follow the selected record after a validated Scryfall URL check. Search displays catalogue evidence separately from merchant destinations. Static source lists, attribution, official and commercial references retain their roles.
- Comparison inspect, copy and CSV exact links use the same builder. Cross-route inspection carries the active comparison through the existing shared fragment. Same-route inspection preserves the open comparison in the current document. CSV provenance remains explicit. Deck Studio opens inspection in a separate tab with the exact preview finish, so the working deck stays open.
- All ten weekly records have an exact identity and supported starting finish. Weeks 1–6 and Cynette gained verified fallback state for immediate use when the API is offline. For editions with multiple finishes, the earlier archive convention chose foil when available. This does not establish that a particular photographed copy was foil. Smaug Week 10, Cosmic Spider-Man Week 009 and Ulamog Week 007 retain their existing configurations and specialist presentation.
- The ledger contains 536 verified catalogue records backing 783 static HTML links and the weekly configurations. A paper catalogue result and matching set, collector number and language are required. Existing exact controls or explicitly described finishes take precedence. If multiple finishes are valid and the text does not specify one, a supported starting finish is selected. Verified hard cases include Quenya Sol Ring LTC #408z, The One Ring LTR #0, Japanese Traveling Chocobo FIN #551, Phyrexian Sheoldred DMU #369, and the art and collector-number suffixes already in the guides. [Exact record ledger](growth-34-printings.json)

## Editorial and release boundaries

There are 75 permanent guides, 81 sitemap URLs and 85 public HTML pages. The catalogue, sitemap bytes, Google ownership token, canonical URLs, provider consent, retailer configuration, all styles and winter presentation assets are unchanged. The published script URLs for changed navigation code carry an updated content fingerprint. The staged build independently verified its asset paths. The ten Original MTG Printings selections preserve their context and exact catalogue sources, including the selected Eternal Masters foil used as the Force of Will look-alike. The winter spotlight still expires with the existing London boundary.

The eight CTR guides and the home and Rhystic Study controls retain their head metadata, H1s, opening answers and substantive copy. The protection test checks the pre-change content with only link markup and the two reviewed navigation labels normalised, and separately checks full approved markup. The observation window remains 28 November–11 December 2026. Internal destinations in the protected guides, new exact reference links from Original MTG Printings to Sol Ring and Arcane Signet, and exact Rhystic Study access in the weekly archive are navigation confounds. No CTR lift is claimed.

Growth 3.5 can review real merchant availability, terminology and conversion paths after separate retailer approvals. Before making such changes, validate an independent sample of retained evidence links and provider terms from a browser with wider public access. No retailer programme, affiliate parameters, commercial analytics or ad provider were activated. No PR or deployment is part of this phase.
