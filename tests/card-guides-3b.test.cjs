const guideStyle = require('./helpers/asset-fingerprint.cjs')('assets/css/guide-editorial.css');
const appAsset = require('./helpers/asset-fingerprint.cjs')('assets/js/app.js');
const exactNavigation = require('./helpers/exact-navigation.cjs');
const currentGuideReview = require("./helpers/current-guide-review.cjs");
const currentSnippet = require("./helpers/current-guide-snippet.cjs");
const guideCount = require("../data/guides.json").length;
const phase6=JSON.parse(require('node:fs').readFileSync('docs/phase6-search-growth.json','utf8'));
const phase5={...JSON.parse(require('node:fs').readFileSync('docs/us-search-baseline.json','utf8')).guides,...phase6.upgrades,...phase6.metadata_only};
/* Catalogue fixtures checked 4 November 2026 against the ledger's external sources.
 * HTTP/DOM fixtures exercise real shared helpers; they do not prove a live API or physical foil. */
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const ledger=JSON.parse(read('docs/card-guide-research-3b.json'));
const plain=s=>s.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#x27;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const graph=s=>JSON.parse(s.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
// Independent original-set facts, not values inferred from legacy ManaScout HTML.
const originals={
 'birds-of-paradise':['Birds of Paradise','LEA','186','1993-08-05','rare','Mark Poole','Nonfoil only',8],
 'dockside-extortionist':['Dockside Extortionist','C19','24','2019-08-23','rare','Forrest Imel','Nonfoil only',6],
 'doubling-season':['Doubling Season','RAV','158','2005-10-07','rare','Wayne Reynolds','Nonfoil, traditional foil',15],
 'jeskas-will':["Jeska's Will",'CMR','187','2020-11-20','rare','Izzy','Nonfoil, traditional foil',8],
 'mystic-sanctuary':['Mystic Sanctuary','ELD','247','2019-10-04','common','Randy Vargas','Nonfoil, traditional foil',5],
 'path-to-exile':['Path to Exile','CON','15','2009-02-06','uncommon','Todd Lockwood','Nonfoil, traditional foil',10],
 'smaug-wicked-worm':['Smaug, Wicked Worm','HOB','164','2026-08-14','rare','Antonio José Manzanedo','Nonfoil, traditional foil',3],
 'swords-to-plowshares':['Swords to Plowshares','LEA','40','1993-08-05','uncommon','Jeff A. Menges','Nonfoil only',10],
 'teferis-protection':["Teferi's Protection",'C17','8','2017-08-25','rare','Chase Stone','Nonfoil only',11],
 'the-theorist-jace-beleren':['The Theorist, Jace Beleren','FRA','43','2026-10-02','mythic rare','Ekaterina Burmak','Nonfoil, traditional foil',6]
};
const slugs=Object.keys(originals),app=read('assets/js/app.js');
const card=slug=>ledger.cards.find(x=>x.slug===slug);
const rows=slug=>[...read(`card/${slug}/index.html`).match(/<tbody>([^]*?)<\/tbody>/)[1].matchAll(/<tr>([^]*?)<\/tr>/g)].map(x=>plain(x[1]));
const row=(slug,code,number)=>card(slug).records.find(x=>x.code===code&&x.number===String(number));
const copy=slug=>plain(read(`card/${slug}/index.html`).split('<main')[1].split('</main>')[0]);
function exact(slug,code,number,artist,finish){const r=row(slug,code,number);assert.ok(r,`${slug} ${code} ${number}`);assert.equal(r.artist,artist);assert.equal(r.finish,finish);const i=card(slug).records.indexOf(r);assert.ok(rows(slug)[i].includes(artist));assert.ok(rows(slug)[i].includes(finish));}
for(const slug of slugs){
 const g=currentSnippet(slug,{...card(slug),...(phase5[slug]||{})}),html=read(`card/${slug}/index.html`),url=`https://manascout.co.uk/card/${slug}/`,[name,code,number,date,rarity,artist,finish,count]=originals[slug];
 test(`${name}: original set/number/rarity/artist/finishes and exact identity agree with verified fixtures`,()=>{
  assert.equal(g.name,name);assert.equal(g.first[1],code);assert.equal(g.first[2],number);assert.equal(g.first_release_date,date);assert.equal(g.first[4],rarity);assert.equal(g.first[5],artist);assert.equal(g.first[6],finish);
  assert.ok(html.includes(`class="printing-guide" data-card-name="${name.replace(/'/g,'&#x27;')}"`));const quick=copy(slug).split('QUICK ANSWER')[1].split('Loading current')[0];assert.ok(quick.includes(`${code} #${number}`));assert.ok(quick.includes(artist));assert.ok(quick.includes(rarity));assert.ok(quick.includes(finish.toLowerCase()));
 });
 test(`${name}: canonical/social metadata and linked Article/WebPage/Breadcrumb schema stay consistent`,()=>{
  const ld=graph(html),page=ld.find(x=>x['@type']==='WebPage'),article=ld.find(x=>x['@type']==='Article'),crumb=ld.find(x=>x['@type']==='BreadcrumbList');assert.equal(page.url,url);assert.equal(page.mainEntity['@id'],article['@id']);assert.equal(article.mainEntityOfPage['@id'],page['@id']);assert.equal(article.about.name,name);assert.equal(article.dateModified,currentGuideReview(slug, phase5[slug]?.reviewed||'2026-11-04'));assert.equal(article.description,g.description);assert.equal(crumb.itemListElement.at(-1).item,url);
  assert.equal(plain(html.match(/<title>([^]*?)<\/title>/)[1]),g.title);assert.ok(html.includes(`<link rel="canonical" href="${url}">`));assert.ok(html.includes(`<meta property="og:url" content="${url}">`));assert.ok(html.includes('<meta name="robots"'));assert.ok(g.description.length>100);assert.equal(article.citation.length,new Set(article.citation).size);assert.ok(article.citation.every(x=>/^https:\/\//.test(x)&&!x.includes('manascout.co.uk')));assert.doesNotMatch(JSON.stringify(ld),/"(?:Offer|Product|AggregateRating|price|ratingValue)"/);
 });
 test(`${name}: researched shortlist, accessible sections and the existing shared explorer remain intact`,async()=>{
  assert.equal(g.records.length,count);assert.equal(rows(slug).length,count);for(const [i,r]of g.records.entries()){const text=rows(slug)[i];for(const v of [`${r.code} #${r.number}`,r.artist,r.finish,r.art])assert.ok(text.includes(v),v);assert.ok(graph(html).find(x=>x['@type']==='Article').citation.includes(r.source));}
  for(const key of ['quick','rules','history','shortlist','art','foil','choice','pick','printings','related','sources'])assert.ok(html.includes(`id="${slug}-${key}-heading"`));for(const id of ['card-details','printings-status','printings-container'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1);
  assert.match(html,/<div class="table-wrap" role="region"[^>]+tabindex="0">/);assert.match(html,/<caption>/);assert.match(html,/<th scope="row">/);assert.ok(html.includes(guideStyle));assert.ok(html.includes(appAsset));assert.ok(html.includes('/assets/js/card-page.js'));assert.match(html,/<noscript>/);assert.doesNotMatch(html,/data-ms-flip|data-ms-nonfoil/);
  for(const related of g.related)assert.ok(html.includes(`href="/card/${related}/"`));
  const calls=[],c={API:'https://api.scryfall.com',encodeURIComponent,getScryfall:async u=>{calls.push(u);return{name};}};vm.createContext(c);vm.runInContext(app.slice(app.indexOf('  async function namedCard('),app.indexOf('  async function cardId(')),c);assert.equal((await c.namedCard(name)).name,name);assert.equal(new URL(calls[0]).searchParams.get('exact'),name);assert.equal(calls.length,1);
 });
}
test('Birds: Seventh Edition foil star, artists and later retro frame are distinct physical records',()=>{
 exact('birds-of-paradise','7ED','231','Edward P. Beard, Jr.','Nonfoil only');exact('birds-of-paradise','7ED','231★','Edward P. Beard, Jr.','Traditional foil only');assert.match(row('birds-of-paradise','7ED',231).art,/white border/);assert.match(row('birds-of-paradise','7ED','231★').art,/black-border/);exact('birds-of-paradise','PM11','165★','Terese Nielsen','Traditional foil only');exact('birds-of-paradise','RAV',153,'Marcelo Vignali','Nonfoil, traditional foil');exact('birds-of-paradise','DMR',439,'Darrell Riche','Nonfoil, traditional foil');assert.match(copy('birds-of-paradise'),/physical Alpha card has no printed collector number/);
});
test('Dockside: original, etched and borderless artwork are separated; ban is dated and printing-independent',()=>{
 exact('dockside-extortionist','C19',24,'Forrest Imel','Nonfoil only');exact('dockside-extortionist','2X2',107,'Lie Setiawan','Nonfoil, traditional foil');exact('dockside-extortionist','2X2',360,'Douglas Shuler','Nonfoil, traditional foil');exact('dockside-extortionist','2X2',452,'Lie Setiawan','Etched foil only');exact('dockside-extortionist','TLE',28,'Viacom','Nonfoil, traditional foil');assert.equal(row('dockside-extortionist','PLST','2X2-107').year,'Later reprint');const s=copy('dockside-extortionist');for(const text of ['Mystic Intellect','once','as the trigger resolves','Legality checked 4 November 2026','23 September 2024','across every printing'])assert.ok(s.includes(text),text);
});
test('Doubling Season: original rare, shared paintings and three premium foil families are protected',()=>{
 exact('doubling-season','RAV',158,'Wayne Reynolds','Nonfoil, traditional foil');exact('doubling-season','CMM',557,'Chuck Lukacs','Etched foil only');exact('doubling-season','WOT',101,'Kemonomichi','Confetti foil only');exact('doubling-season','FDN',428,'Kawasumi','Traditional foil only');exact('doubling-season','FDN',438,'Kawasumi','Fracture foil only');exact('doubling-season','PZA',11,'Kevin Eastman','Nonfoil, traditional foil');assert.equal(row('doubling-season','WOT',81).artist,row('doubling-season','WOT',101).artist);assert.match(copy('doubling-season'),/not double loyalty counters added as the cost/);assert.match(copy('doubling-season'),/two paintings across three collector records/);
});
test('Jeska: casting-time commander check, Storm identity and Japanese silver-scroll record remain precise',()=>{
 exact('jeskas-will','CMR',668,'Izzy','Nonfoil, traditional foil');exact('jeskas-will','CLB',799,'Izzy','Nonfoil only');exact('jeskas-will','SLD',1744,'Miguel Mercado','Nonfoil, traditional foil');exact('jeskas-will','SOA',44,'Eliot Baum','Nonfoil, traditional foil');exact('jeskas-will','SOA',109,'Shiro Yayoi','Nonfoil only');exact('jeskas-will','SOA',174,'Shiro Yayoi','Silver-scroll foil only');const s=copy('jeskas-will');assert.match(s,/as you cast/);assert.match(s,/does not undo the chosen modes/);assert.match(s,/need not be Jeska or your own commander/);assert.match(s,/not the 2021 Mystical Archive’s STA/);
});
test('Mystic Sanctuary: first common, three OTHER Islands, retro foil and actual banned formats',()=>{
 exact('mystic-sanctuary','ELD',247,'Randy Vargas','Nonfoil, traditional foil');exact('mystic-sanctuary','TSR',408,'Randy Vargas','Nonfoil, traditional foil');exact('mystic-sanctuary','MB2',110,'Randy Vargas','Nonfoil only');exact('mystic-sanctuary','SLD',2143,'Amélie Fléchais','Traditional foil only');const s=copy('mystic-sanctuary');for(const t of ['three or more other Islands','not a basic land','not to your hand','Modern and Pauper banned lists','4 November 2026'])assert.ok(s.includes(t),t);
});
test('Path: distinct early promo artists, panorama/Arcane numbers, Masters art and nonfoil Zeta are protected',()=>{
 exact('path-to-exile','DCI',24,'Rebecca Guay','Traditional foil only');exact('path-to-exile','F15',7,'Raf Sarmento','Traditional foil only');exact('path-to-exile','SLD',226,'Marija Tiurina','Nonfoil, traditional foil');exact('path-to-exile','SLD',477,'Riot Games','Nonfoil, traditional foil');exact('path-to-exile','CMM',626,'Ron Spears','Nonfoil, traditional foil');exact('path-to-exile','SLZ',7,'MSCHF','Nonfoil only');const s=copy('path-to-exile');assert.match(s,/land search is optional/);assert.match(s,/none of the spell’s effects happen/);assert.match(s,/five-card borderless panorama/);
});
test('Smaug: three HOB records share two illustrations; no headliner/other Smaug identity is imported',()=>{
 exact('smaug-wicked-worm','HOB',164,'Antonio José Manzanedo','Nonfoil, traditional foil');exact('smaug-wicked-worm','HOB',245,'Tyler Jacobson','Nonfoil, traditional foil');exact('smaug-wicked-worm','HOB',281,'Tyler Jacobson','Surge foil only');assert.deepEqual(card('smaug-wicked-worm').colour_identity,['B','R']);const s=copy('smaug-wicked-worm');assert.match(s,/creates tapped Treasures/);assert.match(s,/headliner is not a premium printing of/);assert.match(s,/same-release treatments/);assert.ok(card('smaug-wicked-worm').records.every(r=>r.code==='HOB'));
});
test('Swords: Alpha is catalogue 40, with uncommon rarity and distinct Judge/FTV artists',()=>{
 exact('swords-to-plowshares','LEA',40,'Jeff A. Menges','Nonfoil only');exact('swords-to-plowshares','J13',1,'Sam Wolfe Connelly','Traditional foil only');exact('swords-to-plowshares','V13',2,'Terese Nielsen','Traditional foil only');exact('swords-to-plowshares','STA',73,'Nagano','Nonfoil, traditional foil, etched foil');exact('swords-to-plowshares','PIP',173,'Alex Konstad','Nonfoil, traditional foil');exact('swords-to-plowshares','PIP',701,'Alex Konstad','Surge foil only');const s=copy('swords-to-plowshares');assert.match(s,/Beta and Unlimited editions are catalogued as #41/);assert.match(s,/not a number printed on the original card/);
});
test('Teferi: original nonfoil, two Secret Lair finish matrices, etched and crossover identity remain separate',()=>{
 exact('teferis-protection','C17',8,'Chase Stone','Nonfoil only');exact('teferis-protection','SLD',164,'Kieran Yanner','Traditional foil only');exact('teferis-protection','SLD',1691,'Steve Argyle','Nonfoil, traditional foil');exact('teferis-protection','2X2',424,'Chase Stone','Etched foil only');exact('teferis-protection','2X2',343,'Greg Staples','Nonfoil, traditional foil');exact('teferis-protection','MAR',51,'Jack Kirby','Nonfoil, traditional foil');const s=copy('teferis-protection');assert.match(s,/You remain in the game/);assert.match(s,/Phasing out does not make a permanent leave the battlefield/);assert.match(s,/keeps Teferi’s Protection’s underlying rules identity/);
});
test('The Theorist: six precise records, four artists, no invented nonfoil showcase or Commander permission',()=>{
 exact('the-theorist-jace-beleren','FRA',363,'Miles Johnston','Nonfoil, traditional foil');exact('the-theorist-jace-beleren','FRA',405,'Yukie Tajima','Traditional foil only');exact('the-theorist-jace-beleren','FRA',415,'Yukie Tajima','Fracture foil only');exact('the-theorist-jace-beleren','FRA',443,'ONIKU kuitai','Traditional foil only');exact('the-theorist-jace-beleren','PFRA','43p','Ekaterina Burmak','Nonfoil, traditional foil');assert.equal(row('the-theorist-jace-beleren','FRA',443).release_date,'2026-10-23');assert.equal(row('the-theorist-jace-beleren','FRA',43).release_date,'2026-10-02');const s=copy('the-theorist-jace-beleren');assert.match(s,/no permission saying it can be your commander/);assert.match(s,/not an invented SLD-numbered later reprint/);assert.match(s,/triggered ability makes you draw/);assert.equal(new Set(card('the-theorist-jace-beleren').records.map(r=>r.artist)).size,4);
});
test('all ten names retain real shared guide links and exact-printing/finish handoff from home/search/guide contexts',()=>{
 const GUIDE_SLUGS=new Set(require("../assets/js/guide-catalogue.js").slugs);assert.equal(GUIDE_SLUGS.size, guideCount);
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');const code=app.slice(app.indexOf('  function guideLink('),app.indexOf('  function retailerActions('));
 for(const key of slugs){const name=originals[key][0];for(const pathname of ['/','/?q='+encodeURIComponent(name),`/card/${key}/`]){const c={...exactNavigation.context(pathname),URLSearchParams,esc,selectedFinish:()=> 'foil'};vm.createContext(c);vm.runInContext(code,c);const card={name,id:'11111111-1111-4111-8111-111111111111'};if(pathname.startsWith('/card/'))assert.equal(c.guideLink(card),'');else assert.ok(c.guideLink(card).includes(`/card/${key}/`));const href=c.deckLink(card).match(/href="([^"]+)"/)[1].replace(/&amp;/g,'&'),url=new URL(href,'https://manascout.co.uk');assert.equal(url.searchParams.get('printing'),card.id);assert.equal(url.searchParams.get('finish'),'foil');assert.equal(url.searchParams.get('card'),name);assert.equal(url.searchParams.get('guide'),`/card/${key}/`);}}
});
test('all ten headers retain working search toggle, submit, Escape and focus restoration',async()=>{
 const {dom}=require('./helpers/card-dom.cjs');for(const slug of slugs){const d=dom();const make=(tag,id)=>{const x=new d.Element(tag);x.setAttribute('id',id);d.document.body.append(x);return x;};const toggle=make('button','guide-search-toggle'),panel=make('div','guide-search-panel'),form=make('form','guide-search-form'),input=make('input','guide-card-search');panel.hidden=true;const window={setTimeout:fn=>fn(),location:{href:''}},c={document:d.document,window,encodeURIComponent};vm.createContext(c);const code=[...read(`card/${slug}/index.html`).matchAll(/<script>([^]*?)<\/script>/g)].at(-1)[1];vm.runInContext(code,c);await toggle.emit('click');assert.equal(panel.hidden,false);assert.equal(d.document.activeElement,input);input.value=originals[slug][0];await form.emit('submit');assert.equal(window.location.href,'/?q='+encodeURIComponent(input.value));for(const fn of d.document.listeners.keydown)fn({key:'Escape'});assert.equal(panel.hidden,true);assert.equal(d.document.activeElement,toggle);}
});
test('sitemap provenance preserves older meaningful dates rather than blanket refreshing all URLs',()=>{
 const entries=ledger.sitemap_lastmod.entries;assert.equal(Object.keys(entries).length,63);const dates=Object.values(entries).map(x=>x.lastmod);assert.deepEqual(Object.fromEntries(["2026-11-01", "2026-11-02", "2026-11-04", "2026-11-05", "2026-11-07", "2026-11-09", "2026-11-10"].map(d=>[d,dates.filter(x=>x===d).length])),{"2026-11-01": 4, "2026-11-02": 10, "2026-11-04": 21, "2026-11-05": 3, "2026-11-07": 10, "2026-11-09": 6, "2026-11-10": 9});assert.equal(entries['https://manascout.co.uk/deck/'].lastmod,'2026-11-07');assert.equal(entries['https://manascout.co.uk/card/the-one-ring/'].lastmod,'2026-11-10');assert.equal(entries['https://manascout.co.uk/'].lastmod,'2026-11-09');for(const slug of slugs)assert.equal(entries[`https://manascout.co.uk/card/${slug}/`].lastmod,'2026-11-04');
});
