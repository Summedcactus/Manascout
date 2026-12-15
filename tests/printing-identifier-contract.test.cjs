"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const model = require("../assets/js/printing-identifier-model.js");
const { createCatalogue } = require("../assets/js/printing-identifier-catalogue.js");
const transport = require("../assets/js/scryfall-client.js");
const fixtures = require("./fixtures/printing-identifier/records.json");
const reviewed = require("../docs/research/printing-identifier-records.json");
const read = path => readFileSync(path, "utf8");
const home = "https://manascout.co.uk";
const candidate = (group, key) => model.candidate(fixtures[group].find(card => card.collector_number === key));
const ring = ["383", "383z"].map(key => candidate("Ulamog", key));
const answers = (...pairs) => pairs.map(([key, value]) => model.validateAnswer(key, value));

test("every acceptance specimen retains a checked exact identity and role in the paper catalogue", () => {
  for (const [group, rows] of Object.entries(fixtures)) {
    assert.ok(rows.length, group);
    for (const row of rows) {
      const record = model.candidate(row);
      const evidence = reviewed[row.set + "/" + row.collector_number];
      assert.equal(record.record.id, evidence.id);
      assert.equal(record.record.oracleId, evidence.oracle);
      assert.equal(record.record.language, evidence.language);
      assert.deepEqual(record.record.finishes, evidence.finishes);
      assert.equal(record.record.catalogueSource, transport.origin + "/cards/" + row.id);
    }
  }
});

test("confirmed contradictions eliminate a printing while missing metadata keeps it possible", () => {
  const sparse = model.candidate({ ...ring[0].card, id: "12344678-0000-0000-0000-123456789abc", artist: undefined,
    promo_types: undefined, frame_effects: undefined, finishes: undefined, illustration_id: undefined, border_color: undefined });
  const result = model.result([...ring, sparse], answers(["serial","yes"],["art",ring[1].art],["foil","foil"]), true);
  assert.deepEqual(result.remaining.map(row => row.record.id), [ring[1].record.id, sparse.record.id]);
  assert.deepEqual(result.remaining[1].findings.map(row => row.relation), ["unknown","unknown","unknown"]);
  assert.equal(result.excluded[0].findings[0].relation, "contradiction");
  assert.equal(result.verified, false);
});

test("scope, unknown clues, changed answers and an empty result are explicit", () => {
  const yes = answers(["serial","yes"]);
  assert.equal(model.result(ring, yes, true).verified, true);
  assert.equal(model.result(ring, yes, false).verified, false);
  assert.equal(model.result(ring, [], true).remaining.length, 2);
  for (const value of ["unsure","unseen","inapplicable"]) {
    assert.equal(model.result(ring, answers(["serial",value]), true).remaining.length, 2);
  }
  const possible = model.result(ring, answers(["serial","yes"],["number","383"]), true);
  assert.equal(possible.remaining.length, 0);
  assert.equal(model.result(ring, answers(["number","383"]), true).remaining[0].record.id, ring[0].record.id);
});

test("matching illustration retains both records and every valid finish", () => {
  assert.equal(ring[0].art, ring[1].art);
  const matches = model.result(ring, answers(["art",ring[0].art]), true);
  assert.equal(matches.remaining.length, 2);
  assert.equal(matches.questions[0].key, "serial");
  assert.deepEqual(ring[0].record.finishes, ["nonfoil","foil"]);
  assert.equal(model.printing.material(ring[1].card, "foil").label, "Double Rainbow Foil");
  const partial = model.result([ring[0]], answers(["art",ring[0].art]), true);
  assert.equal(partial.verified, true);
  assert.deepEqual(partial.questions.map(row => row.key), ["foil"]);
  assert.equal(model.deckUrl(home, ring[0], ""), null);
  assert.equal(model.deckUrl(home, ring[1], "etched"), null);
});

test("different illustrations by the same artist and reordered faces cannot collapse", () => {
  const faces = fixtures["Delver of Secrets"][0];
  const flip = model.candidate(faces);
  assert.equal(flip.record.faces.length, 2);
  const reversed = model.candidate({ ...faces, card_faces: [...faces.card_faces].reverse() });
  assert.notEqual(flip.art, reversed.art);
  assert.equal(model.candidate({ ...faces, card_faces: [faces.card_faces[0], { ...faces.card_faces[1], illustration_id: null }] }).art, null);
  const nazgul = fixtures.Nazgûl.map(model.candidate);
  assert.equal(new Set(nazgul.map(row => row.art)).size, 9);
  assert.equal(model.questions(nazgul, [])[0].key, "art");
});

test("printed and catalogue numbers differ for early editions and suffixes are significant", () => {
  const alpha = candidate("Black Lotus", "232");
  assert.equal(model.classify(alpha, answers(["number","232"])[0]), "not-applicable");
  assert.equal(model.classify(alpha, answers(["catalogue","232"])[0]), "match");
  assert.equal(model.classify(alpha, answers(["corner","broad"])[0]), "match");
  assert.equal(model.classify(alpha, answers(["back","collectors"])[0]), "contradiction");
  const headliner = candidate("Mana Crypt", "17a");
  assert.equal(model.classify(headliner, answers(["number","17a"])[0]), "match");
  assert.equal(model.classify(headliner, answers(["number","17"])[0]), "contradiction");
  const star = model.candidate({ ...headliner.card, collector_number: "17★", lang: "ja" });
  assert.equal(model.classify(star, answers(["number","17★"], ["language","ja"])[0]), "match");
  assert.equal(model.classify(star, answers(["language","en"])[0]), "contradiction");
  assert.equal(model.candidate({ ...alpha.card, games:["arena"], digital: true }), null);
});

