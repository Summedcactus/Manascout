const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('assets/js/app.js','utf8');
const guides=Object.keys(require('../docs/phase61-baseline.json').guides).map(name=>({name}));
const references=JSON.parse(fs.readFileSync('docs/phase1-reference-verification.json','utf8'));
const verifiedComparisons=require('../docs/research/growth-32-printings.json').guides;
const edited = require("../docs/research/growth-46-editorial-ledger.json").pages;
const registry=new Set(require("../assets/js/guide-catalogue.js").slugs);
test('every original permanent guide exposes one compact navigation, static reference and early comparison',()=>{
 for(const g of guides){
  const s=fs.readFileSync(`card/${g.name}/index.html`,'utf8');
  assert.equal((s.match(/class="guide-jump-links"/g)||[]).length,1,g.name);
  assert.equal((s.match(/data-guide-static/g)||[]).length,1,g.name);
  const additionalFigures = Object.keys(verifiedComparisons[g.name]?.figures || {}).length;
  const priorFigures = g.name === "mr-spock-science-officer" ? 5 : 1;
  const historic = s.replace(/<section\b[^>]*data-guide-still[^>]*>[\s\S]*?<\/section>/g, "");
  assert.equal((historic.match(/<img\b/g) || []).length, priorFigures + additionalFigures, g.name);
  assert.match(s,/class="printing-guide"/);assert.match(s,/guide-editorial.css/);
  const nav=s.match(/<nav class="guide-jump-links"[^]*?<\/nav>/)[0];
  assert.match(nav,/Sources/);assert.match(nav,/Printing shortlist/);if([...Object.keys(JSON.parse(fs.readFileSync('docs/phase6-search-growth.json','utf8')).upgrades),...Object.keys(JSON.parse(fs.readFileSync('docs/phase6-search-growth.json','utf8')).new_guides),'mr-spock-science-officer','sol-ring','arcane-signet','rhystic-study','deflecting-swat'].includes(g.name)) assert.match(nav,/<a class="guide-primary-cta" href="#[^"]+-printings-heading">Compare printings<\/a>/);else assert.match(nav,/Live explorer/);
  const history=s.search(/<section[^>]+aria-labelledby="[^"]*-history-heading"/);
  if (edited[g.name]) assert.ok(s.indexOf('<table class="printings-table"') < s.indexOf('id="printings-container"'), g.name);
  else assert.ok(s.indexOf('<table class="printings-table"')<history,g.name);
  assert.match(s,/guide-skip/);assert.match(s,/guide-image-error/);assert.match(s,/data-static-status/);
 }
});
test('new reference images retain the verified source identity and never use inferred image URLs',()=>{
 assert.equal(Object.keys(references.records).length,38);
 for(const [slug,r]of Object.entries(references.records)){
  assert.equal(r.verified,true,slug);assert.ok(r.image.startsWith('https://cards.scryfall.io/'));
  assert.ok(r.image.includes(r.id));
  const s=fs.readFileSync(`card/${slug}/index.html`,'utf8');
  assert.ok(s.includes(r.image.replace(/&/g,'&amp;')),slug);
  assert.ok(s.includes(r.source.replace(/&/g,'&amp;')),slug);
  assert.match(s,/<img[^>]+width="488" height="680"[^>]+fetchpriority="high"/);
 }
});
const urlState = require('../assets/js/url-state.js');
const guidePath = name => urlState.guidePath(name, [...registry]);
const retailers = require('../assets/js/retailers.js');

