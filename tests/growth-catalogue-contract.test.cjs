"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const read = relative => fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
const guides = require("../data/guides.json");
const evidence = require("../docs/research/growth-31-printings.json").guides;
const audit = require("../docs/research/growth-31-guide-audit.json");
const similarity = require("../docs/research/growth-31-similarity.json");
const cohort = require("./fixtures/ctr-editorial-2026-11.json");
const navigation = require("./fixtures/ctr-navigation-2026-12.json");
const editorial = require("../docs/research/growth-46-editorial-ledger.json").pages;
const hash = text => createHash("sha256").update(text).digest("hex");
const allGuideHTML = guides.map(guide => read(`card/${guide.slug}/index.html`));
const resource = slug => `https://manascout.co.uk/card/${slug}/`;

for (const [slug, guide] of Object.entries(evidence)) {
  test(`${guide.name} has sourced exact previews, static discovery and its own canonical`, () => {
    const html = read(`card/${slug}/index.html`);
    const records = new Map(guide.catalogue_records.map(record => [record.id, record]));
    assert.equal(records.get(guide.initial_printing_id)?.oracle_id, guide.oracle_id);
    assert.ok(Object.keys(guide.sources).some(label => /Wizards/.test(label)));
    assert.match(html, /<meta name="robots" content="index,follow,max-image-preview:large">/);
    assert.ok(html.includes(`rel="canonical" href="${resource(slug)}"`));
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && description);
    assert.equal(allGuideHTML.filter(doc => doc.includes(`<title>${title}</title>`)).length, 1);
    assert.equal(allGuideHTML.filter(doc => doc.includes(`name="description" content="${description}"`)).length, 1);
    const archive = read("card/index.html");
    assert.ok(archive.includes(`class="hub-guide" href="/card/${slug}/"`));
    assert.ok(read("sitemap.xml").includes(`<loc>${resource(slug)}</loc>`));
    assert.ok(html.includes(`data-guide-initial-printing="${guide.initial_printing_id}"`));
    assert.match(html, /<p class="hero-copy"><strong>[^<]+<\/strong>/);
    const exact = [...html.matchAll(/href="\?printing=([^&]+)&amp;finish=([^#]+)#collector-printings"/g)];
    assert.ok(exact.length >= 1);
    for (const [ , id, finish] of exact) {
      assert.equal(records.get(id)?.oracle_id, guide.oracle_id, id);
      assert.ok(records.get(id).finishes.includes(finish), `${id}/${finish}`);
    }
    for (const protectedSlug of Object.keys(cohort).filter(name => name !== "home")) {
      assert.ok(!html.includes(`href="/card/${protectedSlug}/"`), protectedSlug);
    }
  });
}

test("the CTR experiment verifies archived baselines and the narrowly reviewed Growth 4.4 candidate", () => {
  for (const slug of Object.keys(cohort)) {
    const page = read(slug === "home" ? "index.html" : `card/${slug}/index.html`)
      .replace('<script id="cookieyes" type="text/javascript" async ', '<script id="cookieyes" type="text/javascript" ')
      .replace('\n  <script defer src="/assets/js/cookie-settings.js"></script>', '')
      .replace(/(['"])\/assets\/([^?'"\s]+)\?[^'"]+\1/g, "$1/assets/$2$1");
    const content = page.slice(page.indexOf("<head>"), page.lastIndexOf(slug === "home" ? "</head>" : "</main>"));
    const reviewed = navigation[slug];
    const approved = reviewed.decemberCandidate || reviewed.growth46Candidate;
    // Primary links are generated and checked independently by validate-collector-release.py.
    const additions = content.match(/\n +<p data-foil-editorial-link>[^\n]+<\/p>/g) || [];
    assert.deepEqual(additions.map(hash), approved?.foilEditorialLinks || (reviewed.foilEditorialLink ? [reviewed.foilEditorialLink] : []), slug);
    const identifierLinks = content.match(/\n +<p data-identifier-link>[^\n]+<\/p>/g) || [];
    assert.deepEqual(identifierLinks.map(hash), reviewed.identifierLink ? [reviewed.identifierLink] : [], slug);
    const outsidePrimary = content
      .replace(/(<nav\b[^>]*aria-label="Primary navigation"[^>]*>)[\s\S]*?<\/nav>/, "$1</nav>")
      .replace(/\n +<p data-foil-editorial-link>[^\n]+<\/p>/, "")
      .replace(/\n +<p data-identifier-link>[^\n]+<\/p>/, "");
    const head = hash(page.match(/<head>[\s\S]*?<\/head>/)[0]);
    assert.equal(head, approved?.head || reviewed.growth44Candidate?.head || reviewed.head, slug);
    assert.equal(hash(outsidePrimary),
      approved?.outsidePrimaryNavigation || reviewed.growth44Candidate?.outsidePrimaryNavigation || reviewed.approvedOutsidePrimaryNavigation, slug);
    if (!approved && reviewed.growth44Candidate && slug !== "home") {
      assert.equal(head, reviewed.head, slug);
      const baseline = outsidePrimary.replace(/\n    <section class="guide-collector-module" id="g44-[^"]+"[\s\S]*?<\/section>/, "");
      assert.equal(hash(baseline), reviewed.approvedOutsidePrimaryNavigation, slug);
    }
  }
});

test("the dated assessment addresses the whole catalogue and identifies the protected cohort", () => {
  assert.deepEqual(audit.guides.map(row => row.slug), guides.filter(guide => guide.slug !== "griselbrand" && editorial[guide.slug]?.before !== null).map(guide => guide.slug));
  assert.equal(similarity.guides, audit.guides.length);
  assert.equal(audit.guides.filter(row => row.gsc).length, 10);
  assert.deepEqual(audit.guides.filter(row => row.protected_by_ctr_experiment).map(row => row.slug).sort(),
    Object.keys(cohort).filter(name => name !== "home").sort());
  assert.ok(audit.guides.every(row => row.primary_visitor_intent && row.proposed_individual_remediation));
});
