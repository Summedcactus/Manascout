# Commander construction review

## Method

The evidence package includes `matrix-config.json`, `matrix.cjs`, `matrix-data/`, `verified/`, `deck-review.py` and `deck-review.csv`. Run the two scripts from the repository root with Node and Python, without the recording switch. The matrix supplements the repository's compressed replay with the recorded bodies for additional exact queries. It uses the production normaliser, eligibility checks, generator, final validation and refresh code. Collection responses are reconstructed from the specific requested UUIDs. They test reconciliation, without making a live collection POST. FX and the base replay were recorded 23 December. Extended searches were captured 24 December. The deck runs use a fixed clock, bracket 4 unless overridden, seed 412 and a fresh client per configuration.

Thirty-nine 100-card lists passed the separate checks for commander IDs and finishes, catalogue Commander legality, colour identity, singleton Oracle IDs outside basics and selected stock availability. The separate £1 scenario rejected the preserved commander before filling. All 3,900 copies had positive reference amounts in this sample after alternative basic recovery. Earlier unrestricted builds had as many as 35 unknown copies. Counts can change with future prices. The wider matrix uses a mix of catalogue dates and has no direct UK stock evidence.

The independent Python review reads the emitted cards. It checks budget totals using source fields and the recorded EUR and USD rates. The `engine_*` columns remain ManaScout's classifications. Separate text tests count observable abilities without running the classifier. For each deck 5,000 samples without replacement start from the library, excluding commanders. Turn estimates assume one draw each turn, including turn one. No mulligan, scry, tutors, sequencing, opponent interaction, tapped-land penalty or combat is modelled. A front-face land counts as one. A card seen in the first ten need not be castable. The samples measure access, not a win rate.

## Reproducing the incident

Select Griselbrand INR #485 nonfoil as commander, bracket 4, automatic Lifegain / Drain, Value / Midrange secondary, Heavy ramp and draw and £250. The original generator stopped at an unpriced representative Swamp. The revised run preserves UUID `9bc860fe-af9e-44d8-82e6-da0a24466378` and uses 34 nonfoil DMU #270 Swamps. The independent total is **£248.17** at full precision before display rounding. The same commander with a £100 cap and default priorities reached **£99.99**. Both margins are narrow. Shipping, actual stock, retailer spreads and later currency movements can invalidate either estimate. Browser generation uses normal random choices and can produce a different legal list.

The £250 output has 37 land fronts and mean nonland mana value 3.02. The generator counted 19 ramp, 18 draw, nine interaction and five protection. A narrower independent count found 16 nonland cards with mana value at most three and a direct tap-to-add line, six targeted destroy/exile/counter lines and five protection text matches. Those checks omit some functional cards. Conversely, Mind Stone and Commander's Sphere cannot be sacrificed for cards and kept as long-term mana at the same time. Removal of the artifacts can strand the commander. The simulated list had two to four lands in 75.1% of openers, three or more in the first ten in 80.1%, and at least four actual basic Swamps in the first 15 in 84.2%. That last figure does not ensure eight mana for Griselbrand.

Vito and lifelink, Psychosis Crawler and the commander's draw, and Exsanguinate give plausible pressure and closing options. Six nonland sources explicitly produce colourless mana for Kozilek and Endbringer. The cost of playing early tapped lands, unsupported draws of Ornithopter, and nonlethal Mindcrank triggers still deserve a human cut review. The £100 build contains many cheap answers and is less convincing as a proactive engine. A reported role is not a guaranteed spell sequence.

## Controlled preference comparisons

Each row changes the stated setting against Griselbrand Auto unless another baseline is named. Differences count copies of exact printing and finish added relative to that baseline. A difference in composition alone cannot establish a strategic improvement.

|Control|Observed change|Interpretation|
|---|---|---|
|Primary style|Value changed 37 copies and life payoffs fell from 8 to 2.|Themes compete for slots.|
|Secondary style|Value changed 19 copies and targeted answer text rose from 5 to 8.|It also admitted additional Game Changers.|
|Tertiary style|Tergrid plus Value changed 23 copies relative to Tergrid Auto. Mean spell value moved from 2.78 to 3.02.|Early direct tap sources fell from 5 to 4.|
|Budget|£100 changed 90 copies. £99.99 known total. £1 rejected.|No free estimate for missing prices.|
|Bracket|2 changed 16 copies. Game Changers fell from 4 to 2.|This remains a filter preference. The two flagged cards preclude treating the result as a certified lower bracket.|
|Curve|Low moved mean spell value from 2.69 to 2.34.|The chance of three land fronts in ten fell from 80.1% to 74%.|
|Randomness|Wild changed 30 copies with the same seed.|A distribution across many seeds still needs review.|
|Ramp|Light, Normal and Heavy produced 5, 9 and 15 early direct tap lines.|At £250 with Heavy Draw and Value fixed, Normal to Heavy moved 9 to 16 and first-ten access from 62.8% to 83.7%.|
|Draw|Heavy changed 9 copies, draw text rose from 10 to 18 and the engine count rose from 9 to 17.|Card advantage still depends on costs and triggers.|
|Removal|Heavy changed 9 copies and targeted answer text rose from 5 to 12.|Check targets against the table's actual threats.|
|Wipes|High changed 15 copies and engine wipe count rose from 2 to 5.|A sweeper can also disrupt one's own board.|
|Protection|High changed 7 copies. Protection text increased from 5 to 8.|Self protection and commander protection differ.|
|Tutors|Heavy changed 14 copies and engine tutor count rose from 0 to 7.|Tutor restrictions and target availability merit play review.|
|Combo|Heavy changed 17 copies in Kess and 21 in Talrand. The corresponding Griselbrand change was only two copies without a supported pair.|A preference alone cannot create a viable line.|
|Adherence|Strict changed just 3 copies and life payoff count stayed 8.|Meaningful improvement remains unproven for this seed.|

## Other lists and limitations

- Kess Spellslinger and Talrand both assembled Isochron Scepter with Dramatic Reversal under Heavy combo. Both have Basalt Monolith. The suggestion requires imprinting Reversal and repeatably producing more than two nonland mana to pay the Scepter activation. Kess also assembled Dualcaster Mage with Twinflame, which requires a starting creature, mana and correct copying and targeting while the spell is on the stack. The package check does not execute or certify either line. Griselbrand's incidental interactions are separate.
- Tergrid Sacrifice changed 37 copies. Nine outlet and 25 fodder classifications are promising but do not measure opponent sacrifice opportunities. Meren's automatic Graveyard and explicit Graveyard settings produced the same list as expected. It contains Animate Dead, Dance of the Dead and recurring creature options. Reanimation was reviewed inside Graveyard. There is no separately selectable Reanimation strategy in that interface.
- Morophon uses five colours and only two basic Plains. Cosmic Spider-Man targets 28 Spiders. Both need sequencing tests for white mana, changelings and actual casting costs. Krenko Aggro now avoids Dragon-only dependency selection. Aesi Landfall differs from Aesi Ramp. The narrow tap-source test misses land-search acceleration.
- Kozilek Control includes 34 Wastes. Tymna and Thrasios preserve two exact foil commanders and had three lands in ten in 87% of samples. Four-colour castability and partner sequencing are still open. Neither creature-count targets nor a passed deck validator certify the deck for a particular play group.