function links(finish='foil'){
 const c={presentation:{...require("../assets/js/printing-presentation.js"),enhance(){}},urlState,guidePath,window:{location:new URL('https://manascout.co.uk/')},URLSearchParams,
  esc:s=>String(s).replace(/&/g,'&amp;'),selectedFinish:()=>finish};
 vm.createContext(c);vm.runInContext(app.slice(app.indexOf('  function guideLink('),app.indexOf('  function retailerActions(')),c);return c;
}
test('guide links carry the selected exact printing and finish without inventing unknown routes',()=>{
 for(const finish of ['foil','nonfoil','etched']){
  const c=links(finish),id='11111111-1111-4111-8111-111111111111';
  const href=c.guideLink({name:'Sol Ring',id}).match(/href="([^"]+)"/)[1].replace(/&amp;/g,'&');
  const url=new URL(href,'https://manascout.co.uk');assert.equal(url.pathname,'/card/sol-ring/');
  assert.equal(url.searchParams.get('printing'),id);assert.equal(url.searchParams.get('finish'),finish);
  assert.equal(c.guideLink({name:'No Editorial Guide',id}),'');
 }
});
test('copying a guide printing retains its finish while the permanent guide stays clean',()=>{
 const page=fs.readFileSync('assets/js/card-page.js','utf8'),id='11111111-1111-4111-8111-111111111111';
 for(const finish of ['foil','etched','nonfoil','invalid']){
  const c={presentation:{...require("../assets/js/printing-presentation.js"),enhance(){}},URL,guideUrl:()=> 'https://manascout.co.uk/card/sol-ring/',urlState:require('../assets/js/url-state.js'),window:{location:{search:new URLSearchParams({printing:id,finish}).toString()}}};vm.createContext(c);
  vm.runInContext(page.slice(page.indexOf('  function printingUrl('),page.indexOf('  function scrollToTarget(')),c);
  const url=new URL(c.printingUrl(id));assert.equal(url.searchParams.get('printing'),id);
  assert.equal(url.searchParams.get('finish'),finish==='invalid'?null:finish);
 }
});
for(const failure of ['request','identity','uuid','finish'])test(`exact-printing ${failure} failure cannot silently substitute another edition`,async()=>{
 let namedCalls=0,error='',kept='';
 const c={presentation:{...require("../assets/js/printing-presentation.js"),enhance(){}},AbortController,generation:0,controller:null,loadingCard:null,urlState:require('../assets/js/url-state.js'),validSearchCard:()=>true,ui:{},console:{error(){}},
  cancelActive(){},startUrl(name,id){kept=id;},clearSuggestions(){},announce(){},
  sameName:(a,b)=>a===b,norm:x=>x,cardId:async()=>{
   if(failure==='request')throw Error('Request failed');
   return {name:failure==='identity'?'Another card':'Sol Ring',id:failure==='uuid'?'another-id':'11111111-1111-4111-8111-111111111111'};
  },namedCard:async()=>{namedCalls++;return {name:'Sol Ring',id:'substituted'};},
  chooseFinish:()=>false,errorState:message=>{error=message;}};
 vm.createContext(c);vm.runInContext(app.slice(app.indexOf('  async function loadCard('),app.indexOf('  /* ========================================\n     AUTOCOMPLETE')),c);
 assert.equal(await c.loadCard('Sol Ring',{printingId:'11111111-1111-4111-8111-111111111111',finish:failure==='finish'?'etched':''}),null);
 assert.equal(namedCalls,0);assert.equal(kept,'11111111-1111-4111-8111-111111111111');assert.match(error,/exact link has been kept/);
});
test('guide overview follows the live selected identity, language and finish',()=>{
 const {dom}=require('./helpers/card-dom.cjs'),d=dom();
 d.document.querySelector=s=>d.document.body.querySelector(s);
 d.document.body.innerHTML='<figure data-guide-reference><a data-guide-reference-link href="https://scryfall.com/card/pcy/45"><img src="https://cards.scryfall.io/original.jpg"></a><figcaption data-guide-reference-label>Original reference</figcaption><p class="guide-image-error">Unavailable</p></figure>';
 const c={presentation:{...require("../assets/js/printing-presentation.js"),enhance(){}},document:d.document,urlState,guidePath,window:{location:new URL('https://manascout.co.uk/card/sol-ring/'),ManaScoutRetailers:retailers},guideName:'Sol Ring',sameName:(a,b)=>a===b,safe:s=>s||'',img:c=>c.image_uris.normal,selectedFinish:()=> 'foil',finishLabel:()=> 'Foil',LANGS:{de:'German'}};
 vm.createContext(c);vm.runInContext(app.slice(app.indexOf('  function scryfallSourceUrl('),app.indexOf('  function renderCard(')),c);
 c.updateGuideReference({id:'11111111-1111-4111-8111-111111111111',name:'Sol Ring',set:'cmd',collector_number:'269',artist:'Synthetic artist',lang:'de',image_uris:{normal:'https://cards.scryfall.io/selected.jpg'},scryfall_uri:'https://scryfall.com/card/cmd/269/de'});
 assert.match(d.document.body.textContent,/Selected printing · CMD #269 · Synthetic artist · German · Foil/);
 assert.equal(d.document.body.querySelector('img').src,'https://cards.scryfall.io/selected.jpg');
 assert.equal(d.document.body.querySelector('a').href,'/card/sol-ring/?printing=11111111-1111-4111-8111-111111111111&finish=foil#card-details');
 c.updateGuideReference({id:'11111111-1111-4111-8111-111111111111',name:'Sol Ring',set:'cmd',collector_number:'270',lang:'de',image_uris:{normal:''},scryfall_uri:'https://scryfall.com/card/cmd/270/de'});
 assert.equal(d.document.body.querySelector('img').hidden,true);
 assert.equal(d.document.body.querySelector('.guide-image-error').hidden,false);
 assert.match(d.document.body.textContent,/CMD #270/);
});
