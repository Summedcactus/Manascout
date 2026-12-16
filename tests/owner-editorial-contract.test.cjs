"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { records } = require("../docs/research/growth-46-printings.json");
const { pages } = require("../docs/research/growth-46-editorial-ledger.json");
const materials = require("../assets/js/printing-presentation.js");
const { fromHash } = require("../assets/js/printing-identifier-model.js");
const source = slug => readFileSync("card/" + slug + "/index.html", "utf8");
const exact = (page, code, finish) => {
  const card = records[code];
  assert.ok(card.finishes.includes(finish), code);
  assert.ok(page.includes("printing=" + card.id + "&amp;finish=" + finish), code);
  return card;
};
const opinions = {
  "the-one-ring": /An acid trip from the pits of Mordor/,
  "black-lotus": /I think Black Lotus is overhyped/,
  "deflecting-swat": /I’m not a massive fan of Deflecting Swat/,
  "sol-ring": /Oh, the Deadpool Sol Ring is gorgeous/
};

test("the owner’s four supplied opinions lead individually structured existing guides", () => {
  const openings = [];
  for (const [slug, opinion] of Object.entries(opinions)) {
    const html = source(slug);
    const { before, after } = pages[slug];
    assert.equal(after.h1, before.h1);
    assert.equal(after.title, before.title);
    assert.ok(html.includes(after.openingHtml));
    const authored = [...html.matchAll(/<section[^>]+data-owner-editorial[^>]*>([\s\S]*?)<\/section>/g)]
      .map(([, body]) => body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    assert.ok(authored.some(body => opinion.test(body)), slug);
    assert.equal(authored.filter(body => opinion.test(body)).length, 1, slug);
    openings.push(authored[0].split(".")[0]);
    assert.doesNotMatch(authored.join(" "), /collector journey|game-changer|delve into|unlock the potential/i);
  }
  assert.equal(new Set(openings).size, Object.keys(opinions).length);
});

test("the unique Ring has Black Speech in Tengwar while the English posters share Jones artwork", () => {
  const html = source("the-one-ring");
  const ordinary = exact(html, "ltr/748", "foil");
  const serial = exact(html, "ltr/748z", "foil");
  const unique = exact(html, "ltr/0", "foil");
  assert.equal(ordinary.illustration_id, serial.illustration_id);
  assert.equal(serial.lang, "en");
  assert.equal(materials.surface(serial, "foil"), "doublerainbow");
  assert.equal(unique.lang, "qya");
  assert.notEqual(unique.illustration_id, serial.illustration_id);
  assert.match(html, /Black Speech in Tengwar letterforms/);
  assert.doesNotMatch(html, /has Quenya text|written in Quenya/);
  const identifier = readFileSync("printing-identifier/index.html", "utf8");
  assert.ok(identifier.includes("Sauron’s Black Speech in Tengwar letterforms"));
});

test("Sol Ring handoffs distinguish the Deadpool variants, Dogmeat and the exact Surge control", () => {
  const html = source("sol-ring");
  const art = exact(html, "sld/IFIYW-5", "nonfoil");
  const pool = exact(html, "sld/IFIYW-10", "foil");
  const dog = exact(html, "sld/2467", "nonfoil");
  assert.equal(art.oracle_id, pool.oracle_id);
  assert.equal(art.oracle_id, dog.oracle_id);
  assert.notEqual(art.illustration_id, pool.illustration_id);
  assert.equal(materials.material(pool, "foil").profile, "unavailable");
  const ordinary = exact(html, "who/245", "foil");
  const surge = exact(html, "who/836", "foil");
  assert.equal(ordinary.illustration_id, surge.illustration_id);
  assert.equal(materials.surface(surge, "foil"), "surgefoil");
});

test("the Doom guide points to the exact Classic Comic printing and same-Oracle options", () => {
  const html = source("doctor-doom");
  const doom = exact(html, "msh/394", "foil");
  for (const code of ["msh/95", "msh/336", "msh/365"]) {
    assert.equal(exact(html, code, "nonfoil").oracle_id, doom.oracle_id);
  }
  assert.equal(doom.illustration_id, "02a2ef19-dd3d-4008-9883-05ae9766012c");
  assert.equal(materials.surface(doom, "foil"), "foil");
  assert.equal(doom.legalities.commander, "legal");
  assert.match(html, /two colourless 3\/3 Doombot artifact creature tokens/);
  assert.match(html, /Doctor Doom, King of Latveria and Doctor Doom, Unrivaled/);
  assert.notEqual(exact(html, "sld/2606", "nonfoil").oracle_id, doom.oracle_id);
  const [, link] = html.match(/href="([^"]+)">check MSH #394 in the Printing Identifier/);
  const fragment = new URL(link.replaceAll("&amp;", "&"), "https://manascout.co.uk").hash;
  assert.equal(fromHash(fragment).session.number, doom.collector_number);
});
