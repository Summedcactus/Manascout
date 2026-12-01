"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const research = require("../docs/research/growth-33-holiday-promos.json");
const read = file => readFileSync(file, "utf8");
const manifest = require("../data/guides.json");

test("the archive spotlight uses three verified English holiday foils and keeps the permanent catalogue separate", () => {
  const archive = read("card/index.html");
  const section = archive.match(/<section[^>]+data-winter-spotlight hidden[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section);
  assert.equal(research.cards.length, 3);
  assert.equal((section.match(/<img\b/g) || []).length, research.cards.length);
  for (const c of research.cards) {
    assert.equal(c.set, "hho");
    assert.equal(c.lang, "en");
    assert.equal(c.border_color, "silver");
    assert.deepEqual(c.finishes, ["foil"]);
    assert.ok(c.games.includes("paper"));
    for (const format of ["standard", "modern", "commander"]) {
      assert.equal(c.legalities[format], "not_legal");
    }
    assert.ok(c.image_url.includes(c.id));
    assert.ok(section.includes(c.image_url));
    assert.ok(section.includes(`alt="${c.name} foil, illustrated by ${c.artist}"`));
    assert.ok(section.includes(`${c.released_at.slice(0, 4)} · HHO #${c.collector_number}`));
    assert.ok(section.includes(c.name === "Gifts Given" ? 'href="/card/gifts-given/"' : c.catalogue_url));
  }
  assert.doesNotMatch(section, /class="hub-guide"/);
  assert.equal(manifest.filter(guide => guide.slug === "gifts-given").length, 1);
  assert.equal(manifest.filter(guide => ["snow-mercy", "stocking-tiger"].includes(guide.slug)).length, 0);
  assert.ok(!read("index.html").includes("data-winter-spotlight"));
});

test("the manual inspection URLs are unique sitemap canonicals and the 75 guides have meaningful static openings", () => {
  const urls = read("docs/research/growth-33-url-inspection.txt").match(/^https:\/\/\S+/gm);
  assert.equal(urls.length, new Set(urls).size);
  const sitemap = read("sitemap.xml");
  assert.ok(urls.every(url => url.endsWith("/sitemap.xml") || sitemap.includes(`<loc>${url}</loc>`)));
  for (const { slug } of manifest) {
    const html = read(`card/${slug}/index.html`);
    const lead = html.match(/class="hero-copy"[^>]*>([\s\S]*?)<\/p>/)?.[1];
    assert.ok(lead?.replace(/<[^>]*>/g, "").trim().length > 80, slug);
    assert.ok(html.includes(`rel="canonical" href="https://manascout.co.uk/card/${slug}/"`), slug);
    const heading = html.match(/<h1\b[^>]*>([^<]+)<\/h1>/);
    assert.ok(heading?.[1].trim(), slug);
    assert.match(html, /<meta name="robots" content="index,follow,max-image-preview:large"/, slug);
    assert.match(html, /<img\b[^>]+alt="[^"]+\S"/, slug);
    assert.ok(sitemap.includes(`<loc>https://manascout.co.uk/card/${slug}/</loc>`), slug);
  }
});
