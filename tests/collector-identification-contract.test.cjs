"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { reviewed, guides } = require("../docs/research/growth-32-printings.json");
const { cohort } = require("../docs/research/growth-32-snippets.json");
const currentGuideReview = require("./helpers/current-guide-review.cjs");
const { slugs } = require("../assets/js/guide-catalogue.js");

const read = slug => fs.readFileSync(`card/${slug}/index.html`, "utf8");
const decode = text => text.replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
const catalogue = new Map(require("../data/guides.json").map(guide => [guide.slug, guide]));

for (const [slug, guide] of Object.entries(guides)) {
  if (!guide.figures) continue;
  test(`${guide.name}: the identification comparison uses the verified paper records and available finishes`, () => {
    const html = read(slug);
    const section = html.match(/<section[^>]+data-collector-comparison>([\s\S]*?)<\/section>/)?.[1];
    assert.ok(section);
    assert.ok(section.includes(`id="${guide.fragment}"`));
    assert.ok(html.includes(`href="#${guide.fragment}"`));
    assert.ok(html.includes('<time datetime="' + currentGuideReview(slug, reviewed) + '">'));
    const entries = Object.entries(guide.figures);
    assert.equal((section.match(/<figure data-printing-id="/g) || []).length, entries.length);
    for (const [code, { label, preview_finish: finish }] of entries) {
      const record = guide.catalogue_records[code];
      assert.equal(record.oracle_id, guide.oracle_id);
      assert.ok(record.games.includes("paper") && !record.digital && record.finishes.includes(finish));
      assert.equal(code, `${record.set}/${record.collector_number}`);
      const start = section.indexOf(`<figure data-printing-id="${record.id}"`);
      assert.ok(start >= 0, code);
      const figure = section.slice(start, section.indexOf("</figure>", start));
      assert.ok(figure.includes(`src="${record.image_uris.normal}"`));
      assert.ok(figure.includes(`data-verified-finish="${finish}"`));
      assert.ok(decode(figure).includes(record.artist));
      assert.ok(decode(figure).includes(label));
      assert.match(figure, /alt="[^"]+" width="488" height="680" loading="lazy"/);
      assert.ok(figure.includes(`href="?printing=${record.id}&amp;finish=${finish}#`));
    }
    for (const [code, finish] of Object.entries(guide.supplementary_previews)) {
      const record = guide.catalogue_records[code];
      assert.equal(record.oracle_id, guide.oracle_id);
      assert.ok(record.finishes.includes(finish));
      assert.ok(section.includes(`href="?printing=${record.id}&amp;finish=${finish}#`));
    }
    assert.ok(slugs.includes(slug));
    const url = `https://manascout.co.uk/card/${slug}/`;
    assert.ok(html.includes(`rel="canonical" href="${url}"`));
    assert.doesNotMatch(html.match(/<meta name="robots"[^>]*>/)[0], /noindex/);
    const article = graph(html).find(node => node["@type"] === "Article");
    assert.equal(article.dateModified, currentGuideReview(slug, reviewed));
    assert.equal(catalogue.get(slug).lastmod, currentGuideReview(slug, reviewed));
    assert.ok(fs.readFileSync("sitemap.xml", "utf8").includes(`<loc>${url}</loc>\n    <lastmod>${currentGuideReview(slug, reviewed)}</lastmod>`));
  });
}

test("the comparison snapshots distinguish similar artwork, finish, language and print IDs", () => {
  const get = (slug, printing) => guides[slug].catalogue_records[printing];
  const lotus = printing => get("black-lotus", printing);
  assert.equal(lotus("lea/232").border_color, "black");
  assert.equal(lotus("leb/233").border_color, "black");
  assert.equal(lotus("2ed/233").border_color, "white");
  assert.equal(lotus("lea/232").illustration_id, lotus("2ed/233").illustration_id);
  assert.match(read("black-lotus"), /diagram exaggerates the difference/);
  assert.match(read("black-lotus"), /cannot authenticate a card/);

  const picard = printing => get("captain-jean-luc-picard", printing);
  assert.equal(picard("trk/7").legalities.commander, "legal");
  assert.equal(picard("trk/363").illustration_id, picard("trk/497").illustration_id);
  assert.ok(picard("trk/497").promo_types.includes("surgefoil"));
  assert.ok(picard("trk/1701D").promo_types.includes("headliner"));
  assert.match(read("captain-jean-luc-picard"), /without a handwritten signature/);

  assert.equal(get("jeweled-lotus", "cmr/319").legalities.commander, "banned");
  assert.equal(get("brainstorm", "ice/61").collector_number, get("brainstorm", "mmq/61").collector_number);
  assert.notEqual(get("brainstorm", "ice/61").illustration_id, get("brainstorm", "mmq/61").illustration_id);
  assert.equal(get("cyclonic-rift", "soa/144").lang, "ja");
  assert.ok(get("cyclonic-rift", "soa/144").promo_types.includes("silverscroll"));
  assert.ok(get("cyclonic-rift", "rvr/313z").promo_types.includes("serialized"));
  assert.equal(get("ancient-tomb", "eos/1").illustration_id, get("ancient-tomb", "eos/91").illustration_id);
  assert.ok(get("ancient-tomb", "eos/91").promo_types.includes("galaxyfoil"));
  assert.ok(get("doubling-season", "wot/101").promo_types.includes("confettifoil"));
  assert.ok(get("doubling-season", "fdn/438").promo_types.includes("fracturefoil"));
});

test("snippet changes match their documented metadata cohort and avoid the protected experiment", () => {
  const protectedGuides = require("./fixtures/ctr-editorial-2026-11.json");
  for (const [slug, entry] of Object.entries(cohort)) {
    assert.ok(!protectedGuides[slug]);
    const html = read(slug);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    assert.equal(decode(title), entry.after.document_title);
    assert.notEqual(decode(title), entry.before.document_title);
    for (const field of ["description", "og:title", "og:description", "twitter:title", "twitter:description"]) {
      const value = html.match(new RegExp(`<meta (?:name|property)="${field}" content="([^"]+)"`))[1];
      assert.equal(decode(value), entry.after[field]);
    }
    for (const node of graph(html).filter(node => ["Article", "WebPage"].includes(node["@type"]))) {
      assert.equal(node.description, entry.after.structured_descriptions[node["@type"]]);
    }
  }
});
