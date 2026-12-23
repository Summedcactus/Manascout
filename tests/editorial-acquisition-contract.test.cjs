"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, existsSync, readdirSync } = require("node:fs");
const { parseShared } = require("../assets/js/comparisons.js");
const presentation = require("../assets/js/printing-presentation.js");
const guides = require("../data/guides.json");
const { records } = require("../docs/research/growth-44-printings.json");
const { records: latest } = require("../docs/research/growth-46-printings.json");
const { pages: editorial } = require("../docs/research/growth-46-editorial-ledger.json");
const { default: defaultLabPreset } = require("../data/foil-lab.json");
const { guides: reviews } = require("../docs/research/growth-44-guide-ledger.json");
const snippets = require("../docs/research/growth-44-snippets.json");
const source = slug => readFileSync(`card/${slug}/index.html`, "utf8");
const index = new Map([...Object.values(records), ...Object.values(latest)].map(record => [record.id, record]));
const unescape = value => value.replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
const meta = (document, key) => [...document.matchAll(new RegExp(`<meta\\s+(?:name|property)="${key}"\\s+content="([^"]+)"`, "g"))].map(match => unescape(match[1]));

test("all current guides have an individually evidenced acquisition outcome", () => {
  assert.deepEqual(reviews.map(review => review.slug), guides.filter(guide => guide.slug !== "griselbrand" && editorial[guide.slug]?.before !== null).map(guide => guide.slug));
  for (const [slug, review] of Object.entries(editorial)) {
    assert.ok(review.proposition && review.after.openingHtml, slug);
    assert.ok(guides.some(guide => guide.slug === slug), slug);
  }
  for (const review of reviews) {
    assert.ok(review.primary_collector_question && review.original_contribution && review.action, review.slug);
    assert.equal(review.url, `https://manascout.co.uk/card/${review.slug}/`);
    assert.equal(Boolean(review.implemented), review.outcome.startsWith("B"), review.slug);
    if (review.performance.web) assert.equal(review.performance.web.page, review.url);
    assert.ok(review.indexing_recommendation.includes("canonical"));
  }
});

test("editorial images are lazy exact scans and duplicate artwork has an explicit comparison action", () => {
  let previews = 0;
  for (const guide of guides) {
    const page = source(guide.slug);
    for (const block of page.matchAll(/<section\b[^>]*data-guide-still[^>]*>([\s\S]*?)<\/section>/g)) {
      if (!guide.slug.startsWith("ulamog") && !block[0].includes('id="g44-') && !block[0].includes("data-owner-editorial") && !block[0].includes('id="doom-printing-art"')) continue;
      if (guide.slug.startsWith("ulamog") && !block[0].includes('id="ulamog-borderless-choice"')) continue;
      for (const figure of block[1].matchAll(/<figure data-printing-id="([^"]+)" data-verified-finish="([^"]+)"[^>]*>([\s\S]*?)<\/figure>/g)) {
        const [, id, finish, markup] = figure;
        const row = index.get(id);
        assert.ok(row?.finishes.includes(finish), id);
        assert.equal(row.name.split(" // ")[0], guide.name);
        assert.ok(row.games.includes("paper") && row.lang === "en");
        assert.match(markup, /width="488" height="680" loading="lazy" decoding="async"/);
        assert.ok(markup.includes(`src="${row.image_uris.normal}"`));
        assert.match(markup, /alt="[^"]{30,}"/);
        assert.ok(markup.includes(`?printing=${id}&amp;finish=${finish}#card-details`));
        assert.match(markup, /guide-image-error/);
        previews++;
      }
    }
  }
  assert.ok(previews >= 25);
});

test("in-guide collector actions use the shared same-Oracle comparison and authoritative Lab destination", () => {
  let comparisons = 0;
  let labActions = 0;
  for (const guide of guides) {
    const page = source(guide.slug);
    for (const [, payload] of page.matchAll(/data-editorial-compare href="#compare=([^"]+)"/g)) {
      const items = parseShared(payload).map(({ id, finish }) => {
        const record = index.get(id);
        assert.ok(record?.finishes.includes(finish), id);
        assert.equal(record.name.split(" // ")[0], guide.name, id);
        return record;
      });
      assert.ok(items.length >= 2);
      assert.equal(new Set(items.map(item => item.oracle_id)).size, 1);
      comparisons++;
    }
    for (const [, id, finish, href] of page.matchAll(/data-editorial-lab="([^~"]+)~([^"]+)" href="([^"]+)"/g)) {
      const expected = presentation.labDestination(presentation.material(index.get(id), finish)).href;
      const chosen = href === "/foil-lab/?preset=" + defaultLabPreset ? "/foil-lab/" : href;
      assert.equal(expected, chosen, guide.slug);
      labActions++;
    }
  }
  assert.ok(comparisons >= 9 && labActions >= 8);
});

