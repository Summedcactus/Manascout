/* A catalogue match records agreement, contradiction and gaps separately. */
((root) => {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const evidence = node ? require("./collector-evidence.js") : root.ManaScoutCollectorEvidence;
  const printing = node ? require("./printing-presentation.js") : root.ManaScoutPrinting;
  const urls = node ? require("./url-state.js") : root.ManaScoutURLState;
  const route = "/printing-identifier/";
  const unknown = "unknown";
  const inapplicable = "not-applicable";
  const skipped = new Set(["unsure", "unseen", "inapplicable"]);
  const early = Object.freeze({
    lea: { corner: "broad", back: "standard" },
    leb: { corner: "tight", back: "standard" },
    "2ed": { corner: "tight", back: "standard" },
    ced: { corner: "square", back: "collectors" },
    cei: { corner: "square", back: "collectors" }
  });
  const weights = { art: 10, border: 8, back: 8, corner: 8, serial: 7, number: 5,
    foil: 4, set: 4, nameplate: 4, side: 3, language: 3, style: 2, promo: 2, artist: 1 };
  const fields = Object.keys(weights);
  const accepted = new Set([...fields, "catalogue"]);
  const text = value => typeof value === "string" ? value.trim().normalize("NFC") : "";
  const clean = (value, limit) => {
    const result = text(value);
    return result.length <= limit && !/[\x00-\x1f\x7f]/.test(result) ? result : "";
  };
  const name = value => clean(value, 120);
  const setCode = value => /^[a-z\d]{2,7}$/i.test(text(value)) ? text(value).toLowerCase() : "";
  const number = value => /^[\p{L}\p{N}★†‡•+\-/.]{1,32}$/u.test(text(value)) ? text(value) : "";
  const compareNumber = (a, b) => a.localeCompare(b, "en-GB", { numeric: true, sensitivity: "base" });
  const known = value => value !== null && value !== undefined && value !== "";
  const normalNumber = value => value.toLocaleLowerCase("en-GB");

  function candidate(card) {
    card = printing.canonicalCard(card);
    const record = evidence.printingSnapshot(card);
    if (!record || card.digital === true || record.layout === "art_series") return null;
    const old = Object.hasOwn(early, record.set) ? early[record.set] : null;
    const ids = record.faces.length > 1 ? record.faces.map(face => face.illustration.id) : [record.illustration.id || record.faces[0]?.illustration.id];
    const art = ids.length && ids.every(Boolean) ? ids.join("/") : null;
    const codes = record.frame.effects;
    const frameStyle = record.frame.borderColour === "borderless" ? "borderless"
      : codes?.includes("extendedart") ? "extendedart" : codes?.includes("showcase") ? "showcase"
      : codes && record.frame.borderColour ? "other" : null;
    const serial = record.serializedTag === true ? "yes" : record.serializedTag === false ? "no" : null;
    const nameplate = record.printedName || record.flavourName || record.name.split(" // ")[0];
    const side = ["transform", "modal_dfc", "reversible_card", "double_faced_token", "double_faced"].includes(record.layout) ? "two"
      : record.layout && record.layout !== "meld" ? "one" : null;
    return { card, record, art, old, characteristics: {
      art, set: record.set, number: old ? inapplicable : record.releaseDate && record.releaseDate < "1998-01-01" ? null
        : normalNumber(record.collectorNumber),
      catalogue: normalNumber(record.collectorNumber),
      border: record.frame.borderColour, corner: old?.corner, back: old?.back,
      serial, foil: record.finishes.length ? record.finishes : null, language: record.language,
      style: frameStyle, promo: record.promo.flag === null ? null : record.promo.flag ? "yes" : "no",
      artist: record.illustration.artist || record.faces[0]?.illustration.artist,
      nameplate, side
    }};
  }

  function classify(item, answer) {
    if (skipped.has(answer.value)) return answer.value === "inapplicable" ? inapplicable : unknown;
    const observed = item.characteristics[answer.key];
    if (observed === inapplicable) return inapplicable;
    if (!known(observed)) return unknown;
    const values = Array.isArray(observed) ? observed : [observed];
    return values.includes(answer.value) ? "match" : "contradiction";
  }

  function assess(candidates, answers) {
    const remaining = [];
    const excluded = [];
    for (const item of candidates) {
      const findings = answers.map(answer => ({ ...answer, relation: classify(item, answer) }));
      const evaluated = { ...item, findings };
      (findings.some(x => x.relation === "contradiction") ? excluded : remaining).push(evaluated);
    }
    return { remaining, excluded };
  }

  function optionsFor(candidates, key) {
    const options = new Map();
    let measured = 0;
    for (const item of candidates) {
      const value = item.characteristics[key];
      if (!known(value) || value === inapplicable) continue;
      measured++;
      for (const entry of Array.isArray(value) ? value : [value]) {
        const group = options.get(entry);
        if (group) group.count++;
        else options.set(entry, { value: entry, count: 1, example: item });
      }
    }
    return { measured, options: [...options.values()] };
  }

  function questions(candidates, answers) {
    if (!candidates.length) return [];
    const answered = new Set(answers.map(answer => answer.key === "catalogue" ? "number" : answer.key));
    const earlierEdition = candidates.some(item => item.old);
    const questions = fields.filter(key => !answered.has(key)).map(key => {
      const { options, measured } = optionsFor(candidates, key);
      if (options.length < 2 || (key !== "foil" && candidates.length < 2)) return null;
      const largest = Math.max(...options.map(option => option.count));
      // Finish still matters when two physical versions use the same catalogue record.
      const gain = key === "foil" && options.length > 1 && (candidates.length === 1 || largest === measured)
        ? .11 : (measured - largest) / candidates.length;
      const priority = earlierEdition && ["border", "corner", "back"].includes(key) ? 12 : weights[key];
      return { key, options, score: gain * priority };
    }).filter(option => option?.score > 0);
    return questions.sort((a, b) => b.score - a.score);
  }

  function result(candidates, answers, complete) {
    const groups = assess(candidates, answers);
    const item = groups.remaining[0];
    const verified = complete && groups.remaining.length === 1 &&
      item.findings.some(x => x.relation === "match") &&
      item.findings.every(x => skipped.has(x.value) || x.relation === "match");
    return { ...groups, verified, questions: questions(groups.remaining, answers) };
  }

  function validateAnswer(key, value) {
    if (!accepted.has(key) || !clean(value, 160)) return null;
    if (skipped.has(value) && key !== "catalogue") return { key, value };
    const allowed = {
      border: ["black", "white", "gold", "silver", "borderless"],
      back: ["standard", "collectors"], corner: ["broad", "tight", "square"],
      serial: ["yes", "no"], promo: ["yes", "no"], side: ["one", "two"],
      style: ["borderless", "extendedart", "showcase", "other"]
    };
    let checked = value;
    if (Object.hasOwn(allowed, key)) checked = allowed[key].includes(value) ? value : "";
    if (key === "art") checked = value.split("/").length <= 4 && value.split("/").every(part => part && part === urls.printing(part)) ? value : "";
    if (key === "foil") checked = urls.finish(value);
    if (key === "set") checked = setCode(value);
    if (key === "number" || key === "catalogue") checked = normalNumber(number(value));
    if (key === "language") checked = /^[a-z]{2,4}$/.test(value) ? value : "";
    return checked ? { key, value: checked } : null;
  }

  function fromHash(hash) {
    if (!hash || hash === "#") return { session: null };
    if (hash.length > 4000) return { error: true };
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    if (["q", "set", "number", "v"].some(key => params.getAll(key).length > 1) ||
        [...params.keys()].some(key => !["q", "v", "set", "number", "a", "f", "c"].includes(key)) ||
        (params.has("v") && params.get("v") !== "1")) return { error: true };
    const query = name(params.get("q"));
    const set = setCode(params.get("set"));
    const collector = number(params.get("number"));
    if ((!query && !(set && collector)) || (query && (params.has("set") || params.has("number")))) return { error: true };
    const rawAnswers = params.getAll("a");
    const rawFinishes = params.getAll("f");
    const compared = params.getAll("c");
    if (rawAnswers.length > accepted.size || rawFinishes.length > 12 || compared.length > 2) return { error: true };
    const answers = rawAnswers.map(entry => validateAnswer(entry.split("~", 1)[0], entry.slice(entry.indexOf("~") + 1)));
    const selections = rawFinishes.map(entry => {
      const [id, finish, extra] = entry.split("~");
      return !extra && id && finish && urls.printing(id) === id && urls.finish(finish) === finish ? [id, finish] : null;
    });
    if (answers.some(answer => !answer) || new Set(answers.map(x => x.key)).size !== answers.length || selections.some(x => !x) ||
        new Set(selections.map(x => x[0])).size !== selections.length ||
        compared.some(id => !id || urls.printing(id) !== id) || new Set(compared).size !== compared.length) return { error: true };
    return { session: { query, set, number: collector, answers, selections: Object.fromEntries(selections), compared } };
  }

  function sessionUrl(origin, session) {
    const target = new URL(route, origin);
    if (!session) return target;
    const state = new URLSearchParams({ v: "1" });
    if (session.query) state.set("q", session.query);
    else {
      state.set("set", session.set);
      state.set("number", session.number);
    }
    for (const { key, value } of session.answers) state.append("a", key + "~" + value);
    for (const [id, finish] of Object.entries(session.selections)) state.append("f", id + "~" + finish);
    for (const id of session.compared) state.append("c", id);
    target.hash = state.toString();
    return target;
  }

  function deckUrl(origin, item, finish) {
    if (!item.record.finishes.includes(finish)) return null;
    const { name: cardName, id, set, collectorNumber } = item.record;
    const target = new URL("/deck/", origin);
    target.search = new URLSearchParams({ card: cardName, printing: id, finish, source: "guide",
      set, number: collectorNumber });
    const guide = urls.guidePath(cardName);
    if (guide) target.searchParams.set("guide", guide);
    return target;
  }

  const api = Object.freeze({ candidate, classify, assess, questions, result, optionsFor, fromHash,
    sessionUrl, validateAnswer, deckUrl, compareNumber, name, setCode, number, printing });
  if (node) module.exports = api;
  else root.ManaScoutIdentifier = api;
})(typeof window === "undefined" ? globalThis : window);
