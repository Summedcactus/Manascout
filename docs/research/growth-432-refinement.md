# Growth 4.3.2 foil comparison review

## Released baseline

`main` was `ce0f9eedd0b347021ece0769da7126b2f8c676af`. `DEVELOPMENT` was `a8254fc165a74c52178003dd830ab1519728e9e0`. They shared tree `a8bdaea78eb7b2a85fb6045e5ad2f679b090bcd9`. DEVELOPMENT had no unique commits and fast-forwarded to the released main ancestry.

The released code recognised the Cosmic name but excluded it from the animated registry and lacked its CSS profile. Its card-face reflection stayed flat across five fixed-geometry light positions. The Confetti directory used the first preset containing the Confetti example. That preset paired it with Halo on a different card. The original fragments were also easy to miss against the artwork. The released renders showed the intended profiles for the other original presets. The selection contracts now check both candidate slots before replacing the current pair, and the artwork retry requests a fresh copy of the approved scan.

## Exact comparisons

The [authoring catalogue](../../data/foil-lab.json) assigns each treatment a deliberate `preferredComparison`. The generator checks that the preferred pair contains its intended example, each physical finish is supported, exact printing and finish combinations are unique, and same-art pairs have verified matching language, Oracle identity and illustration. The browser checks both specimen payloads against the shared renderer and exact internal handoff before updating the cards, controls or share state.

All 14 shipped preset URLs remain available. The 17 reviewed pairings below use the same viewing and lighting inputs on both faces. A same-scan control additionally isolates the optics of nine pairs at 390px and 1366px.

| Preset | Left | Right |
| --- | --- | --- |
| `surge` | Traditional | Surge |
| `galaxy` | Traditional | Galaxy |
| `fracture` | Traditional | Fracture |
| `nonfoil` | Traditional | Nonfoil on the same Rhystic Study record |
| `confetti` | Traditional | Confetti on the matching Rhystic Study illustration and frame |
| `etched` | Traditional | Etched |
| `halo-confetti` | Halo | Confetti |
| `textured-raised` | Textured | Raised, plain preview |
| `gold` | Traditional | Gleaming Gold |
| `facet` | Traditional | Facet |
| `step` | Traditional | Step-and-Compleat, symbol artwork omitted |
| `mana` | Traditional | Mana, plain preview |
| `cosmic` | Traditional | Cosmic |
| `double-rainbow` | Traditional | Double Rainbow |
| `neon` | Traditional | Neon Ink, plain preview |
| `confetti-galaxy` | Confetti | Galaxy |
| `fracture-facet` | Fracture | Facet |

Rhystic Study WOT #71 (`e6a06aad-6073-465b-89d0-8c4ae4307aff`) and WOT #91 (`8f7f8d7a-e5ad-4c03-8ab3-e9af9c2927b7`) share Fuzichoco's illustration, English language and the same catalogue frame attributes. Both views select the physical `foil` finish. The exact #91 catalogue treatment drives the angular fragment layer. [Wizards Enchanting Tales catalogue](https://magic.wizards.com/en/products/wilds-of-eldraine) · [Wizards collecting guide](https://magic.wizards.com/en/news/feature/collecting-wilds-of-eldraine)

The Soul Stone SPM #242 (`2c3df372-09d5-42fb-9357-3f97745e07c4`) is the English Cosmic Foil example. Its own renderer profile uses narrow interference bands with cool offset highlights under the light. The surface is clipped to the card face. Cosmic Spider-Man SPM #271 still resolves to Traditional Foil. [Wizards Spider-Man collecting guide](https://magic.wizards.com/en/news/feature/collecting-marvels-spider-man) · [CGC printing identification](https://www.cgccards.com/news/article/14921/mtg-soul-stones/)

## Visual results and evidence limits

| Finish | Observed card-face response |
| --- | --- |
| Nonfoil | Neutral physical card lighting without spectral film |
| Traditional Foil | Broad smooth spectral wash |
| Etched Foil | Restrained metallic grain and directional highlights |
| Surge Foil | Separate diagonal bands that brighten at different angles |
| Galaxy Foil | Sparse round points fixed to the face |
| Halo Foil | Offset curved highlight and diffuse colour |
| Confetti Foil | Angular fragments fixed to the face, brightening in a moving pool of light |
| Textured Foil | Fine directional texture with restrained depth highlights |
| Gleaming Gold Foil | Warm metallic reflection over the printed artwork |
| Fracture Foil | Narrow irregular seams and uneven reflective patches |
| Facet Foil | Wider planes with separate light responses |
| Double Rainbow Foil | Offset overlapping spectral sweeps |
| Step-and-Compleat Foil | Broad light sweep. The symbol laminate remains unmodelled |
| Cosmic Foil | Narrow overlapping bands and shifting, cooler highlights |

