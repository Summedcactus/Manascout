const foilEditorial = require("./helpers/foil-editorial-sitemap.cjs");
const currentGuideReview = require("./helpers/current-guide-review.cjs");
const identification = require("../docs/research/growth-32-printings.json").guides;
const currentSnippet = require("./helpers/current-guide-snippet.cjs");
const guideCount = require("../data/guides.json").length;
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const phase6=JSON.parse(fs.readFileSync('docs/phase6-search-growth.json','utf8'));
const baseline=JSON.parse(fs.readFileSync('docs/us-search-baseline.json','utf8')),guides=baseline.guides;
const read=p=>fs.readFileSync(p,'utf8'),decode=s=>s.replace(/&amp;/g,'&').replace(/&#x27;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const plain=s=>decode(s.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const meta=(s,key)=>decode(s.match(new RegExp('<meta (?:name|property)="'+key+'" content="([^"]+)"'))[1]);
const slugs=fs.readdirSync('card').filter(s=>fs.existsSync(`card/${s}/index.html`));
const phase101=require('../docs/phase10-1-guides.json');
const addedUrls=Object.keys(phase101.guides).sort().map(slug=>'https://manascout.co.uk/card/'+slug+'/');
test('all permanent titles and descriptions remain unique and sensible in length',()=>{const titles=[],descriptions=[];assert.equal(slugs.length, guideCount);for(const slug of slugs){const s=read(`card/${slug}/index.html`),t=plain(s.match(/<title>([^]*?)<\/title>/)[1]),d=meta(s,'description');assert.ok(t.length>=30&&t.length<=90,`${slug} title ${t.length}`);assert.ok(d.length>=100&&d.length<=190,`${slug} description ${d.length}`);titles.push(t);descriptions.push(d);}assert.equal(new Set(titles).size, guideCount);assert.equal(new Set(descriptions).size, guideCount);});
for(const [slug,g]of Object.entries(guides)){
 const s=read(`card/${slug}/index.html`),url=g.sitemap.url;
 test(`${slug}: aligned title, social metadata and truthful editorial graph`,()=>{const title=plain(s.match(/<title>([^]*?)<\/title>/)[1]),description=meta(s,"description");const expected=currentSnippet(slug,g);assert.equal(title,expected.title);assert.equal(description,expected.description);for(const key of ['description','og:description','twitter:description'])assert.equal(meta(s,key),description);for(const key of ['og:title','twitter:title'])assert.equal(meta(s,key),title);const graph=JSON.parse(s.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];for(const type of ['Article','WebPage']){const node=graph.find(x=>x['@type']===type);assert.equal(node.description,description);if(type==='Article')assert.equal(node.dateModified,currentGuideReview(slug,'2026-11-16'));}assert.doesNotMatch(JSON.stringify(graph),/"(?:FAQPage|Product|Offer|AggregateRating|price|availability)"/);assert.equal(meta(s,'og:url'),url);assert.ok(s.includes(`<link rel="canonical" href="${url}">`));});
 test(`${slug}: concise factual answer and one primary accessible explorer action`,()=>{const answer=s.match(/class="hero-copy">([^]*?)<\/p>/)[1];assert.equal(answer,g.opening);assert.ok(plain(answer).split(/\s+/).length<=85);assert.equal((s.match(/class="guide-primary-cta"/g)||[]).length,1);const target=s.match(/class="guide-primary-cta" href="#([^"]+)">Compare printings/)[1];assert.ok(s.includes(`id="${target}" tabindex="-1"`));assert.ok(s.indexOf('guide-primary-cta')<s.indexOf('class="guide-static-art"'));const image=s.match(/<img\b[^>]+>/)[0];assert.match(image,/width="488" height="680"/);assert.match(image,/alt="[^"]{15,}"/);assert.match(s,/guide-image-error/);});
}
test('specific first-printing and rules facts preserved alongside direct route',()=>{const sol=read('card/sol-ring/index.html'),spock=read('card/mr-spock-science-officer/index.html'),swat=read('card/deflecting-swat/index.html');assert.ok(sol.includes(`/card/sol-ring/?printing=${baseline.catalogue_checks['sol-original'].id}&amp;finish=nonfoil#sol-printings-heading`));assert.match(plain(guides['sol-ring'].opening),/Alpha in August 1993/);assert.match(plain(guides['arcane-signet'].opening),/Brawl decks, released on 4 October 2019/);assert.match(plain(guides['rhystic-study'].opening),/Prophecy on 5 June 2000/);assert.match(plain(guides['mr-spock-science-officer'].opening),/MTG card.*released on 13 November 2026/);assert.match(spock,/<details class="guide-context"><summary>Pre-release legality note/);assert.match(plain(spock),/Commander.*/);const answer=plain(swat.match(/class="printings-section guide-intent-answer"[^]*?<\/section>/)[0]);for(const phrase of ['cannot counter spells or abilities','there are no targets to redirect','cannot change the number of targets or remove untargeted instructions','overloaded Cyclonic Rift'])assert.ok(answer.includes(phrase),phrase);assert.ok(swat.includes(baseline.rules_source.url));});
test('sitemap retains guide cohorts and reflects Deck Studio and Contact changes',()=>{const s=read('sitemap.xml'),entries=[...s.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(m=>[m[1],m[2]]);assert.equal(entries.length, guideCount + 7 + foilEditorial.collectorPaths.length);const historic=[...Object.keys(baseline.original_sitemap).filter(url=>!url.endsWith("/contact/")),...Object.keys(phase6.new_guides).map(slug=>'https://manascout.co.uk/card/'+slug+'/'),...addedUrls];assert.deepEqual(entries.map(([url])=>url).filter(url=>historic.includes(url)),historic);for(const [url,date]of entries.filter(([url])=>historic.includes(url)&&!url.endsWith("/card/")))assert.equal(date,currentGuideReview(url === "https://manascout.co.uk/" ? "home" : url.match(/\/card\/([^/]+)\//)?.[1],addedUrls.includes(url)?phase101.reviewed:url.endsWith("/deck/")?"2026-11-22":phase6.sitemap[url]?.lastmod||(Object.values(guides).some(g=>g.sitemap.url===url)?'2026-11-16':baseline.original_sitemap[url])),url);assert.ok(entries.every(([u])=>!/[?#]/.test(u)&&!u.includes('/us/')));for(const slug of slugs){const html=read(`card/${slug}/index.html`);assert.ok(html.includes(`<link rel="canonical" href="https://manascout.co.uk/card/${slug}/">`));assert.doesNotMatch(html,/hreflang=/);}});
test('reviewed source links survive internalisation and purchase-link removal',()=>{for(const [path,original]of Object.entries(baseline.original_external_destinations)){const s=read(path),links=[...s.matchAll(/href="(https?:\/\/[^"]+)"/g)].map(m=>decode(m[1]));let expected = phase6.external_destination_updates[path] || original;
if (path === 'index.html') expected = expected.filter(url => ![
  'https://scryfall.com/card/j25/35/cynette-jelly-drover',
  'https://magic.wizards.com/en/products/foundations/card-image-gallery'
].includes(url)).concat('https://scryfall.com/card/msh/394/doctor-doom',
  'https://magic.wizards.com/en/news/feature/collecting-marvel-super-heroes',
  'https://magic.wizards.com/en/news/announcements/secret-lair-announces-doomsdrop').sort();
const comparison = identification[path.match(/^card\/([^/]+)\//)?.[1]];
if (comparison?.sources) expected = [...new Set([...expected, ...Object.values(comparison.sources)])].sort();
const guideAudit = require('../docs/research/growth-34-link-audit.json').per_guide[path.match(/^card\/([^/]+)\//)?.[1]];
const converted = new Set(guideAudit?.removed_external_destinations || []);
assert.deepEqual([...new Set(links)].sort(),expected.filter(url => !converted.has(url) && new URL(url).hostname !== "www.cardmarket.com"),path);assert.doesNotMatch(s,new RegExp('tcg'+'player','i'));}});
test('instrumented pages load the central boundary before consumers, with no direct provider injection',()=>{
 for(const path of ['index.html','card/index.html','deck/index.html',...slugs.map(slug=>`card/${slug}/index.html`)]){
  const html=read(path),scripts=[...html.matchAll(/<script\b[^>]*src="\/assets\/js\/([^"?]+)/g)].map(match=>match[1]);
  assert.equal(scripts.filter(script=>script==='analytics.js').length,1);
  assert.ok(scripts.includes('guide-catalogue.js')&&scripts.indexOf('guide-catalogue.js')<scripts.indexOf('analytics.js'));
  for(const consumer of ['app.js','deck-studio.js','comparisons.js']){
   if(scripts.includes(consumer))assert.ok(scripts.indexOf('analytics.js')<scripts.indexOf(consumer),path);
  }
  assert.doesNotMatch(html,/googletagmanager|posthog|plausible|createTracker\(/i);
 }
 const js=read('assets/js/analytics.js');
 assert.doesNotMatch(js,/sendBeacon\(|localStorage|sessionStorage|document\.cookie/);
 assert.match(js,/environment\.ManaScoutAnalytics = tracker/);
});
