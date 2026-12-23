# GBP pricing

ManaScout displays catalogue estimates for the exact printing, language and physical finish. These are neither sale records nor stock or delivered prices from UK shops. The catalogue does not supply a reliable price timestamp. A rate date describes the FX observation only.

## Source and calculation

- The read-only Scryfall transport returns [card objects](https://scryfall.com/docs/api/cards). Preserve the UUID, collector number, language, finish and unconverted source fields. Do not derive a price from a different printing or use a nonfoil value for a foil. Specialist foils use the foil field of their own printing. Etched uses only etched fields.
- The shared pricing functions in `assets/js/printing-presentation.js` first accept a positive GBP reference for that finish if supplied. No native GBP feed was present in the Scryfall records checked. Otherwise prefer a valid EUR reference and matching GBP rate, then USD and its own GBP rate. No merchant or guide page is scraped.
- Multiply the source amount once by pounds per unit. Rank on the unrounded amount. Sum quantities before display rounding in Deck Studio. Use `Intl.NumberFormat("en-GB", {style: "currency", currency: "GBP"})` and mark estimates with `Est.`. Positive sub-penny amounts display as `Est. <£0.01`. Unknown amounts display as `Price unavailable` and cannot satisfy a budget.
- Comparison CSV is for display. Comparison and deck JSON backups keep original source values so a reload cannot convert an estimate a second time. Cached comparison data is labelled. Older EUR-only deck records remain readable.
- [Frankfurter v2](https://frankfurter.dev/) supplies daily central-bank reference rates through [EUR to GBP](https://api.frankfurter.dev/v2/rate/EUR/GBP) and [USD to GBP](https://api.frankfurter.dev/v2/rate/USD/GBP). This uses no key or paid plan. The two requests run independently with a three-second timeout each. A failed pair does not invalidate the other.
- Check on demand after one hour, coalesce in-flight requests per pair, and wait one minute before retrying failures on the page. Cache only the base, quote, positive rate, observation date and retrieval timestamp in memory and, when available, browser local storage under `manascout.fx.v1.<base>`. No card identifiers are sent to Frankfurter. A failed refresh retains the last valid observation for less than seven days from 00:00 UTC on the rate date, allowing for weekends and holidays. Reject future dates, older replacements, invalid pairs and malformed responses. Re-fetching the same observation cannot extend its expiry.

## Incident and coverage

Both branches had identical trees at main `74ba38d` and DEVELOPMENT `9644416`. GBP conversion appeared in `39269d7` on 7 September 2026. By `a696267` on 18 October the table could fall back to foreign amounts on rate failure. Comparisons exported source currencies in `636511f` on 12 November. On 23 November at 15:53:37 UTC, `b0e3620` replaced the GBP-first table renderer with unconditional source formatting and used that formatter for selected cards and comparisons. PR #80 merged at 16:15:43 UTC. The exact public deployment time is unknown. Conversion survived for ranking and highlights, with a 750 ms snapshot cutoff. The Printing Identifier reused the source formatter in `db694fd`. Deck budgets had a separate EUR-only rate lookup.

The explorer supplies homepage results, exact search tables, guide pages, selected details, sorting and highlights. The other renderers are the comparison panel and CSV, Printing Identifier and Deck Studio generation summary. The weekly feature, Foil Lab, collector answers, archive and editorial pages link into those paths where applicable. They do not have independent current monetary values. No standalone collection valuation, separate Foil of the Week, service worker or structured price offers were found. No currency selector, tracking or retailer changes are part of this release.

## Verification

Run `python tests/run-deck-studio.py` for the repository suite. The tests include source validation, distinct treatments, mixed currencies, cache expiry, failure, persistence, rounding, CSV and static offer checks. Browser regression scripts include `tests/browser-release-quality.py`, `tests/browser-printing-identifier.py` and `tests/browser-editorial-acquisition.py`. Use a locally served checkout and the scripts’ artwork fixture arguments. Run `python scripts/sync-presentation-versions.py` after editing the price consumers to refresh HTML asset hashes.

Local Chromium verification on 16 December 2026 used recorded Scryfall responses and same-day Frankfurter quotes of 0.83732 GBP per EUR and 0.77935 GBP per USD. These observations are examples only. They are never loaded by the site.

| English printing | Finish | Source used | Display |
| --- | --- | ---: | ---: |
| The One Ring LTR #246 | Nonfoil | €107.80 | Est. £90.26 |
| The One Ring LTR #246 | Traditional foil | €123.17 | Est. £103.13 |
| Black Lotus LEA #232 | Nonfoil | €33,768.47 | Est. £28,275.02 |
| Sol Ring WHO #245 | Traditional foil | €3.31 | Est. £2.77 |
| Sol Ring WHO #836 | Surge foil | €7.75 | Est. £6.49 |
| Deflecting Swat CMM #532 | Etched foil | $135.09 | Est. £105.28 |
| Smaug the Magnificent HOB #249 | Gleaming Gold foil | €300.00 | Est. £251.20 |
| Doctor Doom MSH #394 | Traditional foil | €146.14 | Est. £122.37 |

Smaug HOB #249 also had a USD reference of $24,500.00. The large discrepancy illustrates why catalogue estimates cannot verify the value of a particular scarce copy. The same EUR-first rule applies across the site. Production requires a separate check after an authorised release.

## 23 December 2026 update

[Replay of 70 exact finish observations](research/december-pricing.md) · [Raw reference fields](research/december-references.json)

The first GBP value still drives numerical ranking, budgets and quantity totals. Direct GBP takes priority. Otherwise EUR is preferred for consistency with existing comparisons, then USD. When both conversions exist and their absolute gap reaches £5 and 30% of the smaller amount, the display and comparison CSV show both sterling estimates. These thresholds are editorial choices to suppress tiny differences. Neither reference represents a UK offer. For especially divergent headliners, ask for recent completed sales of the same language, finish, condition and edition before assigning a value. Do not infer a premium from another card.

The browser keeps retrieval times in memory only. Existing saved records carry no trusted retrieval time. The shared transport bypasses browser HTTP caching for catalogue reads. Active views register their exact records and repaint callbacks. A visible minute check and visibility and pageshow events recheck expired records, with a 24-hour threshold. Browser suspension or timer throttling can delay execution. Saved decks and comparisons use their existing record checks first. Refresh Prices makes new paced collection requests for unique UUIDs, up to 75 per POST, and rechecks exchange rates subject to failure backoff. A five-second button cooldown follows completion. The service may still return unchanged or stale data. Missing responses retain the previous reference with a warning. A successful response missing the price for that finish makes it unavailable. FX observations keep their separate expiry. Neither viewing nor refreshing edits the saved deck composition. Backups are snapshots, not durable price histories. Opening one rechecks the records.

No paid feed, price scraping or automated retailer requests were added. Scryfall supplies catalogue references, not a verified UK inventory feed. The reviewed retailer configuration supplies links only. No authorised native GBP API with free ongoing access, exact language, condition, stock and finish coverage was established. Keep Cardmarket purchasing disabled. Before importing a feed, obtain written reuse terms, attribution, API limits, free access duration and evidence of UUID or SKU mapping and price timestamps.