The visual review used actual Chromium frames at 0, 1, 2, 4 and 6 seconds of a common lighting sweep with fixed geometry. In the central scan region Cosmic moved from zero changing pixels on the released render to 63.3% desktop and 61.4% mobile at the one-second sample using an 8-level RGB noise floor. A separate automatic idle run with the card geometry held fixed showed the same moving highlight during actual elapsed time on both viewports. These figures diagnose raster change. All foil responses remain illustrative and lack physical measurement of film geometry or reflectance.

The first revised review led to larger Confetti fragments, brighter sparse Galaxy points and a clearer separation between Fracture seams and Facet planes. The second review checked those differences at card size on mobile and laptop. The directory uses concise summaries and native disclosures for the identification lesson, catalogue and publisher links. It shows three columns on desktop, two where space allows and one at the smallest widths. Fine viewing controls and printing evidence remain available on demand. The shared styles tighten archive and guide spacing, align the active navigation indicator across surfaces and retain underlined research citations. The underlying guide HTML differs only in first-party asset fingerprints. The existing CTR observation window through 11 December 2026 still applies and navigation, density and link styling are potential post-click confounds.

Publisher sources confirm Mana Foil's five-symbol overlay, Raised Foil's selective relief and Neon Ink's distinct printed colour. Exact foil mask or optical evidence remains insufficient for representative animations of those three. Each keeps a labelled plain preview. Rainbow Foil remains an unverified standalone catalogue mapping. Step-and-Compleat keeps a separately labelled sweep while the pattern remains unmodelled. [Foundations](https://magic.wizards.com/en/news/feature/collecting-foundations) · [Bloomburrow](https://magic.wizards.com/en/news/feature/collecting-bloomburrow) · [Kamigawa](https://magic.wizards.com/en/news/feature/collecting-kamigawa-neon-dynasty-2022-01-27)

## Release review

Staging retains 75 permanent guides, 82 sitemap URLs, 86 public HTML pages, 802 static exact-printing links and ten weekly identities. The sitemap is byte-identical to the release baseline. The deterministic staging check found 139 publishable files and 43 versioned assets. Cold Chromium requested 43 local JS/CSS files across seven routes. Repeated navigation made zero server JS/CSS requests, with zero asset 404s.

The local HTTP verifier confirmed the bytes and content types of all 14 release entries both with the authored references and in the deterministic stage. The authored release fingerprint is `062849c77cfbe229f53bd6a246e403564c29c7a5ac32b7f1f6d874046d061479`. The staged fingerprint is `990ee3b18e5032619bb89b5eb5e9af9c12f5e9f40b5f731bd40cb401b0a48635`. The full dependency-free runner passed 1,359 JavaScript cases and the static validators.

The 21 staged Chromium suites passed, including every Lab preset and available directory action, all 75 guide journeys, Search and comparison restoration, Deck Studio, consent, seasonal rendering and expiry. The two previous weekly artwork defects were exercised with the catalogue blocked. The face still painted a moving reflection when its image had already decoded and when the original scan first failed and was retried. The historical Phase 4 generator covered 157 checks over 21 journeys. Historical Phase 1 still waits for live autocomplete in this environment, and Phases 2, 3 and 5 still expect the retired visible `.detail-grid`. Those failures also occurred on the previous release. The current product contracts cover those paths separately.

Review the approved staged comparison at portrait mobile and laptop size, including the matching-art Confetti pair, Cosmic, expanded evidence and the Smaug COTW. The responsive checks cover 320, 360, 390, 430, 768, 1024, 1280, 1366, 1440 and 1920px plus landscape mobile. Owner visual approval and live production verification remain pending. After the authorised manual release, run `python scripts/verify-collector-release.py --base-url https://manascout.co.uk` from the approved checkout and follow with cold and warm browser checks. Public HTTPS was blocked during development.
