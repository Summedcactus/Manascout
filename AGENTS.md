# ManaScout working rules

- Work on `DEVELOPMENT`, the primary development branch. `DEVELOPMENT-2` is the synchronised backup; update it only by a verified, authorised fast-forward.
- Never modify `main`, force-push, rewrite history, delete branches, or automatically create or merge pull requests.
- Inspect current remote heads and preserve existing and unrelated work. Commit focused, validated changes directly to `DEVELOPMENT` using the GitHub connector when shell Git networking is unavailable.
- Preserve existing card guides, URLs, homepage, search, Card of the Week, foil effects and printing explorer.
- Read relevant files once where practical; avoid repeated full-repository audits.
- Use focused, maintainable HTML, CSS and JavaScript. Keep Deck Studio styles scoped; do not change the rest of the site's palette.
- Prioritise mobile usability, accessibility and performance. Respect reduced-motion preferences and keyboard navigation.
- Validate affected behaviour and report actual outcomes and environment limitations. Do not repeatedly retry blocked network, socket or browser operations.
- Never fabricate card data, artists, finishes, legality, prices or successful tests. Clearly distinguish selected cards from cards added to a deck.
- Respect the authorised phase. Disabled future controls must be labelled honestly; do not advertise unfinished functionality as available.
- Keep artwork inspection, collector-number selection, printing and finish changes, comparison and Deck Studio handoffs inside ManaScout. Use the shared exact-printing URL state and a verified UUID and finish for known printings. Preserve the guide canonical, keyboard navigation and reload and history behaviour.
- Keep external links purposeful. Label catalogue, publisher and marketplace records as evidence beside the claims they support. Preserve required attribution and official sources. Artwork must never link to an external destination.
- Keep purchasing separate from source verification. Use independently verified UK search or exact product destinations from the reviewed retailer configuration. Do not use upstream purchase URLs as fallbacks or load a retailer until the visitor chooses its link. Leave unverified retailers disabled. Enable affiliate tracking only with documented approval, explicit disclosure and consent review.
- Run the published navigation validator and targeted browser journeys when modifying outbound links. Review both authored anchors and rendered links after changing the selected printing.
- Integrate new public collector products into ordinary native navigation and the relevant discovery surfaces. Exercise real entry-to-result journeys, including mobile navigation, limited network and static fallbacks. Review generated navigation with `python scripts/sync-primary-navigation.py --check`.
- Essential product usability and discoverability take priority over observation-window restrictions. Preserve experiment metadata and editorial copy where practicable and record changes that could affect results.
- Keep technical, integration, visual, physical-evidence, publishing-artifact, owner and public-production acceptance separate. Review rendered viewports and visible animation through its cycle. A committed file, computed animation or successful Pages job alone does not establish delivery. Record failure paths, limitations and deployed fingerprints. Resolve essential current defects before beginning future phases. The owner controls release. Follow [the visual acceptance standard](docs/visual-acceptance.md).
