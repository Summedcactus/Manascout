"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const catalogue = require("../data/foil-lab.json");
const { articles, hubNotes, reviewed } = require("../data/foil-editorial.json");
const { records } = require("../docs/research/foil-editorial/exact-printings.json");
const { material } = require("../assets/js/printing-presentation.js");
const { dates } = require("./helpers/foil-editorial-sitemap.cjs");
const origin = "https://manascout.co.uk";
const read = path => readFileSync(path, "utf8");
const html = read("foil-lab/index.html");
const sitemap = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)];
const passage = value => value.replace(/<[^>]*>/g, " ").trim().split(/\s+/);
const url = href => new URL(href.replaceAll("&amp;", "&"), origin);
const forbidden = /\[(?:CHECK|LINK)\b|googlesyndication|data-ad-client|data-ms-merchant|adsbygoogle|cdn\.plausible/i;

test("Foil Lab teaches lighting, limits, and exact physical verification before the comparison", () => {
  const intro = html.match(/<div class="foil-hero">([\s\S]+?)<section class="foil-exhibition"/)[1];
  const words = [...intro.matchAll(/<p>(.*?)<\/p>/g)].flatMap(([, text]) => passage(text));
  assert.ok(words.length >= 150 && words.length <= 200, words.length);
  for (const phrase of [/Doctor Who Sol Rings/, /light slider/, /viewing.angle/, /Pause/, /Reset/, /simulated lighting/, /short video/, /collector number/]) {
    assert.match(intro, phrase);
  }
  assert.match(intro, /href="#foil-comparison-heading">Jump to comparison/);
  assert.ok(html.includes('id="foil-comparison-heading" tabindex="-1"'));
  assert.doesNotMatch(html, forbidden);
});

for (const treatment of catalogue.treatments) {
  const { id, preferredComparison } = treatment;
  test(`${id} has reviewed collector guidance and an evidence-appropriate discovery route`, () => {
    const entry = html.match(new RegExp(`<article[^>]+id="${id}"[^>]*>([\\s\\S]*?)</article>`))?.[1];
    assert.ok(entry, id);
    const config = articles[id];
    if (!config) {
      assert.ok(hubNotes[id]?.length > 100);
      assert.doesNotMatch(entry, /class="foil-guide-link"/);
      return;
    }
    const manuscript = read(`docs/research/foil-editorial/${id}.md`);
    assert.match(manuscript, /^# .+/);
    const route = `/foil-lab/${config.slug}/`;
    const article = read(`.${route}index.html`);
    const metas = [...article.matchAll(/<meta (?:name|property)="([^"]+)" /g)].map(([, key]) => key);
    assert.equal(new Set(metas).size, metas.length);
    for (const field of ["description", "robots", "og:url", "og:description", "og:image", "og:image:alt", "twitter:card", "twitter:image"]) {
      assert.ok(metas.includes(field), field);
    }
    assert.deepEqual([...article.matchAll(/rel="canonical" href="([^"]+)"/g)].map(([, href]) => href), [origin + route]);
    assert.equal((article.match(/<title>/g) || []).length, 1);
    assert.equal((article.match(/<h1\b/g) || []).length, 1);
    assert.match(article, /index,follow,max-image-preview:large/);
    assert.match(article, /Catalogue images credited to the named artists/);
    assert.doesNotMatch(article, forbidden);
    assert.equal((entry.match(new RegExp(`<a class="foil-guide-link" href="${route}"`, "g")) || []).length, 1);
    assert.equal(sitemap.filter(([, href, date]) => href === origin + route && date === reviewed).length, 1);
    const cta = url(article.match(/class="foil-editorial-cta" href="([^"]+)"/)[1]);
    assert.equal(cta.pathname, "/foil-lab/");
    assert.equal(cta.searchParams.get("preset"), preferredComparison);
    assert.equal(cta.hash, "#foil-comparison-heading");
    const prose = manuscript.split("\n").filter(line => !line.startsWith("#")).join(" ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
    assert.ok(passage(prose).length >= 450, passage(prose).length);
    for (const key of config.figures) {
      const record = records[key];
      assert.ok(record.oracle_id && record.illustration_id && record.games.includes("paper"));
      assert.ok(record.finishes.includes(record.finish));
      const labelledFinish = material(record, record.finish).label;
      const figure = article.match(new RegExp(`<figure[^>]+data-record="${record.id}">([\\s\\S]*?)</figure>`))[1];
      assert.match(figure, /width="488" height="680" loading="lazy"/);
      assert.ok(figure.includes(labelledFinish), labelledFinish);
      assert.ok(figure.includes(record.artist.replaceAll("&", "&amp;")));
      assert.ok(figure.includes(record.lang === "ph" ? "Phyrexian" : "English"), record.lang);
      const inspect = url(figure.match(/<a href="([^"]+)"/)[1]);
      assert.equal(inspect.searchParams.get("printing"), record.id);
      assert.equal(inspect.searchParams.get("finish"), record.finish);
      assert.ok(inspect.origin === origin && (inspect.pathname.startsWith("/card/") || inspect.pathname === "/"));
      if (inspect.pathname === "/") assert.equal(inspect.searchParams.get("q"), record.name);
      assert.ok(article.includes(`href="${record.catalogue}"`));
    }
  });
}

test("specialist identity, simulation status and genuine observations stay distinct", () => {
  assert.deepEqual([...Object.keys(articles), ...Object.keys(hubNotes)].sort(), catalogue.treatments.map(item => item.id).sort());
  assert.equal(new Set(Object.values(articles).map(item => item.slug)).size, Object.keys(articles).length);
  assert.equal(sitemap.find(([, href]) => href === origin + "/foil-lab/")[2], dates[origin + "/foil-lab/"]);
  for (const pair of [["sol-traditional","sol-surge"], ["rhystic-regular","rhystic-confetti"],
                       ["lotus-etched","lotus-traditional"], ["ulamog-ordinary","ulamog-double-rainbow"]]) {
    const [left, right] = pair.map(key => records[key]);
    assert.equal(left.oracle_id, right.oracle_id);
    assert.equal(left.illustration_id, right.illustration_id);
    assert.notEqual(left.id, right.id);
    assert.notEqual(material(left, left.finish).label, material(right, right.finish).label);
  }
  const surge = read("docs/research/foil-editorial/surge.md");
  for (const evidence of [/favourites/, /shimmer/, /slightly different/, /feel sleeker/, /seem to bend more easily/, /overrated/, /leagues better/, /Necrons/, /Hobbit/]) {
    assert.match(surge, evidence);
  }
  assert.match(hubNotes.rainbow, /SLD #1620 supports both finishes/);
  assert.match(hubNotes.raised, /Relief lighting is illustrative/);
  assert.match(hubNotes.mana, /schematic/);
  assert.match(read("docs/research/foil-editorial/step.md"), /schematic/);
  assert.match(read("docs/research/foil-editorial/neon.md"), /digital illustration/i);
});

test("published articles, hub and sitemap match their authoring sources", () => {
  for (const script of ["scripts/sync-foil-lab.py", "scripts/sync-foil-editorial.py"]) {
    execFileSync("python", [script, "--check"]);
  }
});
