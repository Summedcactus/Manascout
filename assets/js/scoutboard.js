
/*
 * ManaScout — Homepage Controller
 * File: assets/js/scoutboard.js
 * Branch: DEVELOPMENT
 *
 * Complete replacement based on the DEVELOPMENT homepage.
 *
 * - Preserve the 12 rotating featured cards
 * - Search paginated Scryfall printings for featured art
 * - Preserve exact printing IDs in featured links
 * - Resolve exact printings for archived Cards of the Week
 * - Verify Cynette J25 #35 nonfoil; retain archived exact Ulamog validation
 * - Preserve Discover a Card
 * - Preserve pointer-based card atmosphere
 * - No roulette, tabs or floating dock
 *
 * Card search and printing tables belong to app.js.
 */

(() => {
  "use strict";

  const { origin: API, get: getScryfall, searchPageUrl } = window.ManaScoutScryfall;
  const urlState = window.ManaScoutURLState;

  const $ = id =>
    document.getElementById(id);

  const root = $("scoutboard");
  const labFeature = $("home-foil-lab");

  const cardSection =
    $("card-details-section");

  const results =
    document.querySelector(
      ".printings-section"
    );

  const editorial =
    document.querySelector(
      ".home-editorial"
    );

  const discover =
    $("discover-card-button");

  const weekly =
    $("card-of-the-week");

  const weeklyImage =
    $("card-week-image");

  const weeklyPrinting =
    $("card-week-printing");

  const weeklyLink =
    $("card-week-link");

  const presentation = window.ManaScoutPrinting;
  const weeklyShell =
    $("weekly-card-shell");

  const featureElements = [
    ...document.querySelectorAll(
      "[data-feature-card]"
    )
  ];

  const reducedMotion =
    window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );


  /* ========================================
     BASIC HELPERS
     ======================================== */

  const pause = ms =>
    new Promise(resolve =>
      setTimeout(resolve, ms)
    );

  const norm = value =>
    String(value || "")
      .trim()
      .toLowerCase();

  const guideSlug = name =>
    norm(name)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");


  function safeUrl(value) {
    try {
      const parsed = new URL(value);

      return /^https?:$/.test(
        parsed.protocol
      )
        ? parsed.href
        : "";

    } catch {
      return "";
    }
  }


  function cardImage(card) {
    return safeUrl(
      card?.image_uris?.normal ||
      card?.image_uris?.large ||
      card?.card_faces?.[0]?.image_uris?.normal ||
      card?.card_faces?.[0]?.image_uris?.large ||
      ""
    );
  }


  /* ========================================
     EXACT PRINTING LINKS
     ======================================== */

  function linkToCard(name, card = null, guide = false, requested = "") {
    const path = guide ? `/card/${guideSlug(name)}/` : "/";
    const finishes = card?.finishes || [];
    const finish = finishes.includes(requested) ? requested
      : ["foil", "etched", "nonfoil"].find(value => finishes.includes(value));
    const url = urlState.selectionUrl("https://manascout.co.uk" + path, {
      query: name, guideName: guide ? name : "", printingId: card?.id, finish
    });
    return url.pathname + url.search;
  }


  /* ========================================
     HOMEPAGE / RESULT STATES
     ======================================== */

  function showState(state) {
    const home =
      state === "home";

    if (root) {
      root.hidden = !home;
    }

    if (labFeature) labFeature.hidden = !home;

    if (editorial) {
      editorial.hidden = !home;
    }

    if (cardSection) {
      cardSection.hidden = home;
    }

    if (results) {
      results.hidden =
        state !== "card";
    }
  }


  const { query: initialQuery, printingId: initialPrinting } = urlState.parse(window.location.search);

  showState(
    initialQuery?.trim() || initialPrinting
      ? "loading"
      : "home"
  );


  window.addEventListener(
    "manascout:statechange",
    event => {
      const state =
        event?.detail?.state;

      if (
        [
          "home",
          "loading",
          "card"
        ].includes(state)
      ) {
        showState(state);
      }
    }
  );


  /* ========================================
     DISCOVER A CARD
     ======================================== */

  if (discover) {
    const originalLabel =
      discover.innerHTML;

    discover.addEventListener(
      "click",
      async () => {
        if (discover.disabled) {
          return;
        }

        discover.disabled = true;

        discover.textContent =
          "Scouting a card…";

        try {
          if (
            typeof window.ManaScout
              ?.scoutRandom !==
            "function"
          ) {
            throw new Error(
              "The card explorer is unavailable"
            );
          }

          await window.ManaScout
            .scoutRandom();

          cardSection
            ?.scrollIntoView({
              behavior:
                reducedMotion.matches
                  ? "auto"
                  : "smooth",

              block: "start"
            });

        } catch (error) {
          console.warn(
            "Discover a Card failed:",
            error
          );

          discover.textContent =
            "Could not scout — try again";

          await pause(1000);

        } finally {
          discover.disabled = false;

          discover.innerHTML =
            originalLabel;
        }
      }
    );
  }


  /* ========================================
     FEATURED CARD CATALOGUE
     ALL 12 CARDS
     ======================================== */

  const featured = [
    {
      name: "Rhystic Study",
      tag: "CARD ADVANTAGE",
      preference: "premium",
      description:
        "From Prophecy to Enchanting Tales, compare the iconic blue enchantment's many treatments."
    },
    {
      name: "Sol Ring",
      tag: "COMMANDER ICON",
      preference: "alternate",
      description:
        "Discover decades of art, special frames and collector versions of a Commander staple."
    },
    {
      name: "The One Ring",
      tag: "COLLECTOR FAVOURITE",
      preference: "premium",
      description:
        "Explore the different Lord of the Rings frames and collector-focused printings."
    },
    {
      name: "Force of Will",
      tag: "BLUE ICON",
      preference: "premium",
      description:
        "Compare the Alliances original with striking modern alternate artwork."
    },
    {
      name: "Demonic Tutor",
      tag: "BLACK TUTOR",
      preference: "premium",
      description:
        "A legendary black tutor with numerous iconic and premium versions."
    },
    {
      name: "Mystic Remora",
      tag: "CARD DRAW",
      preference: "alternate",
      description:
        "Explore the art and printing history of this Commander favourite."
    },
    {
      name: "Ancient Tomb",
      tag: "FAST MANA",
      preference: "premium",
      description:
        "A powerful land with distinctive special and borderless printings."
    },
    {
      name: "Smothering Tithe",
      tag: "WHITE STAPLE",
      preference: "premium",
      description:
        "Trace its original printing and rich collection of showcase designs."
    },
    {
      name: "Cyclonic Rift",
      tag: "BLUE STAPLE",
      preference: "alternate",
      description:
        "Discover the notorious board-reset spell across its different releases."
    },
    {
      name: "Swords to Plowshares",
      tag: "WHITE REMOVAL",
      preference: "alternate",
      description:
        "An enduring Magic classic with decades of alternate card artwork."
    },
    {
      name: "Vampiric Tutor",
      tag: "BLACK TUTOR",
      preference: "premium",
      description:
        "Explore printings of one of Magic's best-known instant-speed tutors."
    },
    {
      name: "Mana Drain",
      tag: "COUNTERSPELL ICON",
      preference: "premium",
      description:
        "From an early Magic rarity to modern premium collector treatments."
    }
  ];


  /* ========================================
     FEATURED PRINTING SCORING
     ======================================== */

  function isUsableArt(card) {
    return Boolean(
      card?.id &&
      cardImage(card) &&
      !card.digital &&
      (
        card.games || []
      ).includes("paper") &&
      ![
        "art_series",
        "token",
        "emblem",
        "double_faced_token"
      ].includes(card.layout) &&
      !card.oversized
    );
  }


  function scorePrinting(
    card,
    preference
  ) {
    if (
      !isUsableArt(card)
    ) {
      return -100000;
    }

    const effects =
      card.frame_effects || [];

    const promos =
      card.promo_types || [];

    const finishes =
      card.finishes || [];

    let score =
      card.lang === "en"
        ? 20
        : 0;

    if (
      effects.includes("showcase")
    ) {
      score += 95;
    }

    if (
      card.border_color === "borderless"
    ) {
      score += 90;
    }

    if (
      card.full_art
    ) {
      score += 80;
    }

    if (
      effects.includes("extendedart")
    ) {
      score += 70;
    }

    if (
      effects.includes("inverted")
    ) {
      score += 35;
    }

    if (
      card.textless
    ) {
      score += 30;
    }

    for (
      const [type, bonus] of
      Object.entries({
        textured: 45,
        surgefoil: 42,
        galaxyfoil: 40,
        halofoil: 40,
        confettifoil: 40,
        rainbowfoil: 36,
        stepandcompleat: 34,
        boosterfun: 22
      })
    ) {
      if (
        promos.includes(type)
      ) {
        score += bonus;
      }
    }

    if (
      finishes.includes("etched")
    ) {
      score += 25;
    }

    if (
      finishes.includes("foil")
    ) {
      score += 12;
    }

    if (
      preference === "premium" &&
      card.promo
    ) {
      score += 12;
    }

    if (
      preference === "alternate" &&
      card.border_color === "borderless"
    ) {
      score += 10;
    }

    if (
      promos.includes("serialized")
    ) {
      score -= 25;
    }

    return score;
  }


  /* ========================================
     PAGINATED FEATURED ARTWORK
     ======================================== */

  async function artFor(
    name,
    preference
  ) {
    const query =
      new URLSearchParams({
        q:
          `!"${name.replace(/"/g, "")}" game:paper`,

        unique: "prints",

        order: "released",

        dir: "desc",

        include_extras: "true",

        include_multilingual: "true",

        include_variations: "true"
      });

    let next =
      `${API}/cards/search?${query}`;

    const visited =
      new Set();

    let pageCount = 0;

    let best = null;

    let bestScore =
      -Infinity;

    while (
      next &&
      pageCount < 24 &&
      !visited.has(next)
    ) {
      visited.add(next);

      let data;

      try {
        data =
          await getScryfall(next, { cache: true });

      } catch (error) {
        if (
          pageCount === 0
        ) {
          try {
            const fallback =
              await getScryfall(
                `${API}/cards/named?exact=${encodeURIComponent(name)}`,
                { cache: true }
              );

            data = {
              data: [fallback]
            };

          } catch {
            throw error;
          }

        } else {
          console.warn(
            `Some featured printings for ${name} were unavailable`,
            error
          );

          break;
        }
      }

      for (
        const card of data.data || []
      ) {
        if (norm(card?.name) !== norm(name)) continue;
        const score =
          scorePrinting(
            card,
            preference
          );

        if (
          score > bestScore ||
          (
            score === bestScore &&
            best &&
            String(
              card.released_at || ""
            ) >
            String(
              best.released_at || ""
            )
          )
        ) {
          best = card;

          bestScore =
            score;
        }
      }

      next =
        data.has_more
          ? searchPageUrl(data.next_page)
          : "";

      pageCount++;
    }

    return best;
  }


  /* ========================================
     FEATURED CARD ROTATION
     FOUR AT A TIME
     ======================================== */

  let featureGeneration = 0;

  let featurePainted = false;

  let featuredPage = 0;


  function fillText(
    element,
    selector,
    value
  ) {
    const target =
      element.querySelector(
        selector
      );

    if (target) {
      target.textContent =
        value;
    }
  }


  function featureFallback(
    item,
    element
  ) {
    fillText(
      element,
      "small",
      item.tag
    );

    fillText(
      element,
      "h4",
      item.name
    );

    fillText(
      element,
      ".scoutboard-feature-copy p",
      item.description
    );

    const anchor =
      element.querySelector(
        ".scoutboard-feature-link"
      );

    if (anchor) {
      anchor.href =
        linkToCard(
          item.name,
          null,
          true
        );

      anchor.innerHTML =
        'Scout the printings ' +
        '<span aria-hidden="true">→</span>';
    }

    const art =
      element.querySelector(
        ".scoutboard-feature-art"
      );

    if (art) {
      art.innerHTML =
        '<div class="scoutboard-feature-placeholder">◇</div>';
    }
  }


  async function paintFeatures(page) {
    const job =
      ++featureGeneration;

    featurePainted = true;

    const start =
      page * featureElements.length;

    featureElements.forEach(
      (element, index) => {
        const item =
          featured[
            (
              start + index
            ) % featured.length
          ];

        if (!item) {
          return;
        }

        element.dataset.featureCard =
          item.name;

        element.dataset.featurePreference =
          item.preference;

        featureFallback(
          item,
          element
        );
      }
    );

    for (
      let index = 0;
      index < featureElements.length;
      index++
    ) {
      if (
        job !== featureGeneration
      ) {
        return;
      }

      const element =
        featureElements[index];

      const item =
        featured[
          (
            start + index
          ) % featured.length
        ];

      if (!item) {
        continue;
      }

      try {
        const card =
          await artFor(
            item.name,
            item.preference
          );

        if (
          job !== featureGeneration
        ) {
          return;
        }

        if (
          !card ||
          !cardImage(card)
        ) {
          continue;
        }

        const art =
          element.querySelector(
            ".scoutboard-feature-art"
          );

        const anchor =
          element.querySelector(
            ".scoutboard-feature-link"
          );

        if (art) {
          const picture =
            document.createElement(
              "img"
            );

          picture.src =
            cardImage(card);

          picture.alt =
            `${item.name} — ` +
            `${card.set_name || "Magic printing"}, ` +
            `#${card.collector_number || "?"}`;

          picture.loading =
            "lazy";

          picture.decoding =
            "async";

          picture.width = 488;

          picture.height = 680;

          picture.addEventListener(
            "error",
            () => {
              if (
                picture.isConnected
              ) {
                featureFallback(
                  item,
                  element
                );
              }
            },
            {
              once: true
            }
          );

          art.replaceChildren(picture);
          presentation.enhance(picture, card, presentation.defaultFinish(card));
        }

        if (anchor) {
          anchor.href =
            linkToCard(
              item.name,
              card,
              true
            );
        }

      } catch (error) {
        if (
          job !== featureGeneration
        ) {
          return;
        }

        console.warn(
          `Featured printing unavailable: ${item.name}`,
          error
        );
      }
    }
  }


  /* ========================================
     ROTATION BUTTON
     ======================================== */

  if (
    featureElements.length
  ) {
    const grid =
      document.querySelector(
        ".scoutboard-feature-grid"
      );

    if (
      grid &&
      featured.length >
        featureElements.length
    ) {
      const more =
        document.createElement(
          "button"
        );

      more.type =
        "button";

      more.textContent =
        `Explore ${featureElements.length} more cards ↻`;

      more.className =
        "scoutboard-heading-link";

      more.setAttribute(
        "aria-label",
        `Show ${featureElements.length} more featured Magic cards`
      );

      grid.insertAdjacentElement(
        "afterend",
        more
      );

      more.addEventListener(
        "click",
        () => {
          featuredPage =
            (
              featuredPage + 1
            ) %
            Math.ceil(
              featured.length /
                featureElements.length
            );

          void paintFeatures(
            featuredPage
          );
        }
      );
    }

    if (
      !initialQuery?.trim()
    ) {
      void paintFeatures(
        featuredPage
      );
    }

    window.addEventListener(
      "manascout:statechange",
      event => {
        if (
          event?.detail?.state === "home" &&
          !featurePainted
        ) {
          void paintFeatures(
            featuredPage
          );
        }
      }
    );
  }


  /* Card of the Week — validate the active explicit profile before any changes.
     API failures retain the independent static image and catalogue link. */

  const weeklyProfiles = {
    "j25/35": {
      identity: { id: "8810b817-7349-468b-bcca-ba0843bbc852", name: "Cynette, Jelly Drover", artist: "Daisuke Tatsuma", lang: "en" },
      games: ["paper"], finishes: ["nonfoil"], finishCount: 1
    },
    "mh3/383": {
      identity: { name: "Ulamog, the Defiler", artist: "Vincent Proce" },
      finishes: ["foil"], promo_types: ["concept"], excludedPromos: ["serialized"]
    },
    "spm/271": {
      identity: { id: "61b28030-6d05-429e-a4eb-fceead3f7b18", name: "Cosmic Spider-Man", artist: "Zoltan Boros", lang: "en", rarity: "mythic" },
      games: ["paper"], finishes: ["foil", "nonfoil"], frame_effects: ["extendedart"], foilSurface: "foil"
    },
    "hob/249": {
      identity: { id: "43c56e15-ba46-4a27-b9b0-55cde9f8c933", oracle_id: "c53b7602-5e36-4900-896c-844bf6eac22e", name: "Smaug the Magnificent", set_name: "The Hobbit", artist: "Ted Nasmith", lang: "en", rarity: "mythic" },
      games: ["paper"], finishes: ["foil"], finishCount: 1,
      promo_types: ["poster", "headliner", "gleaminggold", "universesbeyond"], foilSurface: "gleaminggold"
    },
    "inr/485": {
      identity: {"id": "9bc860fe-af9e-44d8-82e6-da0a24466378", "oracle_id": "f759d112-76db-4091-a22b-b9f19ab6fa5f", "illustration_id": "5df2f559-c605-4fde-a99d-e59eafd45ba6", "border_color": "borderless", "layout": "normal", "set_name": "Innistrad Remastered", "name": "Griselbrand", "artist": "James Bousema", "lang": "en", "rarity": "mythic"},
      games: ["paper"], finishes: ["foil", "nonfoil"], finishCount: 2,
      promo_types: ["poster"], excludedPromos: ["serialized"], foilSurface: "foil"
    },
    "msh/394": {
      identity: {
        id: "06255e9e-5395-41ed-ad89-1e7b2b5478d3", oracle_id: "9e4fa592-71f8-4c71-8c91-78e6326cd736",
        illustration_id: "02a2ef19-dd3d-4008-9883-05ae9766012c", name: "Doctor Doom", set_name: "Marvel Super Heroes",
        artist: "Larry Lieber & Vince Colletta", lang: "en", rarity: "mythic", border_color: "borderless", layout: "normal"
      },
      games: ["paper"], finishes: ["foil"], finishCount: 1, promo_types: ["poster", "universesbeyond"], foilSurface: "foil"
    }
  };

  function matchesWeeklyProfile(card, profile) {
    return !!card && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(card.id || "") &&
      Object.entries(profile.identity).every(([field, value]) => card[field] === value) &&
      ["games", "finishes", "promo_types", "frame_effects"].every(field => !profile[field] ||
        (Array.isArray(card[field]) && profile[field].every(value => card[field].includes(value)))) &&
      (!profile.finishCount || card.finishes.length === profile.finishCount) &&
      !profile.excludedPromos?.some(value => card.promo_types?.includes(value)) &&
      (!profile.foilSurface || presentation.material(card, "foil").profile === profile.foilSurface);
  }

  async function loadWeekly() {
    if (!weekly) {
      return;
    }

    const set =
      String(
        weekly.dataset.weeklySet ||
        ""
      )
        .trim()
        .toLowerCase();

    const number =
      String(
        weekly.dataset.weeklyNumber ||
        ""
      ).trim();

    if (!set || !number) return;
    try {
      const card =
        await getScryfall(
          `${API}/cards/` +
          `${encodeURIComponent(set)}/` +
          `${encodeURIComponent(number)}`,
          { cache: true }
        );

      if (
        norm(card?.set) !== set ||
        String(
          card?.collector_number
        ) !== number
      ) {
        throw new Error(
          "Card of the Week printing mismatch"
        );
      }

      if (weekly.dataset.weeklyCard && card.name !== weekly.dataset.weeklyCard) throw new Error("Active weekly identity mismatch.");
      if (weekly.dataset.weeklyId && card.id !== weekly.dataset.weeklyId) throw new Error("Active weekly printing mismatch.");
      const profile = weeklyProfiles[`${set}/${number}`];
      if (!profile || !matchesWeeklyProfile(card, profile)) {
        throw new Error("Featured artwork/treatment mismatch; retaining the exact static fallback.");
      }
      if (!card.name || !card.set_name || !cardImage(card)) throw new Error("Incomplete featured record; retaining static identity.");
      if (card.id) weekly.dataset.weeklyPrintingId = card.id;

      const art =
        cardImage(card);

      if (
        weeklyImage &&
        art
      ) {
        if (weeklyImage.src !== art) weeklyImage.src = art;

        const finish = weekly.dataset.weeklyFinish;
        weeklyImage.alt = `${card.name} — ${presentation.printing(card)} · ${card.artist} · ${presentation.finishLabel(finish, card)}`;
        presentation.enhance(weeklyImage, card, finish);
      }

      if (
        weeklyPrinting
      ) {
        weeklyPrinting.textContent =
          presentation.printing(card);
      }

      if (
        weeklyLink &&
        weekly.dataset.weeklyGuideAvailable !== "true" &&
        card.id
      ) {
        weeklyLink.href =
          linkToCard(
            card.name,
            card
          ) + "&source=cotw";
      }

    } catch (error) {
      /*
       * Keep the static image and exact
       * URL supplied by index.html.
       */
      console.warn(
        "Card of the Week lookup unavailable; static fallback retained:",
        error
      );
    }
  }

  void loadWeekly();
  weekly?.addEventListener("click", event => {
    const action=event.target.closest?.("[data-cotw-action]");
    if(!action||!weekly.contains(action))return;
    const week=Number(weekly.dataset.weeklyWeek);
    const exact_printing=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(weekly.dataset.weeklyId||"");
    if(action.dataset.cotwAction==="deck")window.ManaScoutAnalytics?.track("cotw_deck_start",{week,exact_printing,commander_seeded:true});
    if(action.dataset.cotwAction==="inspect")window.ManaScoutAnalytics?.track("cotw_inspect",{week,guide_available:weekly.dataset.weeklyGuideAvailable==="true",exact_printing});
  });



  /* ========================================
     CARD OF THE WEEK ARCHIVE

     Existing homepage entries store
     full set names, not Scryfall set
     codes or card UUIDs.

     Resolve the precise set and
     collector number through Scryfall.

     Never invent a printing ID.
     ======================================== */

  const setCodes = {
    "theros beyond death":
      "thb",

    "wilds of eldraine: enchanting tales":
      "wot",

    "urza's saga":
      "usg",

    "innistrad remastered":
      "inr",

    "secret lair drop":
      "sld",

    "tales of middle-earth commander":
      "ltc"
  };


  function codeFor(entry) {
    const explicit =
      String(
        entry?.setCode ||
        entry?.set_code ||
        ""
      )
        .trim()
        .toLowerCase();

    if (
      /^[a-z0-9]{2,8}$/.test(
        explicit
      )
    ) {
      return explicit;
    }

    return (
      setCodes[
        norm(entry?.set)
      ] || ""
    );
  }


  function exactArchivedCard(entry) {
    const code =
      codeFor(entry);

    const number =
      String(
        entry?.collectorNumber ||
        entry?.collector_number ||
        ""
      ).trim();

    if (
      !code ||
      !/^[a-z0-9★]+$/i.test(
        number
      )
    ) {
      return null;
    }

    return {
      code,
      number
    };
  }


  /* ========================================
     RESOLVE AN ARCHIVED PRINTING
     ======================================== */

  async function hydrateArchiveLink(
    link,
    entry,
    guide
  ) {
    const key =
      exactArchivedCard(
        entry
      );

    if (!key) {
      return;
    }

    try {
      const card =
        await getScryfall(
          `${API}/cards/` +
          `${encodeURIComponent(key.code)}/` +
          `${encodeURIComponent(key.number)}`,
          { cache: true }
        );

      const profile = weeklyProfiles[`${key.code}/${key.number}`];
      if (
        norm(card.set) !== key.code ||
        String(card.collector_number) !== key.number ||
        norm(card.name) !== norm(entry.card) ||
        (entry.printingId && card.id !== entry.printingId) ||
        (entry.finish && !card.finishes?.includes(entry.finish)) ||
        (profile && !matchesWeeklyProfile(card, profile))
      ) {
        throw new Error("Archived printing did not match its entry");
      }

      link.href =
        linkToCard(
          entry.card,
          card,
          guide,
          entry.finish
        );

      link.title =
        `${card.set_name} · ` +
        `#${card.collector_number} · ` +
        "View exact printing";

      link.dataset.printingResolved =
        "true";

    } catch (error) {
      /*
       * Keep the authored exact link or the legacy fallback for entries without an ID.
       */
      console.warn(
        `Week ${entry.week} exact printing unavailable:`,
        error
      );
    }
  }


  /* ========================================
     BUILD THE ARCHIVE
     ======================================== */

  async function loadArchive() {
    const archiveData =
      $("card-week-archive-data");

    const section =
      $("scoutboard-panel-weekly");

    if (
      !archiveData ||
      !section
    ) {
      return;
    }

    let entries;

    try {
      const parsed =
        JSON.parse(
          archiveData.textContent
        );

      entries =
        Array.isArray(
          parsed.entries
        )
          ? parsed.entries.filter(
              entry =>
                entry?.status ===
                  "archived" &&
                typeof entry.card ===
                  "string" &&
                entry.card.trim()
            )
          : [];

    } catch (error) {
      console.warn(
        "Card of the Week archive JSON unavailable:",
        error
      );

      return;
    }

    if (
      !entries.length ||
      $("ms-weekly-archive")
    ) {
      return;
    }

    entries.sort(
      (a, b) =>
        Number(b.week) -
        Number(a.week)
    );

    const wrap =
      document.createElement(
        "div"
      );

    wrap.id =
      "ms-weekly-archive";

    wrap.style.cssText =
      "margin:1.6rem 0 0;" +
      "padding:1rem 0 0;" +
      "border-top:1px solid rgba(255,255,255,.09);";

    const heading =
      document.createElement(
        "h4"
      );

    heading.textContent =
      "Previous Cards of the Week";

    heading.style.cssText =
      "font-size:1rem;" +
      "margin:0 0 .8rem;";

    wrap.appendChild(
      heading
    );

    const links =
      document.createElement(
        "nav"
      );

    links.setAttribute(
      "aria-label",
      "Previous Cards of the Week"
    );

    links.style.cssText =
      "display:flex;" +
      "flex-wrap:wrap;" +
      "gap:.6rem;";

    const jobs = [];

    for (
      const entry of entries
    ) {
      const link =
        document.createElement(
          "a"
        );

      const archivedPrinting = entry.printingId && entry.finish
        ? { id: entry.printingId, finishes: [entry.finish] }
        : null;
      const guide = entry.guide === true &&
        window.ManaScoutGuideCatalogue?.slugs.includes(guideSlug(entry.card));
      link.href = linkToCard(entry.card, archivedPrinting, guide);

      link.textContent =
        `Week ${String(entry.week).padStart(3, "0")}` +
        ` · ${entry.card}`;

      link.title =
        `${entry.set || "Magic printing"}` +
        ` #${entry.collectorNumber || ""}`;

      link.style.cssText =
        "display:inline-block;" +
        "padding:.6rem .75rem;" +
        "border:1px solid rgba(255,255,255,.1);" +
        "border-radius:7px;" +
        "color:#d7d6d5;" +
        "text-decoration:none;" +
        "font-size:.72rem;";

      links.appendChild(
        link
      );

      jobs.push({
        link,
        entry,
        guide
      });
    }

    wrap.appendChild(
      links
    );

    section.appendChild(
      wrap
    );

    for (
      const job of jobs
    ) {
      await hydrateArchiveLink(
        job.link,
        job.entry,
        job.guide
      );
    }
  }

  void loadArchive();


  /* Keep the scene’s environmental animation in sync with the shared card surface. */
  if (weekly && weeklyShell) {
    const stage = weeklyShell.closest(".weekly-card-stage") || weeklyShell;
    const floating = weeklyShell.parentElement;
    let presentationPose = null;
    let handoff = null;
    let handoffVersion = 0;
    // Keep the historical CSS idle clock authoritative. Web Animations is used
    // only for bounded takeover/return transitions, never a second idle loop.
    const samplePose = () => typeof window.getComputedStyle === "function" ? window.getComputedStyle(floating).transform : null;
    const translation = pose => {
      const match = /^(matrix3d|matrix)\(([^)]+)\)$/.exec(pose || "");
      if (!match) return null;
      const values = match[2].split(",").map(Number);
      if (!values.every(Number.isFinite) || values.length !== (match[1] === "matrix3d" ? 16 : 6)) return null;
      const xyz = match[1] === "matrix3d" ? values.slice(12, 15) : [values[4], values[5], 0];
      return `translate3d(${xyz[0]}px,${xyz[1]}px,${xyz[2]}px)`;
    };
    const cancelHandoff = () => {
      handoffVersion++;
      const previous = handoff;
      handoff = null;
      previous?.cancel();
    };
    const takeControl = () => {
      if (weekly.dataset.weeklyPresentation === "interactive") return;
      weekly.dataset.weeklyPresentation = "interactive"; // Pause at this CSS phase before sampling.
      if (typeof floating?.animate !== "function") return;
      try {
        const current = samplePose();
        if (!presentationPose) presentationPose = current;
        const forward = translation(presentationPose);
        if (!forward || !current) { presentationPose = null; return; }
        cancelHandoff();
        handoff = floating.animate([{ transform: current }, { transform: forward }], {
          duration: 320, easing: "cubic-bezier(.2,.7,.25,1)", fill: "forwards"
        });
        handoff.finished?.catch?.(() => {}); // Cancellation is expected on release/re-entry.
      } catch (_) { cancelHandoff(); presentationPose = null; }
    };
    let visible = false;
    let homeVisible = !initialQuery?.trim() && !initialPrinting;
    const syncEffects = () => {
      weekly.dataset.weeklyEffectsPaused = String(!visible || !homeVisible || document.hidden ||
        reducedMotion.matches || weekly.dataset.weeklyArtReady === "false");
    };
    const reset = (immediate = false) => {
      if (!immediate && weekly.dataset.weeklyPresentation === "returning" && handoff) return;
      weekly.dataset.weeklyInteracting = "false";
      for (const name of ["--weekly-shadow-x", "--weekly-parallax-x", "--weekly-parallax-y"]) weekly.style.removeProperty(name);
      if (!immediate && presentationPose && !reducedMotion.matches && visible && homeVisible && !document.hidden) {
        const target = presentationPose;
        const current = samplePose();
        cancelHandoff();
        const version = handoffVersion;
        weekly.dataset.weeklyPresentation = "returning";
        try {
          const returning = floating.animate([{ transform: current }, { transform: target }], {
            duration: 550, easing: "cubic-bezier(.2,.7,.25,1)", fill: "forwards"
          });
          handoff = returning;
          const finish = () => {
            if (version !== handoffVersion || handoff !== returning) return;
            cancelHandoff();
            presentationPose = null;
            weekly.dataset.weeklyPresentation = "idle"; // Resume the same paused idle/shadow phase.
          };
          if (returning.finished?.then) returning.finished.then(finish, finish);
          else returning.onfinish = finish;
          return;
        } catch (_) { /* Older/failed animation implementations retain the CSS presentation. */ }
      }
      cancelHandoff();
      presentationPose = null;
      weekly.dataset.weeklyPresentation = "idle";
    };
    const retryArtwork = document.getElementById("card-week-art-retry");
    const artPlaceholder = document.getElementById("card-week-placeholder");
    const artStatus = document.getElementById("card-week-art-status");
    const checkVisibility = () => {
      const rect = stage.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement?.clientHeight || 0;
      const viewportWidth = window.innerWidth || document.documentElement?.clientWidth || 0;
      const rendered = !stage.getClientRects || stage.getClientRects().length > 0;
      visible = !!(rendered && rect.width && rect.height && rect.top < viewportHeight && rect.top + rect.height > 0 && rect.left < viewportWidth && rect.left + rect.width > 0);
      if (visible && weekly.dataset.weeklyArtState === "pending") {
        weekly.dataset.weeklyArtState = "loading";
        if (artStatus) artStatus.textContent = "Loading artwork…";
      }
      if (!visible) reset(true);
      syncEffects();
    };
    let retryingArtwork = false;
    let restoreArtworkFocus = false;
    const artReady = () => {
      const ready = presentation.artworkReady(weeklyImage);
      const failed = !ready && weeklyImage.complete && !weeklyImage.naturalWidth;
      const loading = weekly.dataset.weeklyArtState === "loading";
      if (ready || failed) retryingArtwork = false;
      weekly.dataset.weeklyArtReady = String(ready);
      const state = ready ? "ready" : failed ? "failed" : retryingArtwork ? "retrying" : loading ? "loading" : "pending";
      weekly.dataset.weeklyArtState = state;
      if (artPlaceholder) artPlaceholder.hidden = ready;
      if (artStatus) artStatus.textContent = failed ? "Artwork is unavailable. You can still open the exact printing below."
        : retryingArtwork ? "Retrying artwork…" : state === "loading" ? "Loading artwork…" : "";
      if (retryArtwork) {
        retryArtwork.textContent = failed || retryingArtwork ? "Retry artwork" : "";
        retryArtwork.disabled = retryingArtwork;
        retryArtwork.hidden = !failed && !retryingArtwork;
        if (ready || failed) {
          if (restoreArtworkFocus && [retryArtwork, document.body].includes(document.activeElement)) {
            (ready ? weeklyLink : retryArtwork)?.focus({ preventScroll: true });
          }
          restoreArtworkFocus = false;
        }
      }
      checkVisibility();
    };
    weeklyImage?.addEventListener("load", artReady);
    weeklyImage?.addEventListener("error", artReady);
    retryArtwork?.addEventListener("click", () => {
      restoreArtworkFocus = document.activeElement === retryArtwork;
      retryingArtwork = true;
      const src = new URL(weeklyImage.src);
      src.searchParams.set("retry", Date.now());
      weeklyImage.src = src.href;
      artReady();
    });
    artReady();
    if (typeof IntersectionObserver === "function") {
      // Observer notifications can be queued before a panel/layout change. Measure
      // the stationary stage now instead of trusting an old transformed-shell entry.
      const observer = new IntersectionObserver(checkVisibility, { threshold: 0 });
      observer.observe(stage);
    }
    let visibilityFrame = null;
    const scheduleVisibility = () => {
      if (typeof window.requestAnimationFrame !== "function") { checkVisibility(); return; }
      if (visibilityFrame !== null) return;
      visibilityFrame = window.requestAnimationFrame(() => { visibilityFrame = null; checkVisibility(); });
    };
    window.addEventListener("scroll", scheduleVisibility, { passive: true });
    window.addEventListener("resize", scheduleVisibility, { passive: true });
    window.addEventListener("pageshow", artReady);
    document.addEventListener("visibilitychange", () => { if (document.hidden) reset(true); artReady(); });
    window.addEventListener("manascout:statechange", event => {
      if (["home", "loading", "card"].includes(event.detail?.state)) {
        homeVisible = event.detail.state === "home";
        if (!homeVisible) reset(true);
        artReady();
      }
    });
    // Older MediaQueryList implementations use addListener. Neither hover nor
    // pointer-coarseness is a reduced-motion preference.
    const watchMedia = (media, listener) => {
      if (typeof media.addEventListener === "function") media.addEventListener("change", listener);
      else if (typeof media.addListener === "function") media.addListener(listener);
    };
    watchMedia(reducedMotion, () => { reset(true); artReady(); });
    stage.addEventListener("ms:physical-angle", event => {
      if (!event.detail) { reset(); return; }
      if (reducedMotion.matches || document.hidden || !homeVisible) return;
      if (!visible) return;
      const { x, y, isTouch } = event.detail;
      takeControl();
      weekly.dataset.weeklyInteracting = "true";
      const depth = isTouch ? 1.8 : 5;
      weekly.style.setProperty("--weekly-shadow-x", `${-x * 10}px`);
      weekly.style.setProperty("--weekly-parallax-x", `${x * depth}px`);
      weekly.style.setProperty("--weekly-parallax-y", `${y * depth}px`);
    });
    reset();
    checkVisibility();
  }


  /* ========================================
     END

     No retired tabs, roulette or
     floating dock.

     Search and printing explorer
     remain in app.js.
     ======================================== */

})();