test("fragment state is bounded, reversible and validates keys, choices, finishes and comparison IDs", () => {
  const base = { query: "Nazgûl", set: "", number: "", answers: answers(["number","336"],["foil","unsure"]),
    selections: { [ring[0].record.id]: "foil" }, compared: [ring[0].record.id] };
  const share = model.sessionUrl(home, base);
  assert.equal(share.pathname, "/printing-identifier/");
  assert.equal(share.search, "");
  assert.deepEqual(model.fromHash(share.hash).session, base);
  assert.equal(model.fromHash("#q=Godzilla%2C+King+of+the+Monsters").session.query, "Godzilla, King of the Monsters");
  assert.equal(model.fromHash("#set=spg&number=17%E2%98%85").session.number, "17★");
  for (const hash of ["#q=&v=1","#v=2&q=Sol+Ring","#q=abc&q=def","#q=abc&a=foil~rainbow",
    "#q=abc&a=art~%2F","#q=abc&f=~foil","#q=abc&c=","#q=abc&a=foil~foil&a=foil~etched",
    "#set=abc&number=bad%3E","#q=abc&set=wo","#q="+"x".repeat(4000)]) {
    assert.equal(model.fromHash(hash).error, true, hash);
  }
  const target = model.deckUrl(home, ring[0], "foil");
  assert.equal(target.searchParams.get("printing"), ring[0].record.id);
  assert.equal(target.searchParams.get("finish"), "foil");
});

test("pagination is bounded, deduplicates exact records, preserves verified partial results and rejects outside URLs", async () => {
  const a = ring[0].card;
  const b = ring[1].card;
  const next = transport.origin + "/cards/search?page=2";
  const cards = Array.from({ length: 350 }, (_, i) => ({ ...a, id: "00000000-0000-0000-0000-" + String(i).padStart(12, "0"),
    collector_number: String(i) + "a" }));
  let first = true;
  let fail = true;
  const calls = [];
  const client = createCatalogue({ ...transport, async get(url, options) {
    calls.push([url, options.cache]);
    if (url.includes("/named?")) return a;
    if (first) {
      first = false;
      return { object: "list", data: [a, ...cards], has_more: true, next_page: next };
    }
    if (fail) throw Object.assign(new Error("rate limited"), { status: 429 });
    return { object: "list", data: [a, b, fixtures.Nazgûl[0]], has_more: true,
      next_page: "https://example.invalid/cards/search?page=3" };
  }});
  const state = await client.begin({ query: a.name });
  assert.equal(state.candidates.size, cards.length + 1);
  assert.equal(state.next, next);
  assert.equal(state.error.status, 429);
  fail = false;
  const more = await client.more(state);
  assert.equal(more.candidates.size, cards.length + 2);
  assert.equal(more.blocked, true);
  assert.equal(more.next, "");
  assert.ok(calls.every(([url, cache]) => new URL(url).origin === transport.origin && cache));
});

test("aborted loads use the shared signal and cannot fall back to a stale snapshot", async () => {
  const controller = new AbortController();
  const client = createCatalogue({ ...transport, async get(url, options) {
    assert.equal(options.signal, controller.signal);
    if (url.includes("/named?")) return ring[0].card;
    controller.abort();
    throw new DOMException("cancelled", "AbortError");
  }});
  await assert.rejects(client.begin({ query: ring[0].card.name }, controller.signal), { name: "AbortError" });
});

test("clean canonical, static discovery, frozen foil editorial and release fingerprint configuration", () => {
  const path = "/printing-identifier/";
  const page = read(path.slice(1) + "index.html");
  assert.match(page, /<h1 id="identifier-title">Printing Identifier<\/h1>/);
  assert.ok(page.includes('rel="canonical" href="' + home + path + '"'));
  assert.match(page, /What to check on the card/);
  assert.doesNotMatch(page, /googlesyndication|plausible|data-ms-merchant|ads-config/);
  assert.equal((read("sitemap.xml").match(/https:\/\/manascout\.co\.uk\/printing-identifier\/<\/loc>/g) || []).length, 1);
  for (const f of ["index.html","card/index.html","original-mtg-printings/index.html","foil-lab/index.html",
                   "card/sol-ring/index.html","card/rhystic-study/index.html","card/ulamog-the-defiler/index.html",
                   "card/mana-crypt/index.html","card/nazgul/index.html"]) {
    assert.ok(read(f).includes('href="' + path), f);
  }
  for (const script of ["scripts/sync-printing-identifier.py","scripts/sync-foil-editorial.py"]) {
    execFileSync("python", [script, "--check"]);
  }
});
