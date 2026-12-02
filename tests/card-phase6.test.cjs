const currentGuideReview = require("./helpers/current-guide-review.cjs");
const currentSnippet = require("./helpers/current-guide-snippet.cjs");
const {assertPreserved}=require("./helpers/preserved-hash.cjs");
const guideCount = require("../data/guides.json").length;
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8'),ledger=JSON.parse(read('docs/phase6-search-growth.json')),old=JSON.parse(read('docs/us-search-baseline.json'));
const plain=s=>s.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#x27;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const graph=s=>JSON.parse(s.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
const canonical=slug=>'https://manascout.co.uk/card/'+slug+'/';
const originals={'captain-james-t-kirk':['trk','142','Jason Pastrana','2026-11-13',4],'smaug-the-magnificent':['hob','110','Francisco Miyara','2026-08-14',4],'bloodline-recollector':['fra','49','Cynthia Sheppard','2026-10-02',4],'sheoldred-the-apocalypse':['dmu','107','Chris Rahn','2022-09-09',9]};
for(const [slug,g]of Object.entries(ledger.new_guides)){
 const s=read(`card/${slug}/index.html`),first=g.records.find(r=>r.id===g.first_id),url=canonical(slug);
 test(`${slug}: original identity and every physical shortlist record retained`,()=>{assert.deepEqual([first.set,first.collector_number,first.artist,first.released_at,g.records.length],originals[slug]);assert.ok(s.includes(g.opening));assert.ok(plain(g.opening).split(/\s+/).length<100);assert.equal((s.match(/<img\b/g)||[]).length,1);assert.ok(s.includes(first.image_uris.normal.replaceAll('&','&amp;')));for(const r of g.records){assert.ok(s.includes(r.source));assert.ok(plain(s).includes(`${r.set.toUpperCase()} #${r.collector_number}`));assert.ok(plain(s).includes(r.artist));assert.ok(plain(s).includes(r.finish));}assert.equal((s.match(/<tr><th scope="row">/g)||[]).length,g.records.length);});
 test(`${slug}: canonical, social image, descriptions and truthful dates align`,()=>{assert.equal(plain(s.match(/<title>([^]*?)<\/title>/)[1]),g.title);assert.ok(s.includes(`<link rel="canonical" href="${url}">`));for(const key of ['description','og:description','twitter:description'])assert.equal(plain(s.match(new RegExp('(?:name|property)="'+key+'" content="([^"]+)"'))[1]),g.description);const nodes=graph(s);for(const type of ['Article','WebPage']){const n=nodes.find(x=>x['@type']===type);assert.equal(n.datePublished,'2026-11-17');assert.equal(n.dateModified,'2026-11-17');}assert.doesNotMatch(JSON.stringify(nodes),/"(?:Product|Offer|AggregateRating|FAQPage|price|availability)"/);assert.equal(nodes.find(n=>n['@type']==='Article').image,first.image_uris.normal);});
 test(`${slug}: one accessible comparison action, exact lookup, fallback and contextual links`,()=>{assert.equal((s.match(/guide-primary-cta/g)||[]).length,1);assert.ok(s.includes('href="#'+slug+'-printings-heading"'));assert.ok(s.includes('id="'+slug+'-printings-heading" tabindex="-1"'));assert.ok(s.includes('data-card-name="'+g.lookup_name+'"'));for(const id of ['card-details','printings-status','printings-container'])assert.equal((s.match(new RegExp('id="'+id+'"','g'))||[]).length,1);for(const related of g.related)assert.ok(s.includes(`href="/card/${related}/"`));assert.match(s,/data-guide-static/);assert.match(s,/data-static-status/);assert.match(s,/guide-image-error/);});
}
const phase101=require('../docs/phase10-1-guides.json');
const addedUrls=Object.keys(phase101.guides).sort().map(slug=>'https://manascout.co.uk/card/'+slug+'/');
test('special-treatment scope: signed portrait, approximately 500 gold, exactly 500 serialized, distinct Sheoldred finishes',()=>{const page=slug=>plain(read('card/'+slug+'/index.html'));const kirk=page('captain-james-t-kirk'),smaug=page('smaug-the-magnificent'),blood=page('bloodline-recollector'),sheol=page('sheoldred-the-apocalypse');for(const x of ['William Shatner','approximately 250','Chris Rallis','regular foil Kirk is not a signed headliner'])assert.ok(kirk.includes(x));assert.ok(smaug.includes('approximately 500'));assert.ok(smaug.includes('not exactly 500'));assert.ok(smaug.includes('distinct gameplay identity from Smaug, Wicked Worm'));for(const x of ['500 serialized','Ordinary #49','Mark Poole','Double rainbow foil only','prepare layout'])assert.ok(blood.includes(x));for(const x of ['SDS #11','Nicky Barkla','Textured foil only','Step-and-compleat foil only','PDMU #107s','3 February 2023'])assert.ok(sheol.includes(x));});
test('fifteen evidence-led edits preserve all first-printing facts, one action and internally consistent modification dates',()=>{assert.equal(Object.keys(ledger.upgrades).length,15);for(const [slug,g]of Object.entries(ledger.upgrades)){const s=read(`card/${slug}/index.html`);assert.ok(g.opening.startsWith(g.previous.opening));assert.ok(s.includes(g.opening));assert.equal(plain(s.match(/<title>([^]*?)<\/title>/)[1]),currentSnippet(slug,g).title);assert.equal((s.match(/guide-primary-cta/g)||[]).length,1);const modified=currentGuideReview(slug,'2026-11-17');for(const n of graph(s).filter(n=>['Article','WebPage'].includes(n['@type'])))assert.equal(n.dateModified,modified);assert.ok(s.includes(`property="article:modified_time" content="${modified}"`));assert.ok(g.reason&&g.evidence.impressions>=10);assert.ok(!old.guides[slug]);}});
test('Phase 5 control titles, descriptions and all opening answers remain exact',()=>{for(const [slug,g]of Object.entries(old.guides)){const s=read(`card/${slug}/index.html`);assert.equal(plain(s.match(/<title>([^]*?)<\/title>/)[1]),currentSnippet(slug,g).title);assert.equal(s.match(/class="hero-copy">([^]*?)<\/p>/)[1],g.opening);assert.equal(plain(s.match(/name="description" content="([^"]+)"/)[1]),currentSnippet(slug,g).description);for(const n of graph(s).filter(n=>['Article','WebPage'].includes(n['@type'])&&n.dateModified))assert.equal(n.dateModified,currentGuideReview(slug,'2026-11-16'));}});
test('Guide registry and unique sitemap URLs retain originals and precise dated changes only',()=>{const registry=require("../assets/js/guide-catalogue.js").slugs;assert.equal(registry.length, guideCount);assert.equal(new Set(registry).size, guideCount);const entries=[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(m=>[m[1],m[2]]);assert.equal(entries.length, guideCount + 6);assert.equal(new Set(entries.map(x=>x[0])).size, guideCount + 6);for(const [url,date]of entries.filter(([url])=>!url.endsWith("/card/")))assert.equal(date,currentGuideReview(url.match(/\/card\/([^/]+)\//)?.[1],addedUrls.includes(url)?phase101.reviewed:url.endsWith("/deck/")?"2026-11-22":url.endsWith("/about/")?"2026-11-27":(url.endsWith("/support/")||url.endsWith("/original-mtg-printings/"))?"2026-11-30":ledger.sitemap[url]?.lastmod||Object.values(old.guides).find(g=>g.sitemap.url===url)?.sitemap.lastmod||old.original_sitemap[url]||require("../data/guides.json").find(guide=>url.endsWith(`/card/${guide.slug}/`))?.lastmod),url);assert.ok(entries.every(([u])=>!/[?#]/.test(u)));});
test('Cynette retains its exact historical identity in the weekly archive', () => {
  const archive = JSON.parse(read('index.html').match(/id="card-week-archive-data"[^>]*>([^]*?)<\/script>/)[1]);
  const cynette = archive.entries.find(entry => entry.week === 8);
  assert.equal(cynette.card, 'Cynette, Jelly Drover');
  assert.equal(cynette.printingId, ledger.cotw.id);
  assert.equal(cynette.treatment, 'Nonfoil');
  assert.equal(cynette.status, 'archived');
  assert.equal(archive.entries.find(entry => entry.week === 7).status, 'archived');
});
test('Cynette loader accepts only verified UUID, name, artist, English and nonfoil-only finish; API failure retains static record',async()=>{const {dom}=require('./helpers/card-dom.cjs'),d=dom(),weekly=new d.Element('article');weekly.dataset={weeklySet:'j25',weeklyNumber:'35'};const image=new d.Element('img'),link=new d.Element('a');image.src='static';const good={...ledger.cotw,lang:'en',games:['paper'],set_name:'Foundations Jumpstart',image_uris:{normal:'https://cards.scryfall.io/fixture.jpg'}};const c={urlState:require('../assets/js/url-state.js'),presentation:{...require("../assets/js/printing-presentation.js"),enhance(){}},console:{warn(){}},URLSearchParams,API:'https://api.scryfall.com',weekly,weeklyImage:image,weeklyPrinting:new d.Element('p'),weeklyLink:link,norm:s=>String(s).toLowerCase(),cardImage:c=>c.image_uris.normal,guideSlug:s=>s,getScryfall:async()=>c.response,response:good};vm.createContext(c);const src=read('assets/js/scoutboard.js');vm.runInContext(src.slice(src.indexOf('  function linkToCard('),src.indexOf('  /* ========================================\n     HOMEPAGE / RESULT STATES')),c);vm.runInContext(src.slice(src.indexOf('  const weeklyProfiles ='),src.indexOf('  void loadWeekly();')),c);await c.loadWeekly();assert.equal(image.src,good.image_uris.normal);assert.ok(link.href.includes('finish=nonfoil'));for(const extra of [{id:'wrong'},{name:'Other'},{artist:'Other'},{lang:'de'},{finishes:['foil']},{finishes:['nonfoil','foil']},{collector_number:'36'}]){image.src='static';link.href='exact-static';c.response={...good,...extra};await c.loadWeekly();assert.equal(image.src,'static');assert.equal(link.href,'exact-static');}c.getScryfall=async()=>{throw Error('offline')};await c.loadWeekly();assert.equal(image.src,'static');});
test('analytics remains disabled by default after the Phase 6.1 adapter addition; preserved core and no commercial integration',()=>{assert.match(read('assets/js/analytics-config.js'),/enabled: false/);const tracker=require('../assets/js/analytics.js').createTracker();assert.equal(tracker.track('search_success',{surface:'home',exact_printing:false}),false);for(const [p,hash]of Object.entries(ledger.preserved).filter(([p])=>p!=='assets/js/deck-studio.js'))assertPreserved(p,hash);for(const slug of Object.keys(ledger.new_guides)){const s=read(`card/${slug}/index.html`);assert.doesNotMatch(s,new RegExp('\\baffiliate\\b|buy now|merchant-logo|'+'tcg'+'player','i'));for(const href of [...s.matchAll(/href="(https?:\/\/[^"]+)"/g)].map(m=>m[1]))assert.ok(/^https:\/\/(?:manascout.co.uk|scryfall.com|magic.wizards.com)\//.test(href),href);}});

test('selected printing keeps artwork internal and its separate source bound to the exact record', () => {
  const {dom} = require('./helpers/card-dom.cjs'), d = dom();
  const urlState = require('../assets/js/url-state.js');
  d.document.querySelector = q => d.document.body.querySelector(q);
  d.document.body.innerHTML = '<figure data-guide-reference><a data-guide-reference-link href="?printing=older"><img src="original"></a><figcaption><span data-guide-reference-label>Original</span><a class="guide-reference-source" href="https://scryfall.com/card/trk/142">Source record</a></figcaption><p class="guide-image-error" hidden>Unavailable</p></figure>';
  const origin = 'https://manascout.co.uk';
  const c = {URL, presentation: {...require('../assets/js/printing-presentation.js'), enhance() {}},
    urlState, guidePath: name => urlState.guidePath(name, ['captain-james-t-kirk']),
    window: {location: new URL(origin + '/card/captain-james-t-kirk/'), ManaScoutRetailers: require('../assets/js/retailers.js')},
    document: d.document, guideName: 'Captain James T. Kirk', sameName: (a,b) => a === b,
    img: card => card.image_uris.normal, selectedFinish: () => 'foil', finishLabel: () => 'Foil'};
  const app = read('assets/js/app.js');
  vm.runInNewContext(app.slice(app.indexOf('  function scryfallSourceUrl('), app.indexOf('  function renderCard(')), c);
  const card = {id:'11111111-1111-4111-8111-111111111111', name: c.guideName, set:'trk', collector_number:'542',
    artist:'Josh Newton', lang:'en', image_uris:{normal:'selected'}, scryfall_uri:'https://scryfall.com/card/trk/542'};
  const art = d.document.body.querySelector('[data-guide-reference-link]');
  const source = d.document.body.querySelector('.guide-reference-source');
  source.removeAttribute = key => { delete source.attributes[key]; delete source[key]; };
  for (const raw of [card.scryfall_uri, '', 'https://example.com/card/trk/542']) {
    c.updateGuideReference({...card, scryfall_uri:raw});
    const selected = new URL(art.href, origin);
    assert.equal(selected.origin, origin);
    assert.equal(selected.pathname, '/card/captain-james-t-kirk/');
    assert.equal(selected.searchParams.get('printing'), card.id);
    assert.equal(selected.searchParams.get('finish'), 'foil');
    assert.match(art.getAttribute('aria-label'), /#542/);
    if (raw === card.scryfall_uri) assert.equal(source.href, raw);
    else assert.equal(source.getAttribute('href'), null);
  }
});
