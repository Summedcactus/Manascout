/* Shared catalogue labels and physical presentation. Raw identifiers remain in state and links. */
((root) => {
  "use strict";

  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  // Only duplicate-face reversible cards can supply a missing parent identity.
  function canonicalCard(raw) {
    if (raw?.layout !== "reversible_card") return raw;
    const faces = raw.card_faces;
    const front = faces?.[0];
    if (!Array.isArray(faces) || faces.length !== 2 || !front?.name || !uuid.test(front.oracle_id) ||
        faces.some(f => f?.oracle_id !== front.oracle_id || f.name !== front.name) ||
        (raw.oracle_id && raw.oracle_id !== front.oracle_id) ||
        ![front.name, faces.map(f => f.name).join(" // ")].includes(raw.name)) return { ...raw, oracle_id: null };
    return { ...raw, name: front.name, oracle_id: front.oracle_id, oracle_text: front.oracle_text,
      type_line: front.type_line, mana_cost: front.mana_cost, cmc: front.cmc ?? raw.cmc };
  }
  function canonicalResponse(raw) {
    return Array.isArray(raw?.data) ? { ...raw, data: raw.data.map(canonicalCard) } : canonicalCard(raw);
  }
  function archiveRecord(raw, oracle) {
    const card = canonicalCard(raw);
    if (typeof oracle !== "string" || !uuid.test(oracle) || typeof card?.id !== "string" || !uuid.test(card.id) || card.oracle_id?.toLowerCase?.() !== oracle.toLowerCase() ||
        ![card.name, card.lang, card.set, card.collector_number].every(x => typeof x === "string" && x.trim()) ||
        (card.object !== undefined && card.object !== "card") ||
        ["promo_types","frame_effects","games"].some(k => card[k] != null &&
          (!Array.isArray(card[k]) || card[k].some(item => typeof item !== "string"))) ||
        !Array.isArray(card.finishes) || !card.finishes.some(x => ["nonfoil","foil","etched"].includes(x))) return null;
    return card;
  }

  const languages = Object.freeze({
    en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese",
    ja: "Japanese", ko: "Korean", ru: "Russian", zhs: "Simplified Chinese", zht: "Traditional Chinese",
    he: "Hebrew", la: "Latin", grc: "Ancient Greek", ar: "Arabic", sa: "Sanskrit", ph: "Phyrexian"
  });
  const finishNames = Object.freeze({
    nonfoil: "Nonfoil", foil: "Traditional Foil", etched: "Etched Foil",
    surgefoil: "Surge Foil", galaxyfoil: "Galaxy Foil", halofoil: "Halo Foil",
    confettifoil: "Confetti Foil", textured: "Textured Foil", rainbowfoil: "Rainbow Foil",
    stepandcompleat: "Step-and-Compleat Foil", gleaminggold: "Gleaming Gold Foil"
  });
  const treatmentNames = Object.freeze({
    ...finishNames, extendedart: "Extended art", fullart: "Full art", borderless: "Borderless",
    showcase: "Showcase", inverted: "Inverted", boosterfun: "Booster Fun", serialized: "Serialized",
    retro: "Classic / retro frame", retroframe: "Retro frame", concept: "Concept art",
    headliner: "Headliner", signed: "Signed", universesbeyond: "Universes Beyond",
    thick: "Thick stock", rainbow: "Rainbow Foil", texturedfoil: "Textured Foil",
    datestamped: "Date stamped", prerelease: "Prerelease", setpromo: "Set promo", promopack: "Promo pack",
    playpromo: "Play promo", fnm: "Friday Night Magic", instore: "In-store promo",
    commanderparty: "Commander Party", bundle: "Bundle promo", poster: "Poster",
    sourcematerial: "Source Material", boxtopper: "Box topper"
  });
  const aliases = Object.freeze({
    texturedfoil: "textured", rainbow: "rainbowfoil", etchedfoil: "etched", doublerainbowfoil: "doublerainbow",
    stepandcompleatfoil: "stepandcompleat", gleaminggoldfoil: "gleaminggold", neoninkfoil: "neonink",
    raised: "raisedfoil", gildedfoil: "gilded", oilslickraisedfoil: "oilslick", embossedfoil: "embossed",
    glossyfoil: "glossy", chocobotrack: "chocobotrackfoil", firstplace: "firstplacefoil"
  });
  // Material profiles v1. Supported physical finishes remain stable.
  const materialVersion = 1;
  const materialNames = Object.freeze({ ...finishNames, doublerainbow: "Double Rainbow Foil",
    neonink: "Neon Ink Foil", fracturefoil: "Fracture Foil", manafoil: "Mana Foil",
    raisedfoil: "Raised Foil", cosmicfoil: "Cosmic Foil", facetfoil: "Facet Foil",
    silverfoil: "Silver Foil", dazzlefoil: "Dazzle Foil", firstplacefoil: "First Place Foil",
    chocobotrackfoil: "Chocobo Track Foil", ripplefoil: "Ripple Foil", dragonscalefoil: "Dragonscale Foil",
    gilded: "Gilded Foil", oilslick: "Oil Slick Raised Foil", glossy: "Glossy Foil", embossed: "Embossed Foil" });
  const illustrated = new Set(Object.keys(materialNames));
  const documentedPatterns = new Set(["galaxyfoil", "stepandcompleat", "gleaminggold", "fracturefoil", "manafoil", "facetfoil", "doublerainbow"]);
  const schematic = new Set(["manafoil", "stepandcompleat", "neonink", "raisedfoil", "silverfoil", "rainbowfoil", "dazzlefoil", "firstplacefoil", "chocobotrackfoil", "ripplefoil", "dragonscalefoil", "gilded", "oilslick", "glossy", "embossed"]);
  const lookup = (map, value) => Object.hasOwn(map, value) ? map[value] : "";
  const tokens = (card = {}) => [...(card.promo_types || card.promoTypes || []), ...(card.frame_effects || card.frameEffects || []), ...(card.treatmentTags || [])];
  function materialToken(token) {
    const key = String(token).toLowerCase().replace(/[^a-z0-9]/g, "");
    return lookup(aliases, key) || key;
  }
  function matchesMaterial(card, key) {
    return available(card).some(finish => material(card, finish).profile === materialToken(key));
  }
  const available = card => card?.availableFinishes || (Array.isArray(card?.finishes) ? card.finishes : []);
  const defaultFinish = card => available(card).includes("nonfoil") ? "nonfoil" : available(card)[0] || "";
  const language = code => lookup(languages, String(code || "").toLowerCase()) || "Language not supplied";
  const setCode = code => String(code || "").toUpperCase();
  const printing = (card = {}) => {
    const set = card.set_name || card.setName;
    const code = setCode(card.set || card.setCode);
    const number = card.collector_number || card.collectorNumber;
    return [set, [code, number && "#" + number].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || "Printing unavailable";
  };
  const frameNames = Object.freeze({ 1993: "Original frame", 1997: "Classic frame", 2003: "Modern frame", 2015: "Modern frame (2015)", future: "Future Sight frame" });
  const frame = card => lookup(frameNames, card?.frame);
  const treatmentLabel = token => lookup(treatmentNames, token) || lookup(materialNames, materialToken(token));
  function treatments(card = {}) {
    return [...new Set([
      (card.border_color || card.borderColor) === "borderless" && "Borderless",
      (card.full_art || card.fullArt) && "Full art", card.textless && "Textless", card.promo && "Promo",
      ...tokens(card).filter(token => !Object.hasOwn(finishNames, token) && !lookup(aliases, token)).map(treatmentLabel)
    ].filter(Boolean))];
  }
  // Compatibility accessor for callers that only need the painted profile.
  const surface = (card, finish) => material(card, finish).profile;

  // BEGIN GENERATED LAB NAVIGATION
  const labDefault = "surge";
  const labTreatments = {"nonfoil":["nonfoil","nonfoil"],"foil":["traditional","nonfoil"],"etched":["etched","etched"],"surgefoil":["surge","surge"],"galaxyfoil":["galaxy","galaxy"],"halofoil":["halo","halo-confetti"],"confettifoil":["confetti","confetti"],"textured":["textured","textured-raised"],"stepandcompleat":["step","step"],"gleaminggold":["gold","gold"],"fracturefoil":["fracture","fracture"],"facetfoil":["facet","facet"],"manafoil":["mana","mana"],"raisedfoil":["raised","textured-raised"],"cosmicfoil":["cosmic","cosmic"],"doublerainbow":["double-rainbow","double-rainbow"],"neonink":["neon","neon"],"silverfoil":["silver","silver"],"rainbowfoil":["rainbow","rainbow"],"dazzlefoil":["dazzle","dazzle"],"firstplacefoil":["first-place","first-place"],"chocobotrackfoil":["chocobo-track","chocobo-track"],"ripplefoil":["ripple","ripple"],"dragonscalefoil":["dragonscale","dragonscale"],"gilded":["gilded","gilded"],"oilslick":["oil-slick-raised","oil-slick-raised"],"glossy":["glossy","glossy"],"embossed":["embossed","embossed"]};
  // END GENERATED LAB NAVIGATION
  const labPath = (id, fallback = labDefault) =>
    "/foil-lab/" + (id === fallback ? "" : "?" + new URLSearchParams({ preset: id }));
  function labDestination(selected) {
    const treatment = lookup(labTreatments, selected.token || selected.profile);
    if (!treatment) return null;
    const [anchor, preset] = treatment;
    return { comparison: !!preset, href: preset ? labPath(preset) : "/foil-lab/#" + anchor };
  }
  function labPresetForAnchor(hash) {
    return Object.values(labTreatments).find(([id]) => hash === "#" + id)?.[1] || null;
  }

  function material(card, finish) {
    const choose = (label, profile, evidence, optics, token = null, notice = "") =>
      ({ version: materialVersion, finish, token, label, profile, evidence, optics, notice });
    if (!["nonfoil", "foil", "etched"].includes(finish) || !available(card).includes(finish)) {
      return choose("Finish not supplied", "unavailable", "insufficient", "unavailable");
    }
    if (finish === "nonfoil") return choose("Nonfoil", "nonfoil", "catalogue", "control");
    if (finish === "etched") return choose("Etched Foil", "etched", "catalogue", "illustrative");

    const selected = [...new Set(tokens(card).map(materialToken).filter(token =>
      typeof token === "string" && (token === "etched" ? !available(card).includes("etched") :
        token !== "foil" && (Object.hasOwn(materialNames, token) || /(?:foil|etched)$/.test(token)))))];
    if (selected.includes("oilslick") && selected.includes("raisedfoil")) selected.splice(selected.indexOf("raisedfoil"), 1);
    if (!selected.length) return choose("Traditional Foil", "foil", "catalogue", "illustrative");
    if (selected.length > 1) return choose("Foil · Treatment uncertain", "unavailable", "insufficient", "unavailable",
      null, "Specialist preview unavailable because catalogue treatments conflict.");
    const [token] = selected;
    const label = lookup(materialNames, token) || "Foil · Specialist treatment";
    const evidence = documentedPatterns.has(token) ? "publisher" : lookup(materialNames, token) ? "catalogue" : "insufficient";
    if (token === "cosmicfoil") return choose(label, token, evidence, "control", token, "Flat scan. No simulated shimmer.");
    return illustrated.has(token)
      ? choose(label, token, evidence, "illustrative", token, schematic.has(token) ? "Illustrative only. Exact placement is unverified." : "")
      : choose(label, "unavailable", evidence, "unavailable", token, "Specialist preview unavailable for this printing.");
  }

  // A caller may supply reviewed material coverage. No physical coverage mask is approved in v1.
  function borderMask(card, finish, mask) {
    const language = String(card.lang || card.language || "").toLowerCase();
    const review = material(card, finish);
    if (mask?.version !== materialVersion || mask.kind !== "border" || !card.id || mask.printingId !== card.id ||
        mask.finish !== finish || !language || mask.language !== language || review.optics !== "illustrative" || schematic.has(review.profile) ||
        !Array.isArray(mask.inset) || mask.inset.length !== 4 ||
        !mask.inset.every(value => Number.isFinite(value) && value >= 1 && value <= 35)) return "";
    return mask.inset.map(value => `${value}%`).join(" ");
  }

  function finishLabel(finish, card) {
    const key = lookup(aliases, finish) || finish;
    return card ? material(card, finish).label : lookup(materialNames, key) || "Finish not supplied";
  }
  const finishList = card => available(card).map(finish => finishLabel(finish, card)).join(" · ") || "Finishes not supplied";

  // Only source amounts belong in snapshots. Never write a conversion back into a card.
  const priceFields = Object.freeze({
    nonfoil: { GBP: "gbp", EUR: "eur", USD: "usd" },
    foil: { GBP: "gbp_foil", EUR: "eur_foil", USD: "usd_foil" },
    etched: { GBP: "gbp_etched", EUR: "eur_etched", USD: "usd_etched" }
  });
  const currencies = ["EUR", "USD"];
  const sterling = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
  const positive = value => Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.ceil(value * 100));

  // Network observations stay in memory. Imported snapshots cannot supply retrieval dates.
  const quotes = new Map(), views = new Map();
  const day = 86400000;
  let running = false, nextManual = 0, retryAt = 0, timer;
  function observePrices(response, started = Date.now()) {
    for (const card of Array.isArray(response?.data) ? response.data : [response]) {
      if (!card?.id || !card.prices || !card.lang || !Array.isArray(card.finishes)) continue;
      if (quotes.get(card.id)?.started > started) continue;
      quotes.set(card.id, { started, oracle: card.oracle_id, set: card.set, number: card.collector_number, prices: card.prices, finishes: card.finishes, lang: card.lang, at: Date.now() });
    }
  }
  function quote(card) {
    const record = quotes.get(card?.id);
    const oracle = card?.oracle_id || card?.oracleId;
    const set = card?.set || card?.setCode;
    const number = card?.collector_number || card?.collectorNumber;
    if (record && ((oracle && record.oracle && record.oracle !== oracle) ||
        (record.set && set && record.set.toLowerCase() !== set.toLowerCase()) ||
        (record.number && number && number !== record.number))) return null;
    return record && record.lang === (card.lang || card.language || "").toLowerCase() ? record : null;
  }
  function activeViews() {
    for (const [node] of views) if (!node.isConnected) views.delete(node);
    return [...views.values()];
  }
  function describe(view, result = "") {
    const dates = view.cards.map(card => quote(card)?.at || 0);
    const oldest = Math.min(...dates);
    const stamp = oldest ? "Oldest retrieval " + new Date(oldest).toLocaleString("en-GB") : "Some retrieval times unknown";
    const stale = Date.now() - oldest >= day ? " · Cached or stale" : "";
    const fx = exchange.current().date;
    view.status.textContent = [result, "Scryfall · " + stamp + stale, fx ? "FX " + fx : "FX unavailable",
      "Market observation time unavailable"].filter(Boolean).join(" · ");
    view.button.disabled = running || Date.now() < nextManual;
  }
  async function revalidate(manual = false) {
    if (running || (!manual && (root.document.hidden || Date.now() < retryAt)) || (manual && Date.now() < nextManual)) return;
    const cards = activeViews().filter(view => !view.busy()).flatMap(view => view.cards);
    const ids = [...new Set(cards.filter(card => manual || Date.now() - (quote(card)?.at || 0) >= day).map(card => card.id))];
    if (!ids.length) return;
    running = true;
    activeViews().forEach(v => describe(v, "Refreshing…"));
    const received = new Set();
    const rates = exchange.load(manual);
    try {
      for (let i = 0; i < ids.length; i += 75) {
        const batch = ids.slice(i, i + 75);
        try {
          const started = Date.now();
          const response = await root.ManaScoutScryfall.collection(batch);
          for (const card of response.data) {
            if (!batch.includes(card.id) || !card.prices || !Array.isArray(card.finishes) ||
                !cards.some(old => old.id === card.id && (old.lang || old.language || "").toLowerCase() === card.lang)) continue;
            observePrices(card, started);
            received.add(card.id);
          }
        } catch (error) {
          if (error.status === 429 || error.code === "timeout") break;
        }
      }
      await rates;
    } finally {
      running = false;
      nextManual = Date.now() + 5000;
      retryAt = received.size < ids.length ? Date.now() + 60000 : 0;
      const result = received.size === ids.length ? "Catalogue refreshed" :
        "Refreshed " + received.size + " of " + ids.length + " records. Unrefreshed values may be stale";
      for (const view of activeViews()) view.paint();
      activeViews().forEach(v => describe(v, result));
      root.setTimeout(() => activeViews().forEach(v => { v.button.disabled = running; }), 5100);
    }
  }
  function watchPrices(anchor, cards, paint, busy = () => false) {
    if (!anchor?.insertAdjacentElement || !root.ManaScoutScryfall?.collection) return;
    const previous = views.get(anchor);
    previous?.bar.remove();
    views.delete(anchor);
    if (!cards.length) return;
    const bar = root.document.createElement("div");
    bar.className = "ms-price-refresh";
    bar.innerHTML = '<button type="button">Refresh Prices</button><small role="status"></small>';
    const button = bar.firstElementChild;
    button.onclick = () => {
      if (busy()) bar.lastElementChild.textContent = "Checking current card data. Try again when this finishes.";
      else revalidate(true);
    };
    anchor.insertAdjacentElement("beforebegin", bar);
    const view = { cards, paint, busy, button, bar, status: bar.lastElementChild };
    views.set(anchor, view);
    describe(view);
    exchange.load().then(() => {
      if (views.get(anchor) === view && !running && !nextManual) describe(view);
    });
    root.clearTimeout(timer);
    timer = root.setTimeout(() => revalidate(), 100);
  }
  if (root.document?.addEventListener && root.setInterval) {
    root.document.addEventListener("visibilitychange", () => revalidate());
    root.addEventListener("pageshow", () => revalidate());
    root.setInterval(() => revalidate(), 60000);
  }

  function referencePrice(card, finish, currency) {
    const field = lookup(lookup(priceFields, finish) || {}, currency);
    if (!field || !Array.isArray(available(card)) || !available(card).includes(finish)) return null;
    // Deck Studio stores normalised, per-finish source fields, including legacy EUR snapshots.
    const live = quote(card);
    if (live && !live.finishes.includes(finish)) return null;
    const value = live ? live.prices[field] : card.prices ? card.prices[field] : card["prices" + currency]?.[finish];
    return (typeof value === "number" || typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) &&
      positive(Number(value)) ? value : null;
  }

  function priceSnapshot(card) {
    return Object.fromEntries(Object.entries(priceFields).flatMap(([finish, fields]) =>
      Object.entries(fields).map(([currency, field]) => [field, referencePrice(card, finish, currency)])));
  }

  // Frankfurter v2 quotes pounds per unit. Expiry follows the observation date,
  // so re-fetching an old response cannot extend its useful life.
  function createRateClient({ fetchImpl = root.fetch?.bind(root), now = Date.now, timeout = 3000,
    storage = () => root.localStorage } = {}) {
    const hour = 3600000, maximumAge = 7 * 24 * hour;
    const entries = new Map(), pending = new Map(), retryAfter = new Map();
    const key = base => "manascout.fx.v1." + base;
    function valid(entry, base) {
      if (entry?.base !== base || entry.quote !== "GBP" || !positive(entry.rate) ||
          typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return false;
      const day = Date.parse(entry.date);
      return Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === entry.date &&
        Number.isSafeInteger(entry.checkedAt) && day <= entry.checkedAt && entry.checkedAt <= now() &&
        now() - day < maximumAge;
    }
    function cached(base) {
      const entry = entries.get(base);
      return valid(entry, base) ? entry : null;
    }
    async function refresh(base) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const response = await fetchImpl("https://api.frankfurter.dev/v2/rate/" + base + "/GBP", {
          signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" }
        });
        if (!response.ok) throw Error("Rate unavailable");
        const { base: from, quote, date, rate } = await response.json();
        const entry = { base: from, quote, date, rate, checkedAt: now() };
        const last = cached(base);
        if (controller.signal.aborted || !valid(entry, base) || (last && date < last.date)) throw Error("Invalid rate");
        entries.set(base, entry);
        try { storage()?.setItem(key(base), JSON.stringify(entry)); } catch { /* Memory cache only. */ }
      } catch {
        retryAfter.set(base, now() + 60000);
      } finally {
        clearTimeout(timer);
      }
    }
    function load(base, force) {
      if (pending.has(base)) return pending.get(base);
      try {
        const saved = JSON.parse(storage()?.getItem(key(base)) || "null");
        const local = cached(base);
        if (valid(saved, base) && (!local || (saved.checkedAt > local.checkedAt && saved.date >= local.date))) {
          entries.set(base, saved);
        }
      } catch { /* Unavailable or corrupt storage must not block pricing. */ }
      const last = cached(base);
      if ((!force && last && now() - last.checkedAt < hour) || now() < retryAfter.get(base)) return;
      const job = refresh(base).finally(() => pending.delete(base));
      pending.set(base, job);
      return job;
    }
    function current() {
      const rates = {}, dates = new Set();
      for (const base of currencies) {
        const entry = cached(base);
        if (!entry) continue;
        // A long-lived archive can re-sort after the original quote expires.
        const expires = Date.parse(entry.date) + maximumAge;
        Object.defineProperty(rates, base, { enumerable: true, get: () => now() < expires ? entry.rate : undefined });
        dates.add(entry.date);
      }
      rates.date = [...dates].sort().join(" / ");
      return rates;
    }
    return { current, async load(force = false) { await Promise.all(currencies.map(base => load(base, force))); return current(); } };
  }

  const exchange = createRateClient();

  function marketReferences(card, finish, rates = exchange.current()) {
    const native = Number(referencePrice(card, finish, "GBP"));
    const values = {};
    for (const currency of currencies) {
      const amount = referencePrice(card, finish, currency);
      const rate = rates?.[currency];
      if (amount === null || !positive(rate)) continue;
      const converted = Number((Number(amount) * rate).toPrecision(15));
      if (positive(converted)) values[currency] = converted;
    }
    const { EUR, USD } = values;
    const high = Math.max(EUR, USD), low = Math.min(EUR, USD);
    const conflict = high - low >= 5 && high >= low * 1.3;
    const at = quote(card)?.at;
    return { ...values, native, conflict, high, low, stale: !!at && Date.now() - at >= day,
      value: native || (conflict ? high : EUR || USD || null) };
  }

  function priceValue(card, finish, rates) {
    return marketReferences(card, finish, rates).value;
  }

  function formatPrice(value) {
    if (!positive(value)) return "Price unavailable";
    return "Est. " + (value < .01 ? "<" + sterling.format(.01) : sterling.format(value));
  }

  function priceText(card, finish, rates = exchange.current()) {
    const market = marketReferences(card, finish, rates);
    const text = market.conflict && !market.native
      ? formatPrice(market.EUR) + " (EUR reference) · Markets differ. USD reference " + formatPrice(market.USD)
      : formatPrice(market.value);
    return text + (market.stale ? " · Cached or stale" : "");
  }

  // Update only this rendered node. A late reply cannot overwrite a new printing or finish.
  function bindPrice(node, card, finish) {
    if (!node) return;
    node.textContent = priceText(card, finish);
    if (referencePrice(card, finish, "GBP") !== null ||
        !currencies.some(base => referencePrice(card, finish, base) !== null)) return;
    exchange.load().then(rates => { node.textContent = priceText(card, finish, rates); });
  }

  const artwork = card => card.illustration_id || (card.card_faces?.length && card.card_faces.every(face => face.illustration_id)
    ? card.card_faces.map(face => face.illustration_id).join("/") : "");
  const rules = card => card.oracle_text || (card.card_faces?.length && card.card_faces.every(face => typeof face.oracle_text === "string")
    ? card.card_faces.map(face => face.oracle_text).join("\n") : "");
  function distinctTreatments(versions) {
    const attributes = versions.map(({card}) => [frame(card), ...treatments(card)].filter(Boolean));
    const common = attributes[0].filter(value => attributes.every(values => values.includes(value)));
    return attributes.map(values => values.length ? values.filter(value => !common.includes(value)).join(" · ") || "Shared frame and treatment" : "");
  }
  function differences(versions) {
    if (versions.length < 2) return [];
    const fields = [
      ["Artwork", c => artwork(c), (_, versions) => {
        const families = [...new Set(versions.map(({card}) => artwork(card)).filter(Boolean))];
        return versions.map(({card}) => artwork(card) ? "Artwork " + (families.indexOf(artwork(card)) + 1) : "");
      }],
      ["Artist", c => c.artist],
      ["Set and collector number", c => c.collector_number && printing(c)],
      ["Frame and treatment", c => [frame(c), ...treatments(c)].filter(Boolean).sort().join(" · "), (_, compared) => distinctTreatments(compared)],
      ["Selected finish", (c, f) => available(c).includes(f) && finishLabel(f, c)],
      ["Release date", c => c.released_at],
      ["Language", c => lookup(languages, c.lang)],
      ["Gameplay text", c => rules(c), (_, versions) => versions.map(({card}) => rules(card))]
    ];
    return fields.flatMap(([label, value, display]) => {
      const values = versions.map(({card, finish}) => value(card, finish) || "");
      return new Set(values.filter(Boolean)).size > 1
        ? [{label, values: display ? display(values, versions) : values}] : [];
    });
  }

  const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function imageUrl(raw) {
    try {
      const url = new URL(raw);
      return url.protocol === "https:" && url.hostname === "cards.scryfall.io" && !url.username && !url.password ? url.href : "";
    } catch { return ""; }
  }
  const decoration = '<span class="ms-physical-reflection" aria-hidden="true"></span><span class="ms-physical-edge" aria-hidden="true"></span>';
  const materialTitle = value => value.optics === "illustrative" ? `${value.label} · Illustrative lighting` : value.notice;
  const materialNotice = value => value.notice ? `<span class="ms-material-notice">${escape(value.notice)}</span>` : "";
  function markup({ card, finish, src, alt = "", compact = false, lazy = false, imageClass = "", mask } = {}) {
    const url = imageUrl(src);
    if (!url) return '<span class="ms-physical-missing">Artwork unavailable</span>';
    const value = material(card, finish);
    const border = borderMask(card, finish, mask);
    const shell = `<span class="ms-physical-shell"><span class="ms-physical-face"><img class="${escape(imageClass)}" src="${escape(url)}" alt="${escape(alt)}" width="488" height="680" decoding="async"${lazy ? ' loading="lazy"' : ""}>${decoration}</span></span>`;
    return `<span class="ms-physical" data-ms-physical="${escape(card.id || "")}" data-surface="${value.profile}" data-optics="${value.optics}"${border ? ` data-mask="border" style="--ms-mask-inset:${border}"` : ""}${materialTitle(value) ? ` title="${escape(materialTitle(value))}"` : ""}${compact ? ' data-compact' : ""}>
      ${compact ? shell : `<span class="ms-physical-drift">${shell}</span>${materialNotice(value)}`}
    </span>`;
  }

  function applyMaterial(host, card, finish, mask) {
    const value = material(card, finish);
    host.dataset.msPhysical = card.id || "";
    host.dataset.surface = value.profile;
    host.dataset.optics = value.optics;
    const border = borderMask(card, finish, mask);
    if (border) {
      host.dataset.mask = "border";
      host.style.setProperty("--ms-mask-inset", border);
    } else if (host.dataset.mask) {
      delete host.dataset.mask;
      host.style.removeProperty("--ms-mask-inset");
    }
    const title = materialTitle(value);
    if (title) host.title = title;
    else host.removeAttribute("title");
    const notice = host.querySelector(".ms-material-notice");
    if (!value.notice) notice?.remove();
    else if (notice) notice.textContent = value.notice;
    else if (!host.hasAttribute("data-compact")) host.insertAdjacentHTML("beforeend", materialNotice(value));
  }

  function artworkReady(image) {
    const ready = Boolean(image?.complete && image.naturalWidth &&
      (image.srcset || !image.currentSrc || image.currentSrc === image.src));
    image?.closest?.(".ms-physical-face")?.toggleAttribute("data-art-ready", ready);
    return ready;
  }

  function enhance(image, card, finish, { compact = false, host, shell, face, mask } = {}) {
    if (!image) return;
    const existing = image.closest("[data-ms-physical]");
    if (existing) {
      applyMaterial(existing, card, finish, mask);
      artworkReady(image);
      return;
    }
    // Static scenes can supply their existing geometry. Other surfaces wrap their existing image.
    if (!host) {
      const { ownerDocument } = image;
      host = ownerDocument.createElement("span");
      shell = ownerDocument.createElement("span");
      face = ownerDocument.createElement("span");
      image.before(host);
      if (compact) {
        host.append(shell);
      } else {
        const drift = ownerDocument.createElement("span");
        drift.className = "ms-physical-drift";
        host.append(drift);
        drift.append(shell);
      }
      shell.append(face);
      face.append(image);
    }
    host.classList.add("ms-physical");
    shell.classList.add("ms-physical-shell");
    face.classList.add("ms-physical-face");
    if (compact) host.setAttribute("data-compact", "");
    applyMaterial(host, card, finish, mask);
    face.insertAdjacentHTML("beforeend", decoration);
    artworkReady(image);
  }

  const bound = value => Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
  function lightResponse(view = [], light = []) {
    const x = bound(view[0]), y = bound(view[1]);
    return { x: Math.max(7, Math.min(93, 50 + x * 34 + bound(light[0]) * 23)),
      y: Math.max(7, Math.min(93, 50 + y * 34 + bound(light[1]) * 23)),
      incidence: Math.min(1, Math.hypot(x + bound(light[0]) * .4, y + bound(light[1]) * .4) / Math.SQRT2) };
  }

  function setLight(host, view, light, touch = false) {
    const x = bound(view[0]), y = bound(view[1]);
    const strength = host.hasAttribute("data-compact") ? .28 : 1;
    const response = lightResponse(view, light);
    const properties = {
      "--rx": `${-y * (touch ? 6 : 11) * strength}deg`, "--ry": `${x * (touch ? 7 : 14) * strength}deg`,
      "--px": `${response.x}%`, "--py": `${response.y}%`, "--sx": `${-x * 12 * strength}px`,
      "--sy": `${-y * 8 * strength}px`, "--incidence": response.incidence
    };
    for (const [name, value] of Object.entries(properties)) host.style.setProperty(name, value);
  }

  function resetLighting(host) {
    if (!host?.hasAttribute("data-material-controlled")) return;
    host.removeAttribute("data-material-controlled");
    host.removeAttribute("data-material-paused");
    host.removeAttribute("data-tilting");
  }

  // Future comparisons can pass the same input to two hosts without sharing DOM or card state.
  function setLighting(host, { view, light, paused = false } = {}) {
    if (!host?.hasAttribute("data-ms-physical")) return;
    if (host.dataset?.surface === "cosmicfoil") {
      resetLighting(host);
      return;
    }
    const controlled = Array.isArray(view) || Array.isArray(light);
    if (controlled) setLight(host, Array.isArray(view) ? view : [], Array.isArray(light) ? light : []);
    host.toggleAttribute("data-tilting", controlled);
    host.toggleAttribute("data-material-controlled", controlled || paused);
    host.toggleAttribute("data-material-paused", !!paused);
  }

  // Release-wide override: "auto", "off" or "on". London uses GMT at both boundaries.
  const winterOverride = "auto";
  const winterStart = Date.UTC(2026, 11, 1);
  const winterEnd = Date.UTC(2027, 0, 1);
  function winterActive(now = Date.now(), override = winterOverride) {
    return override === "on" || (override === "auto" && now >= winterStart && now < winterEnd);
  }

  const api = { aliases, materialNames, materialToken, matchesMaterial, canonicalCard, canonicalResponse, archiveRecord, languages, language, setCode, printing, frame, treatments, treatmentLabel, available, defaultFinish,
    surface, materialVersion, material, labPath, labDestination, labPresetForAnchor, borderMask, lightResponse, setLighting, resetLighting, finishLabel, finishList,
    observePrices, watchPrices, referencePrice, priceSnapshot, createRateClient, exchange, marketReferences, priceValue, formatPrice, priceText, bindPrice, artwork, rules, differences, imageUrl, markup, enhance, artworkReady, winterActive };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.ManaScoutPrinting = Object.freeze(api);

  if (document.body.matches(".ms-home, .printing-guide, .ms-card-archive, .ms-foil-lab, .deck-studio, .first-printings")) {
    const standardMist = document.body.matches(".ms-home, .printing-guide, .ms-card-archive");
    const atmosphere = document.createElement("div");
    atmosphere.className = "ms-edge-atmosphere";
    atmosphere.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 4; index++) atmosphere.append(document.createElement("span"));

    const winterSpotlight = document.querySelector("[data-winter-spotlight]");
    const content = document.querySelector("body > main, .ds-workspace");
    const header = document.querySelector(".site-header, .ds-header");
    const snow = ["left", "right"].map(side => {
      const lane = document.createElement("div");
      lane.className = "ms-winter-snow";
      lane.dataset.edge = side;
      return lane;
    });
    let winterTimer;
    let observer;

    function fitSnow() {
      if (!content || !snow[0].isConnected) return;
      const bounds = content.getBoundingClientRect();
      const gutters = [bounds.left, atmosphere.clientWidth - bounds.right];
      snow.forEach((lane, index) => {
        const width = Math.max(28, Math.floor(gutters[index] - 4));
        lane.style.setProperty("--snow-width", `${width}px`);
      });
      const top = Math.ceil(header?.getBoundingClientRect().height || 0);
      atmosphere.style.setProperty("--snow-top", `${top}px`);
    }

    function refreshWinter() {
      if (winterTimer !== undefined) root.clearTimeout(winterTimer);
      const now = Date.now();
      const active = winterActive(now);
      const show = standardMist || active;
      document.body.classList.toggle("ms-has-atmosphere", show);
      if (show && !atmosphere.isConnected) document.body.prepend(atmosphere);
      if (!show) atmosphere.remove();
      atmosphere.toggleAttribute("data-winter", active);
      atmosphere.toggleAttribute("data-paused", document.hidden);
      if (winterSpotlight) winterSpotlight.hidden = !active;
      if (active && content) {
        if (!snow[0].isConnected) {
          atmosphere.append(...snow);
          if (typeof root.ResizeObserver === "function") {
            observer = new root.ResizeObserver(fitSnow);
            observer.observe(content, { box: "border-box" });
            if (header) observer.observe(header, { box: "border-box" });
          }
          root.addEventListener("resize", fitSnow);
        }
        fitSnow();
      } else if (snow[0].parentNode) {
        observer?.disconnect();
        root.removeEventListener("resize", fitSnow);
        snow.forEach(lane => lane.remove());
        atmosphere.style.removeProperty("--snow-top");
      }
      if (winterOverride === "auto" && now < winterEnd &&
          (now >= winterStart || winterStart - now < 32 * 86400000)) {
        const boundary = now < winterStart ? winterStart : winterEnd;
        winterTimer = root.setTimeout(refreshWinter, Math.min(boundary - now, 2147483647));
      }
    }
    refreshWinter();
    document.addEventListener("visibilitychange", refreshWinter);
    root.addEventListener("pageshow", refreshWinter);
  }

  // Observe only the floating wrapper. Exact-printing changes can replace its host.
  if (typeof IntersectionObserver === "function") {
    const floating = new Set();
    const forget = target => {
      viewport.unobserve(target);
      floating.delete(target);
    };
    const viewport = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (target.isConnected) target.toggleAttribute("data-idle-offscreen", !isIntersecting);
        else forget(target);
      }
    });
    const removed = new MutationObserver(records => {
      if (records.some(record => record.removedNodes.length)) {
        for (const wrap of floating) if (!wrap.isConnected) forget(wrap);
      }
      if (!floating.size) removed.disconnect();
    });
    document.addEventListener("animationstart", event => {
      if (event.animationName !== "ms-card-idle") return;
      if (!floating.size) removed.observe(document.body, { childList: true, subtree: true });
      floating.add(event.target);
      viewport.observe(event.target);
    });
  }

  const reduced = root.matchMedia("(prefers-reduced-motion: reduce)");
  const idleReturns = new WeakMap();
  const idleReturnMs = 500;

  function holdIdle(host) {
    clearTimeout(idleReturns.get(host));
    host.setAttribute("data-idle-held", "");
  }

  function returnToIdle(host) {
    if (!host.hasAttribute("data-idle-held")) return;
    const resume = () => {
      idleReturns.delete(host);
      host.removeAttribute("data-idle-held");
    };
    if (reduced.matches || document.hidden || !host.isConnected) resume();
    else idleReturns.set(host, setTimeout(resume, idleReturnMs));
  }
  let active = null;
  let activeBounds = null;
  const boundsObserver = typeof ResizeObserver === "function" ? new ResizeObserver(() => { activeBounds = null; }) : null;
  let touch = null;
  let pending = null;
  let request = 0;
  function scene(host, detail) {
    if (host.hasAttribute("data-ms-physical-scene")) host.dispatchEvent(new CustomEvent("ms:physical-angle", { detail }));
  }
  function reset() {
    if (active) {
      active.removeAttribute("data-tilting");
      returnToIdle(active);
      scene(active, null);
      boundsObserver?.unobserve(active);
    }
    active = pending = null;
    activeBounds = null;
    touch = null;
  }
  function render() {
    request = 0;
    if (!pending || !active?.isConnected) { reset(); return; }
    const { clientX, clientY, pointerType } = pending;
    const rect = activeBounds || (activeBounds = active.getBoundingClientRect());
    if (!rect.width || !rect.height) { reset(); return; }
    const x = Math.max(-1, Math.min(1, (clientX - rect.left) / rect.width * 2 - 1));
    const y = Math.max(-1, Math.min(1, (clientY - rect.top) / rect.height * 2 - 1));
    const isTouch = pointerType === "touch";
    active.setAttribute("data-tilting", "");
    setLight(active, [x, y], [-.22, -.31], isTouch);
    scene(active, { x, y, isTouch });
  }
  function move(event) {
    if (reduced.matches || document.hidden || !event.isPrimary || (event.pointerType === "touch" && touch !== event.pointerId)) return;
    const candidate = event.target.closest?.("[data-ms-physical]");
    const host = candidate?.hasAttribute("data-material-controlled") ? null : candidate;
    if (host !== active) {
      const pointer = touch;
      reset();
      active = host;
      touch = pointer;
      if (host) {
        holdIdle(host);
        boundsObserver?.observe(host);
      }
    }
    if (!host) return;
    pending = event;
    if (!request) request = root.requestAnimationFrame(render);
  }
  document.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    touch = event.pointerId;
    move(event);
  }, { passive: true });
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerout", event => {
    if (active?.contains(event.target) && !active.contains(event.relatedTarget)) reset();
  }, { passive: true });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, event => {
    if (event.pointerId === touch) reset();
  }, { passive: true });
  root.addEventListener("blur", reset);
  // Stationary host bounds remain valid between pointer moves, and are refreshed after layout moves.
  root.addEventListener("scroll", () => { activeBounds = null; }, { passive: true, capture: true });
  root.addEventListener("resize", () => { activeBounds = null; }, { passive: true });
  function syncVisibility() {
    document.documentElement.toggleAttribute("data-ms-material-hidden", document.hidden);
    reset();
  }
  syncVisibility();
  document.addEventListener("visibilitychange", syncVisibility);
  if (reduced.addEventListener) reduced.addEventListener("change", reset);
  else reduced.addListener(reset);

  const faceImage = ".ms-physical-face > img";
  function inspectArtwork(container) {
    if (container.matches?.(faceImage)) artworkReady(container);
    container.querySelectorAll?.(faceImage).forEach(artworkReady);
  }
  function imageState({ target }) {
    if (target.matches?.(faceImage)) artworkReady(target);
  }
  document.addEventListener("load", imageState, true);
  document.addEventListener("error", imageState, true);
  inspectArtwork(document);
  root.addEventListener("pageshow", () => inspectArtwork(document));
  if (typeof MutationObserver === "function") {
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "attributes") imageState(record);
        else for (const node of record.addedNodes) if (node.nodeType === 1) inspectArtwork(node);
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "srcset"] });
  }
})(typeof window === "undefined" ? globalThis : window);
