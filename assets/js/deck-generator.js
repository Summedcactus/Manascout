/* Commander generation V1: bounded candidate pools, explicit roles, atomic model output.
 * Heuristics suggest a starting deck; they do not certify power brackets or combos. */
((root) => {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const pricing = common ? require("./printing-presentation.js") : root.ManaScoutPrinting;
  const model = common ? require("./deck-model.js") : root.ManaScoutDeckModel;
  const rules = common ? require("./deck-rules.js") : root.ManaScoutDeckRules;
  const deckIdentity = common ? require("./deck-identity.js") : root.ManaScoutDeckIdentity;
  const quality = common ? require("./deck-quality.js") : root.ManaScoutDeckQuality;
  const themes = {
    artifacts: { label: "Artifacts", query: '(t:artifact or o:"artifact")', leader: /artifact (?:spells?|cards?|tokens?)|artifacts? you control|whenever[^\n.]*artifact|for each artifact/i, seed: /\bArtifact\b/, support: /artifact|affinity|improvise|metalcraft/i },
    graveyard: { label: "Graveyard", query: '(o:"graveyard" or o:"mill" or o:"discard")', leader: /(?:from|in|into|leave|leaves|your) (?:your |a |the |their )?graveyard|\bmill\b|discard[^\n.]*card/i, support: /graveyard|\bmill\b|discard|dredge|flashback|escape|unearth|surveil/i },
    tokens: { label: "Tokens", query: 'o:"token"', leader: /(?:create|populate|tokens? you control|whenever[^\n.]*token|for each token)/i, support: /token|populate|convoke/i },
    spellslinger: { label: "Spellslinger", query: '(t:instant or t:sorcery or o:"instant" or o:"sorcery" or o:"noncreature spell")', leader: /instant|sorcery|noncreature spell|magecraft|prowess/i, seed: /\bInstant\b|\bSorcery\b/, support: /instant|sorcery|noncreature spell|magecraft|prowess|storm|copy[^\n.]*spell/i },
    aristocrats: { label: "Aristocrats", query: '(o:"sacrifice" or o:"dies" or o:"die")', leader: /(?:whenever|if)[^\n.]*\b(?:dies|die|sacrifice)\b|sacrifice (?:another|a) creature/i, support: /sacrifice|dies|die|create[^\n.]*token|return[^\n.]*creature/i },
    voltron: { label: "Voltron", query: '(t:equipment or t:aura or o:"equipped" or o:"enchanted" or o:"commander")', leader: /equipped|enchanted|auras? you control|equipment|attach|commander[^\n.]*(?:damage|\+\d)/i, seed: /\bEquipment\b|\bAura\b/, support: /equipment|aura|equipped|enchanted|attach|double strike|hexproof|indestructible|commander/i },
    ramp: { label: "Ramp", query: '(o:"landfall" or o:"land" or o:"mana")', leader: /landfall|lands? (?:you control|enters?|cards?)|additional land|mana[^\n.]*(?:double|twice)|double[^\n.]*mana/i, seed: /\bLand\b/, support: /landfall|lands?|mana|\{[WUBRGC]\}/i },
    aggro: { label: "Aggro", query: '(t:creature or o:"creatures you control")', leader: /(?:whenever[^\n.]*attack|creatures? you control[^\n.]*(?:\+|haste|trample)|combat damage|extra combat)/i, support: /attack|combat|haste|trample|double strike|creatures you control/i },
    control: { label: "Control", query: '(o:"counter target" or o:"draw" or o:"destroy" or o:"exile")', leader: /counter[^\n.]*spell|whenever[^\n.]*draw|opponents?[^\n.]*can[’']t|opponents?[^\n.]*cast[^\n.]*cost/i, support: /counter target|destroy|exile|draw|opponents?[^\n.]*can[’']t/i },
    combo: { label: "Combo", query: '(o:"untap" or o:"copy" or o:"sacrifice" or o:"return")', leader: /untap|copy[^\n.]*spell|sacrifice (?:another|a)|return[^\n.]*graveyard/i, support: /untap|copy|sacrifice|return[^\n.]*graveyard|you win|loses the game/i }
  };
  const abort = () => { throw Object.assign(Error("Generation cancelled. Your deck is unchanged."), { name: "AbortError" }); };
  const check = signal => { if (signal?.aborted) abort(); };
  const text = c => c.rulesText || c.frontText || "";
  const land = c => /\bLand\b/.test(c.frontType);
  const basic = c => /\bBasic\b/.test(c.frontType) && land(c);
  const creature = c => /\bCreature\b/.test(c.frontType);
  const mv = c => Number(c.manaValue);
  const normal = s => String(s).normalize("NFC").toLowerCase();
  const identity = c => Array.isArray(c.colorIdentity) ? c.colorIdentity : [];
  const fits = (c, colors) => Array.isArray(c.colorIdentity) && c.colorIdentity.every(color => colors.includes(color));
  function context(deck) {
    if (deck.format !== "commander" || !deck.selection) return null;
    const seed = deck.entries.find(e => e.printingId === deck.selection.printingId && e.finish === deck.selection.finish && e.zone === "commander") || deck.entries.find(e => e.printingId === deck.selection.printingId && e.finish === deck.selection.finish && e.zone === "main");
    if (!seed || !deck.cards[seed.printingId]) return null;
    return { seed, commanders: deck.entries.filter(e => e.zone === "commander") };
  }
  function needsConfirmation(deck) {
    const ctx = context(deck); if (!ctx) return false;
    const keep = new Set([...ctx.commanders.map(e => e.key), ctx.seed.key]);
    return deck.entries.some(e => !keep.has(e.key) || e.quantity !== 1);
  }
  function affinity(card, theme, leader = false) {
    const def = themes[theme]; if (!def) return 0;
    const t = text(card);
    if (leader) return def.leader.test(card.frontText || "") ? 4 : 0;
    let score = def.support.test(t) ? 2 : 0;
    if (def.seed?.test(card.frontType)) score += 3;
    if (theme === "tokens" && /create[^\n.]*token|populate/i.test(t)) score += 3;
    if (theme === "graveyard" && /mill|dredge|flashback|escape|unearth|return[^\n.]*graveyard/i.test(t)) score += 3;
    if (theme === "aristocrats" && /sacrifice (?:a|another)|whenever[^\n.]*(?:dies|die)|create[^\n.]*creature token/i.test(t)) score += 3;
    if (theme === "aggro" && creature(card) && (mv(card) <= 3 || /haste|trample|attack|combat/i.test(t))) score += 2;
    if (theme === "spellslinger" && /\bInstant\b|\bSorcery\b/.test(card.frontType)) score += 2;
    return score;
  }
  function infer(cards, leader = true) {
    return Object.keys(themes).map(key => ({ key, score: cards.reduce((n, c) => n + affinity(c, key, leader), 0) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  }
  function strategies(deck) {
    const ctx = context(deck); if (!ctx) return [];
    const cards = ctx.commanders.length ? ctx.commanders.map(e => deck.cards[e.printingId]) : [deck.cards[ctx.seed.printingId]];
    return deckIdentity.analyse(cards).styles.map(x => ({ value: x.key, label: x.label, confidence: x.confidence, evidence: x.evidence }));
  }
  function options(input = {}) {
    const o = { primaryStyle: input.primaryStyle || "", secondaryStyle: input.secondaryStyle || "", tertiaryStyle: input.tertiaryStyle || "", priorities: deckIdentity.priorities(input.priorities), bracket: Number(input.bracket ?? 2), budget: input.budget === "" || input.budget == null ? null : Number(input.budget), strategy: input.strategy || "auto", curve: input.curve || "balanced", randomness: input.randomness || "reliable" };
    if (!Number.isInteger(o.bracket) || o.bracket < 1 || o.bracket > 5 || (o.budget !== null && (!Number.isFinite(o.budget) || o.budget < 1 || o.budget > 100000)) || (o.strategy !== "auto" && !deckIdentity.definition(o.strategy)) || !["low", "balanced", "high"].includes(o.curve) || !["reliable", "mixed", "wild"].includes(o.randomness)) throw Error("Choose valid deck options. Budgets must be between £1 and £100,000.");
    return o;
  }
  function roles(c, strategy) {
    const t = text(c), r = deckIdentity.infrastructure(c);
    if(land(c))return r;
    if (affinity(c, strategy) >= 2) r.add("synergy");
    if (/you win the game|loses? the game|each opponent[^\n.]*loses?|damage to each opponent|creatures you control get \+|double strike|extra combat|trample/i.test(t) || (creature(c) && mv(c) >= 5 && affinity(c, strategy) >= 2)) r.add("payoff");
    if (/create[^\n.]*token|mill|sacrifice (?:a|another)|discard|untap|equip|cost[^\n.]*less/i.test(t) && r.has("synergy")) r.add("enabler");
    return r;
  }
  function powerAllowed(c, o) {
    const t = text(c);
    if (o.bracket <= 2 && (/search your library for (?:a|any) card\b/i.test(t) || /extra turn|you win the game|loses the game|(?:destroy|exile) all[^\n.]*\blands?\b|(?:destroy|exile) all permanents|destroy (?:all|target) lands?|each player sacrifices?[^\n.]*lands?|sacrifice all lands/i.test(t) || (mv(c) <= 1 && /\bArtifact\b/.test(c.frontType) && /\badd (?:\{|one mana|two mana|three mana|an amount of|mana)/i.test(t)))) return false;
    return true;
  }
  function validCard(c, client) {
    if (!c || !c.oracleId) return false;
    try {
      const d = model.add(model.createDeck(), c);
      return !rules.validate(d, client).issues.some(i => !["size", "commander-missing"].includes(i.code));
    } catch { return false; }
  }
  function estimate(deck, rates) {
    let total = 0, unknown = 0;
    for (const e of deck.entries) {
      const value = pricing.priceValue(deck.cards[e.printingId], e.finish, rates);
      if (value === null) unknown += e.quantity;
      else total += value * e.quantity;
    }
    return { total: Number(total.toPrecision(15)), unknown };
  }
  function targets(commanders, o, strategy) {
    const high = Math.max(...commanders.map(mv));
    const lands = deckIdentity.landTarget(commanders,{curve:o.curve,bracket:o.bracket,primaryStyle:strategy});
    return { land: lands, ramp: high >= 6 || strategy === "ramp" ? 12 : 9, draw: 10, interaction: strategy === "control" ? Math.max(11, 6 + o.bracket) : 6 + o.bracket, wipe: strategy === "aggro" ? 1 : 2, protection: strategy === "voltron" ? 5 : 3, recursion: ["graveyard", "aristocrats"].includes(strategy) ? 6 : 2, synergy: 20, enabler: 8, payoff: 5 };
  }
  async function generate(deck, input, { client, signal, random = Math.random, progress = () => {} } = {}) {
    const ctx = context(deck); if (!ctx) throw Error("In Commander, assign the selected printing as a commander or add it to the 99 first.");
    if (!client?.candidates || !client.refresh) throw Error("Generation is unavailable in this browser. Your deck is unchanged.");
    const o = options(input); check(signal);
    const at = async (stage, task) => { try { return await task(); } catch(error) { if(error.name!=="AbortError")error.stage=stage; throw error; } };
    // Preserve exact IDs, finishes and assignments; refresh records without mutating the input.
    progress("Checking the seed and commander data…");
    const keep = [...ctx.commanders, ...(!ctx.commanders.some(e => e.key === ctx.seed.key) ? [ctx.seed] : [])];
    const records = await at("Seed/commander data", () => (client.ensure || client.refresh)([...new Map(keep.map(e => [e.printingId, deck.cards[e.printingId]])).values()], { signal })); check(signal);
    const fresh = new Map(records.map(c => [c.id, c]));
    let candidate = model.createDeck({ id: deck.id, name: deck.name });
    for (const e of keep) {
      const c = fresh.get(e.printingId);
      if (!c || !c.availableFinishes.includes(e.finish)) throw Error("The seed or commander printing could not be rechecked with its saved finish. Your deck is unchanged.");
      candidate = model.add(candidate, c, { finish: e.finish, zone: e.zone, quantity: e.quantity, ...(e.identityChoices?{identityChoices:e.identityChoices}:{}) });
    }
    if(Object.values(candidate.cards).some(c=>!powerAllowed(c,o)))throw Error("A preserved seed/commander conflicts with the requested bracket filters. Choose another target or seed; your deck is unchanged.");
    if(o.priorities.combo==="none"&&deckIdentity.packages.some(p=>p.cards.every((name,i)=>Object.values(candidate.cards).some(c=>c.name===name&&p.checks[i].test(text(c))))))throw Error("The preserved seed/commander already contains a catalogued combo pair. Change Combo None or choose another seed; your deck is unchanged.");
    const seed = fresh.get(ctx.seed.printingId);
    let commanders = candidate.entries.filter(e => e.zone === "commander").map(e => candidate.cards[e.printingId]);
    let strategy = o.strategy;
    const rates = o.budget === null ? null : await client.exchangeRates({ signal });
    check(signal);
    const priceCache = new WeakMap();
    function price(c) {
      if (!rates) return 0;
      if (!priceCache.has(c)) priceCache.set(c, pricing.priceValue(c, c.finish, rates));
      return priceCache.get(c);
    }
    const paid = c => price(c) !== null;
    if (o.budget !== null) {
      const seedCost = estimate(candidate, rates);
      if (seedCost.unknown || seedCost.total >= o.budget) throw Error(seedCost.unknown ? "Price unavailable for a preserved seed or commander finish. Retry later, choose No limit or change the seed." : "The preserved seed/commanders already use the budget. Increase it or choose No limit.");
    }
    if (!commanders.length) {
      const detected = infer([seed], false).filter(x => x.score >= 3);
      const hints = strategy === "auto" ? detected.slice(0, 3).map(x => x.key) : detected.some(x => x.key === strategy) ? [strategy] : [];
      if (!hints.length) throw Error("No confident mechanical theme was found for this seed. Choose a commander manually, then generate around it.");
      progress("Finding a mechanically compatible commander…");
      const color = identity(seed).join("").toLowerCase();
      const query = `is:commander ${color ? `id>=${color}` : ""} (${hints.map(k => themes[k].query).join(" or ")})`;
      const pool = await client.candidates(query, { signal, pages: 1, order: o.budget === null ? "edhrec" : "eur" }); check(signal);
      const ranked = pool.filter(c => validCard(c, client) && fits(seed, identity(c)) && c.oracleId !== seed.oracleId && normal(c.name) !== normal(seed.name) && !rules.background(c) && !rules.colorChoice(c) && paid(c)).map(c => {
        const matches = hints.filter(k => affinity(c, k, true) >= 4 && affinity(seed, k) >= 3);
        const extra = identity(c).filter(x => !identity(seed).includes(x)).length;
        return { c, matches, score: matches.length * 8 - extra * 2 - price(c) };
      }).filter(x => x.matches.length).sort((a, b) => b.score - a.score);
      let chosen;
      for (const item of ranked.slice(0, 4)) {
        if (o.budget !== null && estimate(candidate, rates).total + price(item.c) > o.budget * .45) continue;
        if (await at("Commander selection", () => client.commanderEligibility(item.c, { signal }))) { chosen = item; break; }
        check(signal);
      }
      check(signal);
      if (!chosen) throw Error("No confidently synergistic, legal commander was found in the candidate pool. Select a commander manually and retry.");
      commanders = [chosen.c];
      candidate = model.add(candidate, chosen.c, { zone: "commander" });
      if (strategy === "auto") strategy = chosen.matches[0];
    }
    for (const c of commanders) if (!rules.background(c)) { await at("Commander eligibility", () => client.commanderEligibility(c, { signal })); check(signal); }
    const precheck = rules.validate(candidate, client);
    const blocking = precheck.issues.find(i => i.code !== "size");
    if (blocking) throw Error(`The preserved seed/commander configuration needs correction: ${blocking.message}`);
    const colors = [...new Set(commanders.flatMap(identity))];
    if (strategy === "auto") strategy = infer(commanders, true)[0]?.key || (creature(commanders[0]) ? "aggro" : "control");
    if (o.strategy !== "auto" && !deckIdentity.analyse(commanders).styles.some(x => x.key === strategy) && affinity(seed, strategy) < 3) throw Error("That strategy is not a confident match for the seed or commander. Use Auto or another listed strategy.");
    const analysis = deckIdentity.analyse(commanders);
    const styles = deckIdentity.selection(analysis, { ...o, strategy: o.strategy === "auto" ? "auto" : strategy });
    strategy = styles[0];
    const styleDefinition = deckIdentity.definition(strategy);
    const composition = deckIdentity.plan(commanders, styles, o.priorities, o.curve);
    const target = { ...targets(commanders, o, strategy), ...composition.minima };
    if (styles.some(k => ["lands","landfall"].includes(k))) target.land = Math.max(target.land, o.curve === "low" ? 38 : 40);
    composition.minima.land = target.land;
    if(styles.some(k=>["lands","landfall"].includes(k)))composition.minima.landEntry=target.landEntry={loose:8,balanced:10,strict:12}[o.priorities.adherence];
    if(styles.includes("spellslinger"))composition.minima.spell=target.spell=Math.max(quality.thresholds.instant,composition.minima.spell||0);
    // Each tribal target counts that creature subtype, never incidental Oracle mentions.
    const classifications = new WeakMap();
    const classify = c => {
      if(classifications.has(c))return classifications.get(c);
      const result = roles(c, strategy);
      for(const role of deckIdentity.classify(c,{styles}))result.add(role);
      classifications.set(c,result);
      return result;
    };
    const ci = colors.length ? `id<=${colors.join("").toLowerCase()}` : "id=c";
    const base = `${ci} -t:land`;
    const order = o.budget === null ? "edhrec" : "eur";
    // A price-only sort on every pool crowds out useful spells with low-cost bulk.
    // Keep price-ordered alternatives for scarce slots, including secondary themes.
    const utilityOrder = o.budget === null || o.budget - estimate(candidate, rates).total >= 100 ? "edhrec" : "eur";
    // At most 13 role and commander pages, plus up to five basic recoveries; never fetch each card separately.
    const supportedPackages = o.priorities.combo === "none" ? [] : deckIdentity.packages.filter(p=>styles.some(k=>p.styles.includes(k)));
    const extraQueries = styles.filter(Boolean).slice(1).map(k=>deckIdentity.definition(k).query);
    if(o.priorities.combo!=="none")extraQueries.push('(o:untap or o:copy or o:"return")', ...supportedPackages.flatMap(p=>p.cards.map(name=>`!"${name}"`)));
    const queries = [
      { q: `${ci} t:basic t:land -t:snow`, order: "name" },
      { q: `${ci} t:land -t:basic`, order },
      { q: `${base} (o:"add" or o:"search your library" or o:"additional land")`, order: "edhrec" },
      { q: `${base} (o:"draw" or o:"look at" or o:"exile the top")`, order: "edhrec" },
      { q: `${base} (o:"destroy" or o:"exile" or o:"counter target" or o:"damage to")`, order: utilityOrder },
      { q: `${base} (o:"destroy all" or o:"exile all" or o:"each creature gets" or o:"damage to each creature")`, order },
      { q: `${base} (o:"hexproof" or o:"indestructible" or o:"graveyard" or o:"phase out")`, order: utilityOrder },
      { q: `${base} ${styleDefinition.query}`, order: utilityOrder, pages: 2 },
      ...(extraQueries.length ? [{ q: `${base} (${extraQueries.join(" or ")})`, order }] : []),
      { q: `${base} (o:"each opponent" or o:"creatures you control get" or o:"trample" or o:"double strike" or o:"win the game")`, order: utilityOrder }
    ];
    // A high ramp preference needs cheap, reusable sources, not just cards
    // mentioning mana in combat or on the reverse face.
    if (o.priorities.ramp === "heavy") {
      queries.push({ q: base + ' mv<=3 (o:"{T}: Add" or o:"basic land card")', order });
    }
    const found = new Map();
    for (let i = 0; i < queries.length; i++) {
      check(signal); progress(`Loading role pool ${i + 1}/${queries.length} · ${i}/${queries.length} complete…`);
      const q = queries[i];
      const cards=await at(`Role pool ${i + 1}/${queries.length}`, () => client.candidates(q.q, { signal, pages: q.pages || 1, order: q.order })); check(signal);
      for (const c of cards) found.set(c.id, c);
      if(found.size>2100)throw Error("The bounded candidate limit was exceeded. Your deck is unchanged.");
      progress(`Role pools ${i + 1}/${queries.length} complete.`);
    }
    check(signal); progress("Selecting cards and checking deck identity targets…");
    await new Promise(resolve=>setTimeout(resolve,0)); check(signal);
    const used = new Set(Object.values(candidate.cards).map(c => c.oracleId));
    const usedNames = new Set(Object.values(candidate.cards).map(c => normal(c.name)));
    // No land destruction, extra turns or one-mana accelerants are slipped into casual targets.
    let pool = [...found.values()].filter(c => fits(c, colors) && validCard(c, client) && paid(c) && powerAllowed(c, o) && (o.priorities.tutors !== "none" || !deckIdentity.features(c).has("tutor")));
    const optimistic=quality.composition({entries:pool.map(c=>({printingId:c.id,quantity:1,zone:"main"})),cards:Object.fromEntries(pool.map(c=>[c.id,c]))});
    // Fourteen Dragons somewhere in a search result do not support a Dragon
    // discount in a Goblin deck. Restrict tribal dependencies before scoring.
    const tribes = new Set([...styles, ...analysis.styles.map(s => s.key)]
      .filter(key => key?.startsWith("tribal:")).map(key => "tribe:" + key.slice(7)));
    pool = pool.filter(c => {
      const profile = quality.profile(c);
      return profile.deps.every(d => !d.startsWith("tribe:") || tribes.has(d)) &&
        quality.supported(profile, optimistic).length === 0;
    });
    const roleMap = new Map(pool.map(c => [c.id, classify(c)]));
    const useful = c => [...roleMap.get(c.id)].some(role=>(target[role]||0)>0);
    const jitter = new Map(pool.map(c => [c.id, random() * (o.randomness === "wild" ? 3 : o.randomness === "mixed" ? 1.2 : .15)]));
    const counts = () => {
      const result = Object.fromEntries(Object.keys(target).map(k => [k, 0]));
      for (const e of candidate.entries.filter(e => e.zone === "main")) for (const r of classify(candidate.cards[e.printingId])) result[r] = (result[r] || 0) + e.quantity;
      return result;
    };
    function add(c) {
      candidate = model.add(candidate, c); used.add(c.oracleId); usedNames.add(normal(c.name));
    }
    function available(c) {
      return !used.has(c.oracleId) && !usedNames.has(normal(c.name)) && (o.priorities.combo !== "none" || !deckIdentity.packageConflict(c,Object.values(candidate.cards)));
    }
    const basics = pool.filter(basic);
    const basicMap = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest" };
    const needed = colors.length ? colors : ["C"];
    const chosenBasics = needed.map(color => basics.filter(c => color === "C" ? c.name === "Wastes" : c.name === basicMap[color]).sort((a, b) => price(a) - price(b))[0]);
    // Unique-card search may pick an unpriced promo. Look up one exact page
    // per missing basic. In unlimited builds an outage may leave an explicitly
    // unpriced legal representative, but cannot cause an unnecessary failure.
    const quoted = c => ["GBP", "EUR", "USD"].some(currency =>
      pricing.referencePrice(c, c.finish, currency) !== null);
    for (const [i, color] of needed.entries()) {
      const fallback = chosenBasics[i];
      if (fallback && (o.budget !== null || quoted(fallback))) continue;
      const name = basicMap[color] || "Wastes";
      progress("Checking alternative " + name + " prices…");
      let options;
      try {
        options = await at(name + " editions", () =>
          client.candidates('!"' + name + '" t:basic t:land', { signal, prints: true, order: "eur", pages: 1 }));
      } catch (error) {
        if (!fallback || error.name === "AbortError" || signal?.aborted || !error.retryable) throw error;
        continue;
      }
      check(signal);
      const original = [...found.values()].find(c => basic(c) && c.name === name);
      chosenBasics[i] = options.filter(c => basic(c) && c.name === name &&
        (!original || original.oracleId === c.oracleId) && fits(c, colors) && validCard(c, client) &&
        quoted(c) && paid(c) && powerAllowed(c, o)).sort((a, b) => price(a) - price(b))[0] || fallback;
    }
    if (chosenBasics.some(c => !c)) throw Error("A suitable current basic-land printing or its budget price is missing. Your deck is unchanged.");
    const basicPrice = Math.min(...chosenBasics.map(price));
    const basicReserve = chosenBasics.reduce((n, c) => n + price(c), 0) + Math.max(0, target.land - chosenBasics.length) * basicPrice;
    // Reserve room for remaining cards; the final estimate is checked again after refresh.
    // Only additions and swaps change the immutable candidate. Estimate once per
    // revision, not once per possible incoming spell. Always reprice after refresh.
    let pricedCandidate, subtotal;
    function affordable(c, reserve = 0) {
      if (o.budget === null) return true;
      if (candidate !== pricedCandidate) {
        subtotal = estimate(candidate, rates).total;
        pricedCandidate = candidate;
      }
      const value = price(c);
      return value !== null && subtotal + value + reserve <= o.budget;
    }
    const selectedPackages=[];
    const packageIds=new Set();
    for(const pack of supportedPackages) {
      if(selectedPackages.length >= (o.priorities.combo==="heavy"?2:1))break;
      const cards=pack.cards.map((name,i)=>pool.find(c=>c.name===name && pack.checks[i].test(text(c))));
      if(cards.some(c=>!c))continue;
      const missing=cards.filter(c=>!used.has(c.oracleId));
      if(missing.some(c=>!available(c)) || (o.budget!==null && estimate(candidate,rates).total+missing.reduce((n,c)=>n+price(c),0)+basicReserve>o.budget))continue;
      for(const c of missing)add(c);
      cards.forEach(c=>packageIds.add(c.id));
      selectedPackages.push({id:pack.id,requires:pack.requires});
    }
    // First build spells so the basic allocation can follow their actual coloured mana symbols.
    const spellsNeeded = 100 - commanders.length - target.land;
    let picks=0;
    while (model.count(candidate, "main") - counts().land < spellsNeeded) {
      if(picks++ % 8 === 0){await new Promise(resolve=>setTimeout(resolve,0));check(signal);}
      check(signal);
      const have = counts();
      const supportContext=quality.prepareScore(candidate);
      const choices = pool.filter(c => !land(c) && available(c) && useful(c) && affordable(c, basicReserve));
      const slots = spellsNeeded - model.count(candidate, "main") + have.land;
      // Do not spend the last pounds on one spell when cheaper role cards can
      // still fill the remaining slots. This lower bound never assumes free copies.
      let floor = 0, cutoff = 0;
      if (o.budget !== null && slots > 1 && choices.length >= slots) {
        const prices = choices.map(price).sort((a,b) => a - b);
        floor = prices.slice(0, slots - 1).reduce((sum, value) => sum + value, 0);
        cutoff = prices[slots - 1];
      }
      let best = null, bestScore = -Infinity;
      for (const c of choices) {
        if (floor && !affordable(c, basicReserve + floor + Math.max(0, cutoff - price(c)))) continue;
        const rs = roleMap.get(c.id);
        let score = 0;
        for (const r of rs) {
          if (have[r] < target[r]) score += (1 - have[r] / target[r]) * (composition.minima[r] ? 24 * (composition.weights[r] || 4) : 3);
          // Surplus infrastructure cannot crowd out the theme after its priority is met.
          else if (["ramp","draw","interaction","wipe","protection","tutor"].includes(r)) score -= 2 + (have[r] - target[r]) * .5;
        }
        score += styles.reduce((n,key,i)=>n+(key && Object.keys(deckIdentity.definition(key).components).some(r=>rs.has(r)&&have[r]<composition.minima[r]) ? [3,1.5,.7][i] : 0),0);
        const curve = o.curve === "low" ? 2.8 - o.bracket * .1 : o.curve === "high" ? 5 - o.bracket * .15 : 4 - o.bracket * .25;
        score -= Math.max(0, mv(c) - curve) * (.45 + o.bracket * .13);
        if (o.bracket >= 3 && /search your library for (?:a|any) card\b|untap|copy[^\n.]*spell/i.test(text(c))) score += (o.bracket - 2) * .55;
        const rank = c.edhrecRank || 100000;
        score += o.randomness === "reliable" ? Math.max(0, 2 - Math.log10(rank) / 2.5) : o.randomness === "wild" ? Math.min(1, Math.log10(rank) / 5) : 0;
        score += quality.score(c,supportContext)+quality.overlap(c,styles)+quality.curveScore(c,supportContext,o.curve);
        const mechanics=quality.profile(c);
        if (have.ramp < target.ramp && rs.has("ramp")) score += mv(c) <= 3 ? 6 : -3;
        if(have.draw<target.draw&&!quality.supported(mechanics,supportContext.counts).length)score+=mechanics.drawKind.includes("engine")?1.5:mechanics.drawKind==="card advantage"?1:0;
        if(mechanics.blocksGraveyard&&styles.includes("graveyard"))score-=25;
        if(mechanics.tutorKind==="equipment"&&styles.includes("voltron")||mechanics.tutorKind==="creature"&&styles.some(k=>k.startsWith("tribal:")))score+=1.5;
        if(quality.profile(c).outlet&&(have.outlet||0)>=Math.max(3,target.outlet||3))score-=4+Math.max(0,(have.outlet||0)-(target.outlet||3))*1.5;
        score += jitter.get(c.id);
        if (o.budget !== null) {
          const remaining = Math.max(1, o.budget - subtotal - basicReserve);
          const perSlot = remaining / Math.max(1, slots);
          score -= price(c) * Math.min(1.5, 1 / perSlot);
          if (perSlot >= 1 && o.randomness === "reliable" && rank < 1000) score += 2;
        }
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (!best) throw Error("The bounded candidate pools cannot fill a coherent deck within these options. Try Auto, a higher budget or another commander. Your deck is unchanged.");
      add(best);
    }
    if(o.priorities.ramp==="normal"&&(quality.analyse(candidate).average||0)>4)composition.minima.ramp=target.ramp=Math.max(12,target.ramp);
    // Repair deficits by swapping a non-seed spell only when total target shortfall falls.
    const spellPlan={...composition,minima:Object.fromEntries(Object.entries(composition.minima).filter(([r])=>!["land","landUtility"].includes(r)))};
    let repairs = 0;
    while (deckIdentity.shortfall(spellPlan,counts()) > 0 && repairs < 100) {
      check(signal); progress("Rebalancing deck identity targets…");
      await new Promise(resolve=>setTimeout(resolve,0)); check(signal);
      const incoming=pool.filter(c=>!land(c)&&available(c));
      const outgoing=candidate.entries.filter(e=>e.zone==="main"&&e.printingId!==seed.id&&!packageIds.has(e.printingId)&&!land(candidate.cards[e.printingId]));
      const currentPrice=o.budget===null?0:estimate(candidate,rates).total;
      const swap=deckIdentity.bestSwap(spellPlan,counts(),
        incoming.map(c=>({key:c.id,roles:roleMap.get(c.id)})),
        outgoing.map(e=>({key:e.key,roles:classify(candidate.cards[e.printingId])})),
        (add,remove)=>(o.priorities.combo!=="none"||!deckIdentity.packageConflict(found.get(add.key),Object.values(candidate.cards).filter(c=>c.id!==candidate.entries.find(e=>e.key===remove.key).printingId))) && (o.budget===null || currentPrice-price(candidate.cards[candidate.entries.find(e=>e.key===remove.key).printingId])+price(found.get(add.key))+basicReserve<=o.budget));
      if(!swap)break;
      const removed=candidate.cards[candidate.entries.find(e=>e.key===swap.outgoing).printingId];
      candidate=model.setQuantity(candidate,swap.outgoing,0);
      used.delete(removed.oracleId);usedNames.delete(normal(removed.name));add(found.get(swap.incoming));repairs++;
    }
    const missing=Object.entries(composition.minima).filter(([role,n])=>!["land","landUtility"].includes(role)&&(counts()[role]||0)<n);
    if(missing.length)throw Error(`Not enough verified cards to meet ${styleDefinition.label} composition targets (${missing.map(([r,n])=>`${r}: ${counts()[r]||0}/${n}`).join(", ")}). Try lighter priorities, another style or a higher budget. Your deck is unchanged.`);
    // Prefer basics; reserve up to eight useful fixing/utility lands for coloured decks.
    // A mono-colour deck gains little from paying a land drop to fix another colour.
    const nonbasics = pool.filter(c => land(c) && !basic(c) && available(c) &&
      (colors.length !== 1 || !/sacrifice it unless you pay|\{1\}, \{T\}: Add one mana of any color/i.test(text(c))) && !/destroy target land|sacrifice[^\n.]*destroy[^\n.]*land/i.test(text(c)) && /add \{|any color|any colour|search your library[^\n.]*land/i.test(text(c))).sort((a, b) => ((composition.minima.landUtility ? Number(classify(b).has("landUtility"))-Number(classify(a).has("landUtility")) : 0) || price(a) - price(b) || (a.edhrecRank || 100000) - (b.edhrecRank || 100000)));
    for (const c of nonbasics.slice(0, colors.length > 1 ? 8 : 3)) if (counts().land < target.land && affordable(c, (target.land - counts().land - 1) * basicPrice)) add(c);
    const weights = Object.fromEntries(needed.map(color => [color, 1]));
    for (const e of candidate.entries) for (const color of needed) weights[color] += ((candidate.cards[e.printingId].manaCost || "").match(new RegExp(`\\{[^}]*${color}[^}]*\\}`, "g")) || []).length * e.quantity;
    const allocated = Object.fromEntries(needed.map(color => [color, 0]));
    // Never meet a tight budget by silently omitting a required colour's basics.
    for (let i = 0; i < chosenBasics.length; i++) {
      const c = chosenBasics[i];
      if (!affordable(c)) throw Error("The budget cannot cover every required basic-land colour. Your deck is unchanged.");
      add(c); allocated[needed[i]]++;
    }
    while (model.count(candidate) < 100) {
      check(signal);
      const choices = chosenBasics.map((c, i) => ({ c, color: needed[i] })).filter(x => affordable(x.c, (99 - model.count(candidate)) * basicPrice)).sort((a, b) => allocated[a.color] / weights[a.color] - allocated[b.color] / weights[b.color]);
      if (!choices.length) throw Error("The mana base exceeds the available budget. Your deck is unchanged.");
      const { c, color } = choices[0]; add(c); allocated[color]++;
    }
    // Separate dependency repair: fixed pool, at most twelve accepted swaps.
    // Preserve seed/package IDs, all composition minima, colours, prices and singleton rules.
    const supportCounts=state=>{const n=quality.composition(state),result={};for(const e of state.entries.filter(e=>e.zone==="main"))for(const role of quality.effectiveRoles(state.cards[e.printingId],classify(state.cards[e.printingId]),n))result[role]=(result[role]||0)+e.quantity;return result;};
    const qualityDebt=state=>{const q=quality.analyse(state,{styles,priorities:o.priorities,curve:o.curve});return {q,debt:quality.dependencyDebt(q)+deckIdentity.shortfall(composition,supportCounts(state))};};
    let strategicRepairs=0,currentQuality=qualityDebt(candidate);
    while(currentQuality.debt>0&&strategicRepairs<12){
      check(signal);progress(`Checking package support · repair ${strategicRepairs+1}/12…`);await new Promise(r=>setTimeout(r,0));check(signal);
      const context=quality.prepareScore(candidate);
      const incoming=pool.filter(c=>!land(c)&&available(c)).sort((a,b)=>quality.score(b,context)-quality.score(a,context)).slice(0,60);
      const broken=new Set(currentQuality.q.unsupported.map(x=>x.id));
      const rawCounts=counts(),essential=e=>[...classify(candidate.cards[e.printingId])].reduce((n,r)=>n+Math.max(0,(composition.minima[r]||0)-((rawCounts[r]||0)-e.quantity))*(composition.weights[r]||4),0);
      const outgoing=candidate.entries.filter(e=>e.zone==="main"&&!land(candidate.cards[e.printingId])&&e.printingId!==seed.id&&!packageIds.has(e.printingId)).sort((a,b)=>Number(broken.has(b.printingId))-Number(broken.has(a.printingId))||essential(a)-essential(b)).slice(0,12);
      let best=null,bestDebt=currentQuality.debt;
      for(const c of incoming){for(const e of outgoing){
        if(o.priorities.combo==="none"&&deckIdentity.packageConflict(c,Object.values(candidate.cards).filter(x=>x.id!==e.printingId)))continue;
        let next=model.add(model.setQuantity(candidate,e.key,0),c);
        if(o.budget!==null&&estimate(next,rates).total>o.budget)continue;
        const raw={};for(const x of next.entries.filter(x=>x.zone==="main"))for(const r of classify(next.cards[x.printingId]))raw[r]=(raw[r]||0)+x.quantity;
        if(Object.entries(composition.minima).some(([r,n])=>(raw[r]||0)<n))continue;
        const checked=qualityDebt(next);
        if(checked.debt<bestDebt){bestDebt=checked.debt;best={next,checked,added:c,removed:candidate.cards[e.printingId]};}
      }}
      if(!best)break;
      candidate=best.next;used.delete(best.removed.oracleId);usedNames.delete(normal(best.removed.name));used.add(best.added.oracleId);usedNames.add(normal(best.added.name));currentQuality=best.checked;strategicRepairs++;
    }
    if(currentQuality.debt>0)throw Error(`The bounded pools cannot support the proposed strategy package (${currentQuality.q.unsupported.slice(0,3).map(x=>x.name+": "+x.missing.join("/")).join(", ")||"conditional infrastructure shortfall"}). Try a compatible style or lighter priorities. Your deck is unchanged.`);
    check(signal); progress("Refreshing selected printings · final checks pending…");
    const refreshed = await at("Final printing refresh", () => client.refresh(Object.values(candidate.cards), { signal })); check(signal);
    if (new Set(refreshed.map(c => c.id)).size !== Object.keys(candidate.cards).length || Object.keys(candidate.cards).some(id => !refreshed.some(c => c.id === id))) throw Error("Some generated printing records could not be rechecked. Your deck is unchanged.");
    candidate = model.replaceRecords(candidate, refreshed);
    for (const c of candidate.entries.filter(e => e.zone === "commander").map(e => candidate.cards[e.printingId])) if (!rules.background(c)) { await at("Commander eligibility", () => client.commanderEligibility(c, { signal })); check(signal); }
    candidate = model.select(candidate, candidate.cards[ctx.seed.printingId], ctx.seed.finish);
    progress("Checking final commander eligibility, construction and deck identity…");
    const validation = rules.validate(candidate, client);
    if (!validation.complete) throw Error(`Generation did not pass the existing construction checks: ${validation.issues[0]?.message || validation.label} Your deck is unchanged.`);
    const currentAnalysis=deckIdentity.analyse(candidate.entries.filter(e=>e.zone==="commander").map(e=>candidate.cards[e.printingId]));
    if(styles.filter(Boolean).some(k=>!currentAnalysis.styles.some(s=>s.key===k)))throw Error("Refreshed commander text no longer supports the selected identity. Your deck is unchanged.");
    // Fresh Oracle data must still meet composition targets, not just construction legality.
    const finalCounts=counts();
    for(const pack of selectedPackages) {
      const def=deckIdentity.packages.find(p=>p.id===pack.id);
      if(def.cards.some((name,i)=>!Object.values(candidate.cards).some(c=>c.name===name&&def.checks[i].test(text(c)))))throw Error("A combo suggestion changed during refresh. Your deck is unchanged.");
    }
    if(Object.entries(composition.minima).some(([r,n])=>(finalCounts[r]||0)<n))throw Error("Refreshed card data no longer meets the deck identity targets. Your deck is unchanged.");
    const finalQuality=quality.analyse(candidate,{styles,priorities:o.priorities,curve:o.curve});
    const verifiedSupport=supportCounts(candidate);
    if(finalQuality.unsupported.length||Object.entries(composition.minima).some(([r,n])=>(verifiedSupport[r]||0)<n))throw Error("Refreshed Oracle data no longer meets dependency/support requirements. Your deck is unchanged.");
    const cost = rates ? estimate(candidate, rates) : null;
    if (cost && (cost.unknown || cost.total > o.budget)) throw Error("Current pricing could not confirm the selected budget after the final check. Your deck is unchanged; try No limit or a higher budget.");
    check(signal); progress("Generation complete · all construction and identity checks passed.");
    return { deck: model.edit(deck, { entries: candidate.entries, cards: candidate.cards, selection: candidate.selection,
        generation: { version:1, primaryStyle:styles[0], secondaryStyle:styles[1], tertiaryStyle:styles[2], priorities:o.priorities, targets:composition.minima, counts:finalCounts, curve:o.curve, bracket:o.bracket, commanderOracles:commanders.map(c=>c.oracleId) } }), strategy, target, roles: finalCounts, quality:finalQuality, identity: { strategicRepairs, analysis, styles, priorities:o.priorities, targets:composition.minima, counts:finalCounts, repairs, packages:selectedPackages }, bracket: o.bracket, estimate: cost ? { gbp: cost.total, rateDate: rates.date, budget: o.budget } : null,
      note: `${quality.summary(finalQuality)} Generated a ${styleDefinition.label.toLowerCase()} starting deck. Bracket ${o.bracket} is a power preference, not certification. Review synergies and win conditions before play; no combo verification is claimed. ${selectedPackages.length ? `${selectedPackages.length} suggested combo package(s); check prerequisites before play.` : "No deliberate combo package was assembled."}${cost ? ` ${pricing.formatPrice(cost.total)} using Scryfall references${rates.date ? " (FX " + rates.date + ")" : ""}, shipping and availability excluded.` : " No budget or price guarantee."}` };
  }
  const api = Object.freeze({ generate, context, needsConfirmation, strategies, analyse: deckIdentity.analyse, affinity, roles, options, estimate, targets });
  if (common) module.exports = api; else root.ManaScoutDeckGenerator = api;
})(typeof window === "undefined" ? globalThis : window);
