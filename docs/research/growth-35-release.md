# Growth 3.5 outbound navigation and release checks

**Public production acceptance is pending.** This document describes the consolidated DEVELOPMENT candidate. The branch started at `e109bf1461217defb26e6f811ce6c45892d02aeb`, six commits ahead of the unchanged released main `1ac49fb79c875b56cb41e7313d56fddffc0c1ebd`. [Growth 3.4 navigation audit](growth-34-navigation.md) · [Growth 3.4 quality checks](growth-34-release-acceptance.md)

## Purchase configuration

Cardmarket’s catalogue product shortcut and generic card-name search were removed from runtime Search and guide results. Sixteen static purchase links were removed from individual guides. Twenty-one guides changed in total through link removal or corrections to outdated retail notes. Existing internal inspection actions and adjacent sources were retained.

Magic Madhouse and Chaos Cards remain disabled. On 2 December 2026, the web index exposed public UK catalogue listings for Magic singles and, for Magic Madhouse, its search page and a product record. Direct requests to both stores stopped at a proxy 403. The available evidence did not verify a current card-name search result and its final URL or redirect behaviour in a visitor session. Listing evidence establishes catalogue presence. Stock, exact physical fit, live delivery and affiliate approval remain unverified. [Magic Madhouse search page](https://magicmadhouse.co.uk/search.php) · [Magic Madhouse Unlimited listing](https://magicmadhouse.co.uk/magic-the-gathering-sol-ring-unlimited) · [Chaos Cards Magic singles](https://www.chaoscards.co.uk/shop/card-games/magic-the-gathering/singles-magic) · [Chaos Cards Fallout listing](https://www.chaoscards.co.uk/prod/singles-magic/sol-ring-borderlesssurge-foil-0887-fallout-magic-the-gathering-single-card)

Collector information presents a separate **Catalogue source** disclosure with an independently validated Scryfall link. **Purchase options** renders only when a verified retailer supplies a link. The current configuration renders no purchase section, merchant exit or retailer request. Ko-fi stays available under Support. Consent, advertising and analytics settings are unchanged. [Monetisation status](../monetisation-setup.md)

## Outbound inventory

| Occurrence type | Growth 3.4 candidate | Growth 3.5 candidate |
| --- | ---: | ---: |
| External HTML anchors, all pages | 893 | 877 |
| External HTML anchors, permanent guides | 868 | 852 |
| Cardmarket purchase anchors | 16 | 0 |
| Active runtime purchase templates | 2 | 0 |
| External artwork anchors | 0 | 0 |
| Other factual, official and attribution anchors | 870 | 870 |
| Support and mail actions | 7 | 7 |

Eight retained marketplace references sit inside the source sections of four guides. Face to Face Games supports printing identification for Jeweled Lotus CMR #319 nonfoil and foil and Mana Crypt SPG #17a, #17d and #17e neon ink treatments. CardTrader supports the signed Captain Jean-Luc Picard TRK #1701D, Mr. Spock TRK #353 scene and #1702 signed headliner. Their labels and sections identify them as evidence. Price and catalogue reference sites were reviewed in context and their research links were preserved. [Marketplace evidence ledger](growth-35-marketplace-evidence.json) · [Runtime inventory](growth-35-runtime-links.json)

Run `python tests/validate-navigation.py --inventory <output.json>` for per-anchor, per-host and per-page inventory. The core validator rejects purchase links to inactive or retired hosts, external artwork wrappers, merchant attributes and unreviewed links from the scoped marketplace domains. Existing browser contracts verify rendered links after selecting another printing, native keyboard activation of evidence and zero retailer or analytics requests in the release configuration.

The 75 permanent guides, 81 sitemap URLs, 85 public HTML pages, 783 static exact-printing links and 536 verified printing identities are preserved. Growth 3.4 internalised 653 actions and its exact-navigation code is retained. The protected experiment window remains 28 November to 11 December 2026. The One Ring, Sol Ring, Arcane Signet, Deflecting Swat, Demonic Tutor and Rhystic Study lost a purchase shortcut. Record that and the shared removal of runtime purchasing as potential experience confounds. Protected titles, descriptions, H1s and opening answers are unchanged.

## Owner verification after an authorised manual release

1. Record the approved DEVELOPMENT SHA and the deployed GitHub Pages SHA. Compare a fresh session and a returning session. In the Network panel record the updated fingerprints and response headers for `app.js` and `retailers.js`, alongside the unchanged presentation assets.
2. Enter a permanent guide directly. Open artwork and a collector number with the keyboard, choose another supported finish, then reload and use Back and Forward. Check the matched identity, language, visual finish, original currency price and labelled GBP estimate where available. Verify clean canonicals and the Search and Deck query-state robots behaviour.
3. Search by name and collector number. Compare two variants, share the comparison, open the selected printing in Deck Studio and return. Check that the comparison and finish are restored. Verify one unguided exact URL and one archived weekly foil.
4. Open **Catalogue source** and verify it reaches the selected Scryfall record. Verify one retained marketplace citation against its guide claim. Confirm there are zero purchase actions or retailer requests during ordinary exploration, including from the 16 former purchase-link locations. Review About, Privacy and Terms against the rendered behaviour.
5. Check December snowfall, fog and expiry at the London-time boundary. Verify CookieYes in a fresh and returning profile, including the footer settings control. Confirm analytics and ads remain disabled. [Seasonal visual review](growth-33-release-review.md) · [Visual acceptance standard](../visual-acceptance.md)

Live retailer search, programme approval, real consent behaviour and public asset delivery remain separate from the staged checks. Contact and support services retain their own external policies.