test("Ulamog has the shared Proce illustration, two physical finishes and sourced Commander context", () => {
  const ordinary = records["mh3/383"];
  const serial = records["mh3/383z"];
  assert.equal(ordinary.oracle_id, serial.oracle_id);
  assert.equal(ordinary.illustration_id, serial.illustration_id);
  assert.deepEqual(ordinary.finishes, ["nonfoil", "foil"]);
  assert.equal(presentation.surface(serial, "foil"), "doublerainbow");
  assert.equal(ordinary.legalities.commander, "legal");
  assert.equal(records["avr/106"].legalities.commander, "banned");
  const page = source("ulamog-the-defiler");
  assert.match(page, /favourite Commander[\s\S]+insanely accurate and detailed[\s\S]+too cartoony/);
  assert.match(page, /eight permanents, or all of theirs if they have fewer/);
  assert.match(page, /commander-banned-and-restricted-february-9-2026/);
  const handoff = new URL(unescape(page.match(/href="([^"]+)">Open the Week 007 Ulamog in Deck Studio/)[1]), "https://manascout.co.uk");
  assert.equal(handoff.pathname, "/deck/");
  assert.equal(handoff.searchParams.get("printing"), ordinary.id);
  assert.equal(handoff.searchParams.get("finish"), "foil");
});

test("current snippets communicate implemented guide benefits with one consistent description", () => {
  for (const [slug, {before, after}] of Object.entries(snippets)) {
    const page = source(slug);
    assert.notEqual(before.title, after.title);
    assert.notEqual(before.description, after.description);
    assert.equal(unescape(page.match(/<title>(.*?)<\/title>/)[1]), after.title);
    for (const key of ["description", "og:description", "twitter:description"]) {
      assert.deepEqual(meta(page, key), [after.description], `${slug} ${key}`);
    }
    for (const key of ["og:title", "twitter:title"]) assert.deepEqual(meta(page, key), [after.title]);
  }
});

test("the branded share image is present and never replaces exact guide artwork", () => {
  const path = "/assets/img/manascout-share.png";
  const image = readFileSync("." + path);
  assert.equal(image.toString("ascii", 12, 16), "IHDR");
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
  for (const file of ["index.html", "about/index.html", "card/index.html", "deck/index.html", "original-mtg-printings/index.html", "support/index.html"]) {
    const page = readFileSync(file, "utf8");
    assert.deepEqual(meta(page, "og:image"), ["https://manascout.co.uk" + path], file);
    assert.deepEqual(meta(page, "twitter:image"), meta(page, "og:image"), file);
    assert.deepEqual(meta(page, "twitter:card"), ["summary_large_image"], file);
  }
  for (const slug of guides.map(guide => guide.slug)) assert.ok(!source(slug).includes(path), slug);
  for (const file of ["index.html", "404.html", ...readdirSync(".", { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(entry.name + "/index.html")).map(entry => entry.name + "/index.html")]) {
    const page = readFileSync(file, "utf8");
    for (const field of ["og:title", "og:description", "og:url", "og:type", "og:image", "og:image:alt", "twitter:card", "twitter:title", "twitter:description", "twitter:image", "twitter:image:alt"]) {
      assert.ok(meta(page, field).length <= 1, file + " " + field);
    }
  }
});

test("home has useful initial instructions and a neutral weekly artwork placeholder", () => {
  const home = readFileSync("index.html", "utf8");
  assert.match(home, /Search by Magic card name[\s\S]+match the set and collector\s+number first/);
  assert.match(home, /class="home-start-links"[\s\S]+href="\/original-mtg-printings\/"/);
  assert.match(home, /id="card-week-art-status" role="status"><\/small>/);
  assert.doesNotMatch(home.match(/id="card-week-placeholder"[^>]*>[\s\S]*?<\/div>/)[0], /unavailable|failed/i);
  assert.match(readFileSync("privacy/index.html", "utf8"), /application to Infolinks was declined/);
});
