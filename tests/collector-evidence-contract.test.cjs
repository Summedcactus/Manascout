"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const evidence = require("../assets/js/collector-evidence.js");
const presentation = require("../assets/js/printing-presentation.js");
const catalogue = require("./fixtures/phase10-printings.json");
const ledger = require("../docs/research/collector-evidence-v1.json");

const examples = Object.fromEntries(ledger.examples.map(example => [example.key, example]));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

test("paper printing snapshots keep catalogue identity, finish, frame and artwork independent", () => {
  const original = catalogue.find(card => card.id === examples["sol-alpha"].printing.id);
  assert.ok(original);
  const projected = evidence.printingSnapshot(original);
  assert.equal(projected.oracleId, original.oracle_id);
  assert.equal(projected.collectorNumber, "269");
  assert.equal(projected.illustration.id, original.illustration_id);
  assert.equal(projected.frame.code, original.frame);
  assert.deepEqual(projected.finishes, ["nonfoil"]);
  assert.equal(projected.rarity, original.rarity);
  assert.equal(projected.catalogueSource, "https://api.scryfall.com/cards/" + original.id);
});

test("projection rejects missing identity and digital-only records and leaves unknown attributes explicit", () => {
  const sample = catalogue[0];
  assert.equal(evidence.printingSnapshot(null), null);
  assert.equal(evidence.printingSnapshot({ ...sample, id: "fake" }), null);
  assert.equal(evidence.printingSnapshot({ ...sample, games: ["arena"] }), null);
  const sparse = evidence.printingSnapshot({
    ...sample, oracle_id: null, promo_types: null, illustration_id: null,
    image_uris: { normal: "https://cards.scryfall.io.example.org/wrong.jpg" }
  });
  assert.equal(sparse.oracleId, null);
  assert.equal(sparse.serializedTag, null);
  assert.equal(sparse.illustration.id, null);
  assert.equal(sparse.illustration.scan, null);
  assert.ok(!Object.hasOwn(sparse, "productionTotal"));
});

test("representative examples carry explicit finish, scope, provenance and reference limits", () => {
  assert.equal(ledger.version, evidence.version);
  assert.equal(Object.keys(examples).length, ledger.examples.length);
  assert.equal(new Set(ledger.examples.map(x => x.printing.id)).size, ledger.examples.length);
  for (const example of ledger.examples) {
    const { printing, finish, currentSurface, visualReferences, opticalReference, claims } = example;
    assert.match(printing.id, uuid);
    assert.match(printing.oracleId, uuid);
    assert.ok(printing.finishes.includes(finish), example.key);
    const card = { finishes: printing.finishes, promo_types: printing.promo.types, frame_effects: printing.frame.effects };
    assert.equal(presentation.surface(card, finish), currentSurface, example.key);
    assert.equal(opticalReference, "unverified");
    assert.ok(visualReferences.length > 0);
    assert.ok(visualReferences.every(ref => ref.kind === "catalogue-scan" && ref.treatmentEvidence === false));
    assert.ok(claims.some(claim => claim.kind === "catalogue-identity" && claim.sourceUrl === printing.catalogueSource));
    for (const claim of claims) {
      assert.match(claim.verifiedOn, /^\d{4}-\d{2}-\d{2}$/);
      const url = new URL(claim.sourceUrl);
      assert.equal(url.protocol, "https:");
      assert.ok(claim.statement && claim.uncertainty);
      if (claim.kind === "production-total") {
        assert.equal(claim.quality, "publisher");
        assert.ok(Number.isSafeInteger(claim.count) && claim.count > 0);
        assert.ok(["approximate", "exact"].includes(claim.precision));
        assert.ok(!Object.hasOwn(claim, "first"));
      }
      if (claim.kind === "serial-range") assert.ok(claim.first > 0 && claim.last >= claim.first && !Object.hasOwn(claim, "count"));
    }
  }
});

test("foreseeable identity mistakes remain distinguishable in the evidence", () => {
  assert.equal(examples["wildfire"].finish, "nonfoil");
  assert.equal(examples["ring-one-of-one"].printing.language, "qya");
  assert.equal(examples["ring-one-of-one"].printing.serializedTag, true);
  assert.equal(examples["spider-week-nine"].catalogueTreatment, null);
  assert.equal(examples["soul-stone-cosmic"].catalogueTreatment, "cosmicfoil");
  assert.equal(examples["smaug-gleaming"].claims.find(c => c.kind === "production-total").precision, "approximate");
  assert.ok(!examples["spock-signed"].claims.some(c => c.kind === "production-total"));
  const faces = examples["sheoldred-two-faces"].printing.faces;
  assert.deepEqual(faces.map(face => face.name), ["Sheoldred", "The True Scriptures"]);
  assert.notEqual(faces[0].illustration.id, faces[1].illustration.id);
  assert.equal(examples["sol-surge"].printing.illustration.id, examples["sol-traditional"].printing.illustration.id);
  assert.notEqual(examples["sol-surge"].printing.id, examples["sol-traditional"].printing.id);
  assert.equal(examples["unfinity-galaxy"].printing.illustration.id, examples["unfinity-traditional"].printing.illustration.id);
  assert.equal(examples["enduring-fracture"].printing.illustration.id, examples["enduring-traditional"].printing.illustration.id);
});
