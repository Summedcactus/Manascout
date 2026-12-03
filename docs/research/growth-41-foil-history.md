# Foil capability and Card of the Week investigation

The browser comparisons replay Git snapshots in Chromium with exact fixture scans and no live purchase or analytics requests. The older homepage scenes were compared with the same printings and selected finishes in the current shared Search preview. The active homepage also rendered its actual Smaug scene. The framing, card size and page chrome differ between surfaces, so these are appearance and interaction comparisons. The images provide no physical optical certification.

## Week 1–3 and later handoffs

| Evidence in Git | Verified finding |
| --- | --- |
| Week 1 Thassa, Deep-Dwelling, THB #261, `27b52628-de05-4ec1-9978-e998cf17bb26` | Initial featured styles at `748adf0`, evolved constellation and mobile effects at `398843e`. The early name-based lookup selected art without an explicit on-card finish. The archive chooses supported foil for this record, which also exists nonfoil. 1100px shell perspective with the 15px rounded overflow card, oversized screen gradient, pointer glint and authored constellation. Pointer uses the moving card rect with about ±2.5° bounds before easing back. Touch skips the direct pointer handler. The backdrop and light animate, with no modern suspended Z idle or independent moving ground shadow. |
| Week 2 Rhystic Study, WOT #71, `e6a06aad-6073-465b-89d0-8c4ae4307aff` | `ab5df0f` configures the exact Fuzichoco printing. The archive selects traditional foil, while the record also supports nonfoil. Screen sheen uses a 7.5-second sweep and a separate stronger blue wash. Mobile has a separate CSS foil and wash motion. Desktop uses fine-pointer CSS vars and about ±1.25/1.5° pointer input. The reset restores the centred input. Perspective and clipping still belong to the 1100px shell and 15px rounded card. Appearance is an authored spotlight with layered hover shadow, without the later independently tracked ground shadow. |
| Week 3 Wildfire, USG #228, `72d50972-4549-40cd-9c33-4b341333803f` | `e4412d1` sets the exact nonfoil printing. Inline visual overrides add warm aura, drifting embers and an in-card light wash. A retained glint can respond to the pointer, but the orange effect belongs to the scene. Reuse the warmth and separate layering as lighting evidence only. |
| `8d35bfc`, `8865e91` and `ef9394c` | All show Week 6 Cabal Coffers LTC #390 Minas Morgul. They are later leads. `8d35bfc` refines the in-card foil and green scene. `8865e91` adds a float layer and restores stronger visible foil. `ef9394c` establishes the 13-second nonzero pose, depth and shadow progression with 0/48/100% timing. |
| `3e6d631`, followed by `0126895` | Week 7 Ulamog uses the historical float timing with a more deliberate desktop/mobile depth and a bounded pause → takeover → return handoff. `0126895` flattens foil and image into the same explicit clipped face after the oversized independently transformed foil plane caused bleed in owner review. [Historical engineering notes](../cotw-presentation-history.md) · [Clipping correction](../cotw-foil-surface.md) |
| `b0e3620` and current head | The shared renderer takes over common surface paint, radius, pointer/touch geometry and reflection. The weekly container retains its hero choreography and bespoke environment. Week 9 Cosmic Spider-Man SPM #271 is traditional foil with a cosmic scene. The actual catalogue Cosmic Foil fixture is The Soul Stone SPM #242. Week 10 Smaug HOB #249 uses the shared Gleaming Gold token and hoard scene. |

The historical views show stronger page-scoped colour and localised light. In the opened frames, Rhystic Study’s blue light extends behind the card, Wildfire’s orange warmth frames a nonfoil surface, and Thassa’s constellation adds detail within the card. The current exact previews keep the art more neutral, favour a broad radial traditional sheen, and retain clearer printing, finish and price labels. The current weekly scene still has separate ambient paint and shadow. The code-level change is a move from independently timed, scene-specific sheen and washes to a shared reflection recipe, with theme ambience retained separately. The effect of those changes on the perceived quality of any particular physical foil remains unverified. The legacy screen gradients and overlays should not be copied wholesale.

## Current surface capability

All rows below track catalogue evidence and implemented paint separately. A distinct CSS mode meets software differentiation only. Physical observation across angle remains pending. [Exact fixture ledger](collector-evidence-v1.json)

