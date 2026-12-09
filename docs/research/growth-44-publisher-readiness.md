# Growth 4.4 publisher readiness and owner review

Infolinks declined ManaScout’s application. The owner reported unsuccessful AdSense applications, including earlier account-information issues. The exact dashboard rejection messages are unavailable. The evidence does not identify thin content, CookieYes or any other single reason for rejection. AdSense’s existing publisher verification and seller record remain. Analytics, Infolinks, affiliate tracking and retailer purchase actions are disabled. Ko-fi remains the existing voluntary support route. [Current configuration and status](../monetisation-setup.md) · [Public Privacy Policy](../../privacy/index.html)

## Consent

The site requests CookieYes asynchronously and provides a footer settings control. The existing first-party consent adapters check affirmative choices for their respective categories, and the design keeps the Search and guide flow usable without CookieYes. The regression suite exercises returning profiles, delayed provider, rejection, acceptance, granular categories and withdrawal using provider fixtures. These checks establish first-party behaviour. They do not read CookieYes account settings or establish a valid live IAB TCF string.

Google documents a certified CMP with IAB TCF for personalised advertising to users in the UK, EEA and Switzerland. The supplied CookieYes documentation lists TCF on Pro and Ultimate; Free and Basic lack the feature in the supplied pricing evidence. The 9 December proxy returned 403 for the public Google/CookieYes documents and their current price sheets. Verify the live terms and prices before paying or changing anything. [Google CMP requirement](https://support.google.com/adsense/answer/13554116) · [Google Privacy & messaging](https://support.google.com/adsense/answer/11546682) · [CookieYes TCF documentation](https://www.cookieyes.com/documentation/iab-tcf-compliance-with-cookieyes/) · [CookieYes plans](https://www.cookieyes.com/pricing/)

| Option | Suitability and cost boundary |
| --- | --- |
| Existing CookieYes with ads disabled | Keep the current setup for this release. No new CMP purchase is required as part of disabled advertising. |
| Google’s own CMP | Check Privacy & messaging in the owner dashboard first for a future authorised launch. If available and certified for the intended integration, this is the first no-added-subscription path to evaluate. Plan one coordinated CMP so the site presents one banner. |
| Existing CookieYes account, already TCF-capable | If a qualifying plan is already paid for, compare zero incremental cost with keeping the existing integration. Verify the certified TCF mode and actual consent signal. |
| Upgrade CookieYes | Consider only after actual account access, a current vendor quote, approval to spend and a decision on the alternative. No quoted price or approval has been assumed. |

Owner dashboard check after any authorised provider change

1. Copy the exact AdSense issue text and check whether Privacy & messaging is available. Avoid sharing publisher credentials or personal identifiers.
2. In CookieYes, confirm the plan, the domain, whether IAB TCF is turned on and the applicable publisher/vendor configuration.
3. In a fresh UK/EEA browser profile, use the provider’s diagnostic workflow to inspect the live consent response. If the published solution exposes `__tcfapi`, confirm its applicable API response and TC data after acceptance, rejection and withdrawal. Confirm the same site still has one settings control and one active banner. Verify optional network requests against the approved policy.

## Commercial candidates

Existing UK catalogue listing evidence was recorded on 2 December. Public programme, shop and affiliate terms were blocked on 9 December. UK publisher and US audience eligibility, thresholds, current commissions, payouts, application status, deep-link support, restrictions and disclosure details need the provider’s current terms or direct confirmation. No provider is advertised as available without those details. [UK retailer evidence](growth-35-release.md)

| Candidate | Actual evidence and fit | Decision |
| --- | --- | --- |
| [Magic Madhouse](https://magicmadhouse.co.uk/affiliate-program) | Previous public UK singles listings and catalogue search page. Current programme and final search destination unverified. UK visitors seeking a particular card are the plausible audience. | Keep disabled. Confirm the actual redirect and exact finish identity before any offer. |
| [Chaos Cards](https://www.chaoscards.co.uk/content-creators) | Previous public Magic singles and exact Fallout listing. The creator programme, thresholds and links need confirmation. | Keep disabled. Suitable UK contact only once eligibility and destinations are established. |
| [TCGplayer](https://www.tcgplayer.com/affiliates) | US marketplace and scanner support are documented. UK publisher acceptance, current retail economics and approval unverified. | A plausible fit for US printing/value intent. Leave inactive and avoid claiming stock or qualifying commission. |
| [Cardmarket](https://help.cardmarket.com/en/AffiliateProgram) | Upstream purchase links were deliberately removed in Growth 3.5. Any current affiliate invitation, UK utility and correct product routes remain unverified. | Preserve the removal. Keep necessary previously verified research citations independently. |
| [Amazon Associates UK](https://affiliate-program.amazon.co.uk/help/operating/agreement) | Official UK operating agreement is the candidate source for terms. A collector accessory or binder is a different purchase than a specific Magic printing. | Evaluate only for relevant accessories after current terms and approval. No tracked links. |
| [Ko-fi](https://ko-fi.com/manascout111) | The existing Support page links to this destination and explains external payment handling. The public payment destination requires owner acceptance. | Keep the quiet existing path without creating an intrusive prompt. |
| Direct sponsorship | A UK retailer, local game store or creator could sponsor a disclosed collector resource when there is a relevant audience. Historic numbers are small and Search Console measures Google visibility rather than total audiences. | Owner could propose one fixed, clearly disclosed placement with real reporting and no guaranteed traffic. No outreach sent or agreement assumed. |

The directly exposed price terms for Smaug and Bloodline are limited. Exact choice is useful for Sol Ring, Ulamog, Lotus Petal and the other illustrated guides, while willingness to buy is unmeasured. Price references in the product remain separate from retailer offers.

Do not place third-party card data, artwork or Wizards fan content behind a charge without first verifying the applicable [Scryfall terms](https://scryfall.com/docs/terms) and [Wizards Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy), together with any needed permission. Public terms were blocked in this environment. Defer subscriptions and new ad network applications while permission, actual traffic and content review are unresolved.

## Consolidated owner input

- **Author introduction.** Choose whether to publish your first name. If you want your original motivation or how long you’ve played included, supply your own words. The current first-person introduction uses the facts already supplied.
- **Ulamog MH3 #383, ordinary borderless.** If you still have the copy, a straight-on photo and a small crop around the arms would show the detail you noticed. Any copyright or publishing permission should be agreed before replacing the credited scans. An optional confirmation of your own copy’s finish would allow a suitable caption. No need to obtain #383z.
- **Rhystic Study WOT #71/#91 or Lotus Petal P30M #2.** If you already own one of these exact copies, a short movement under a fixed light would illustrate how the surface changes with angle. Include the collector number and known finish. Leave the current illustrative labels in place until such evidence exists.
- **Publisher dashboards.** Share the exact AdSense rejection wording, whether Privacy & messaging is accessible, and the CookieYes plan and TCF setting. Omit credentials and private IDs.

Review the complete [Ulamog article](growth-44-ulamog-editorial.md), [About introduction](growth-44-about-introduction.md) and [share image](../../assets/img/manascout-share.png). The page uses the owner's stated favourite, preferred printing and physical observation. The article leaves the cause of the subjective “too cartoony” reaction unspecified, and makes no claim about having owned or handled the serialised printing.
