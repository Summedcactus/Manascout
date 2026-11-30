const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const source = readFileSync("index.html", "utf8");
const archive = JSON.parse(source.match(/id="card-week-archive-data"[^>]*>([^]*?)<\/script>/)[1]);
const feature = source.match(/<article[^>]+id="card-of-the-week"[^>]*>[^]*?<\/article>/)[0];
const smaug = require("../docs/phase6-search-growth.json").new_guides["smaug-the-magnificent"].records
  .find(card => card.collector_number === "249");
const parseLink = (markup, identifier) => new URL(markup.match(new RegExp(`${identifier}[^>]*href="([^"]+)"`))[1]
  .replaceAll("&amp;", "&"), "https://manascout.co.uk");

test("Week 10 features only the researched Gleaming Gold printing and keeps Cosmic Week 9", () => {
  const current = archive.entries.filter(entry => entry.status === "current");
  assert.equal(archive.currentWeek, 10);
  assert.equal(current.length, 1);
  assert.deepEqual(current[0], {
    week: 10, card: smaug.name, set: smaug.set_name, setCode: "hob", collectorNumber: "249",
    printingId: "43c56e15-ba46-4a27-b9b0-55cde9f8c933", artist: "Ted Nasmith",
    treatment: "Gleaming Gold Foil", finish: "foil", theme: "dragon-hoard", status: "current"
  });
  const old = archive.entries.find(entry => entry.week === 9);
  assert.equal(old.card, "Cosmic Spider-Man");
  assert.equal(old.status, "archived");
  assert.deepEqual(archive.entries.map(entry => entry.week), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.match(feature, /data-weekly-guide-available="true"/);
  assert.match(feature, /data-surface="gleaminggold"/);
  assert.match(feature, /approximately 500 copies of the Gleaming Gold headliner, HOB #249/);
  assert.match(feature, /That figure applies to this printing alone/);
  assert.doesNotMatch(feature, /exactly 500|serialized|have been found/i);
  assert.ok(feature.includes(smaug.image_uris.normal));
});

test("the weekly primary action preserves the permanent guide, exact printing, foil, and section", () => {
  const link = parseLink(feature, 'id="card-week-link"');
  assert.equal(link.pathname, "/card/smaug-the-magnificent/");
  assert.equal(link.hash, "#card-details");
  assert.deepEqual(Object.fromEntries(link.searchParams), { printing: smaug.id, finish: "foil", source: "cotw" });
  assert.ok(feature.indexOf('data-cotw-action="inspect"') < feature.indexOf('data-cotw-action="deck"'));
  const deck = parseLink(feature, 'data-cotw-action="deck"');
  assert.equal(deck.pathname, "/deck/");
  assert.equal(deck.searchParams.get("printing"), smaug.id);
  assert.equal(deck.searchParams.get("finish"), "foil");
});

test("archived collector questions link to the existing guide answers without FAQ markup", () => {
  const page = readFileSync("card/index.html", "utf8");
  const section = page.match(/<section class="hub-panel hub-collector-questions"[^>]*>[^]*?<\/section>/)[0];
  const targets = [...section.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
  assert.deepEqual(targets, [
    "/card/smaug-the-magnificent/#smaug-the-magnificent-art-heading",
    "/card/sol-ring/#sol-first-printing",
    "/card/arcane-signet/#signet-history-heading",
    "/card/deflecting-swat/#swat-board-wipe-heading",
    "/card/the-one-ring/#the-one-ring-identify-heading"
  ]);
  for (const target of targets) {
    const [path, id] = target.split("#");
    assert.ok(readFileSync(`${path.slice(1)}index.html`, "utf8").includes(`id="${id}"`));
  }
  assert.doesNotMatch(page, /FAQPage/);
});