| Finish or treatment | Exact association and baseline renderer | Physical reference needed |
| --- | --- | --- |
| Nonfoil | Wildfire USG #228. Explicit finish disables reflection; common depth and edges remain. | Use it as the diffuse control. Reject a specialist foil effect on this finish. |
| Traditional foil | Thassa THB #261 and Rhystic WOT #71 with foil selected. Broad position-driven radial sheen. | Establish how intensity and spectral sweep vary across relevant frame and print runs. |
| Etched | Lotus Petal P30M #2 has the distinct etched finish. Shared metallic gradient, grain and radial mask. | Report texture and edge/text/art coverage separately by release. |
| Surge | Sol Ring WHO #836, Mr. Spock TRK #535. Moving repeating diagonal stripes with spotlight mask. | Exact directional banding and scale; keep any fixed detail attached to the face. |
| Galaxy | Island UNF #487. Static tiled points with position-dependent revelation. | Measure point distribution, size and sparkle under angle. |
| Halo | Atraxa MUL #163. Radial spectral rings. | Verify if a ring is appropriate in this region, and measure orientation and irregularity. |
| Confetti | Rhystic Study WOT #91. Tiled elliptical flecks with masked highlights. | Observe nonuniform density, shape and actual coverage. |
| Textured | Liliana 2X2 #573. Two stripe-based layers under a radial mask. | Observe relief and frame/illustration mask. Assess separately from Raised. |
| Rainbow and Double Rainbow | CSS has a `rainbowfoil` moving spectrum and a `rainbow` alias. Ulamog MH3 #383z is verified **Double Rainbow** with `doublerainbow` and reaches generic foil. Mana Crypt SPG #17a is neon ink and likewise reaches generic foil. | Validate terminology and samples separately. No blanket alias or stock-light preset. |
| Step-and-Compleat | Elesh Norn ONE #418 Phyrexian. Repeated conic illustration and varying light mask. | Verify scale/orientation and coverage of the actual pattern. Keep the printed pattern anchored. |
| Gleaming Gold | Smaug HOB #249. Warm angled broad highlight and radial relief. | Obtain exact footage to establish coverage, highlights and colours. |
| Fracture | DSK #396 English Enduring Innocence. Catalogue token confirmed. Currently generic foil. | A pattern and mask from the matched #386/#396 English control pair. |
| Mana | FDN #381 Abyssal Harvester. Publisher describes border placement. Currently generic foil. | Capture the actual border distribution with neutral light and validate a border mask. |
| Raised | Ral BLB #353 English. Currently generic foil. | Measure location and look of relief compared with appropriate control, separately from Textured. |
| Cosmic | The Soul Stone SPM #242. Currently generic foil. | Capture the verified treatment with exact print evidence. The Week 9 sky effect is unrelated optical evidence. |
| Facet | Craterclaw Colossus FRA #455. Publisher-documented shattered mirror treatment currently generic foil. | Direction, scale and mask require physical footage. |

Authentic crease, fade, wear or textured relief cannot be read from the Scryfall image. Candidate publisher product demonstrations, CardTrader’s photographed explanations and collector videos may inform capture planning after exact verification and permissions. No owner footage or calibrated, reusable exact printing angle series was available here. [Wizards examples](https://magic.wizards.com/en/news/feature/collecting-wilds-of-eldraine) · [CardTrader finish explanations](https://static.cardtrader.com/en/guides/card-prints)

## Growth 4.2 restoration brief

1. Start with a side-by-side scene replay of Week 1’s cool light and Week 2’s wash and take the controlled movement from `ef9394c` and `3e6d631`. Compare with the current weekly and shared fixtures before tuning. Keep all exact identities, finishes and theme settings.
2. Keep the stationary stage, one clipped face and shared angle/pointer input. Separate surface pattern, moving light, edge highlight, ground shadow and scene atmosphere. Keep the current bounded return/pause contract, support real mobile scrolling and maintain reduced-motion static depth. Never restore oversized transformed foil planes.
3. Add a narrowly scoped experimental profile with a neutral traditional control and only verified specialist mappings. Classify unsupported treatments honestly while retaining identity. Begin with a measured masked or directional sample. Later variants without evidence remain descriptive.
4. Review idle motion, apparent depth and the warm/cool brightness through the clip, sweeping a real light source on owner-approved exact physical specimens. Do not hide identical unverified properties behind different colour ramps. Wildfire remains the nonfoil regression control.
5. Compare COTW and Search in isolation against the current asset/RAF/layout baseline, mobile and desktop, with keyboard, touch, reduced motion and offscreen behaviour. Obtain separate physical and production acceptance before calling a new treatment accurate or delivered. [Acceptance standard](../physical-foil-standard.md)
