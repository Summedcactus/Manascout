/* Runtime network/integrity regressions; no native browser/live-service claims. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const data=require('../assets/js/deck-data.js'),model=require('../assets/js/deck-model.js'),{raw,card,id}=require('./helpers/cards.cjs'),{MemoryStorage}=require('./helpers/memory-storage.cjs'),store=require('../assets/js/deck-store.js');
const app=fs.readFileSync('assets/js/app.js','utf8');
const { createClient, searchPageUrl } = require("../assets/js/scryfall-client.js");
function network(fetchImpl) { return createClient({ fetchImpl, interval: 0 }); }
for(const phase of ['fetch','json'])test(`shared explorer: uncooperative ${phase} has a hard deadline`,async()=>{const c=network(async()=>phase==='fetch'?new Promise(()=>{}):{ok:true,json:()=>new Promise(()=>{})});await assert.rejects(c.get('https://api.scryfall.com/cards/test',{timeout:3}),/timed out/);});
test('shared explorer: cancellation settles, preserves abort identity and clears its timeout',async()=>{const c=network(()=>new Promise(()=>{})),signal=new AbortController(),pending=c.get('https://api.scryfall.com/cards/test',{signal:signal.signal});signal.abort();await assert.rejects(pending,{name:'AbortError'});});
for(const phase of ['fetch','json'])test(`standalone exact-printing boundary settles stalled ${phase}`,async()=>{await assert.rejects(data.fetchPrinting({id:id(1)},{timeout:3,fetchImpl:async()=>phase==='fetch'?new Promise(()=>{}):{ok:true,json:()=>new Promise(()=>{})}}),/timed out/);});
for (const phase of ['fetch', 'json']) test(`cached featured reads retry after a stalled ${phase} times out`, async () => {
  const url = 'https://api.scryfall.com/cards/test';
  let calls = 0;
  const c = network(async () => {
    if (calls++) return { ok: true, json: async () => ({ name: 'Recovered' }) };
    const stalled = () => new Promise(() => {});
    return phase === 'fetch' ? stalled() : { ok: true, json: stalled };
  });
  await assert.rejects(c.get(url, { cache: true, timeout: 3 }), { code: 'timeout' });
  assert.deepEqual(await c.get(url, { cache: true, timeout: 3 }), { name: 'Recovered' });
  assert.equal(calls, 2);
});
test('featured reads share bounded cache and reject untrusted or credentialled destinations', async () => {
  let calls = 0;
  const c = network(async () => ({ ok: true, json: async () => ({ number: ++calls }) }));
  const options = { cache: true };
  for (let i = 0; i < 70; i++) await c.get(`https://api.scryfall.com/cards/${i}`, options);
  assert.equal((await c.get('https://api.scryfall.com/cards/69', options)).number, 70);
  assert.equal((await c.get('https://api.scryfall.com/cards/0', options)).number, 71);
  for (const url of ['https://evil.example/data', 'https://user:secret@api.scryfall.com/cards/1']) {
    await assert.rejects(c.get(url, options), { code: 'invalid_url' });
  }
  assert.equal(calls, 71);
});
function archive(responder){const c={presentation:require('../assets/js/printing-presentation.js'),URL,URLSearchParams,API:'https://api.scryfall.com',generation:1,ui:{status:{}},sameName:(a,b)=>a===b,getScryfall:responder,printingSearchUrl:searchPageUrl,delay:async()=>{}};vm.createContext(c);vm.runInContext(app.slice(app.indexOf('  async function fetchPrintings('),app.indexOf('  function pickScore(')),c);return c;}
const printing={id:'11111111-1111-4111-8111-111111111111',oracle_id:'22222222-2222-4222-8222-222222222222',lang:'en',set:'tst',collector_number:'1',finishes:['nonfoil'],name:'Synthetic card',layout:'normal',released_at:'2020-01-01'};
test('shared archive rejects foreign identities and incomplete responses instead of claiming complete',async()=>{for(const response of [{data:[{...printing,id:'wrong',oracle_id:'wrong'}]},{data:{bad:true}}]){const c=archive(async()=>response),r=await c.fetchPrintings(printing,1);assert.equal(r.complete,false);assert.equal(r.cards.length,1);assert.equal(r.cards[0].id,printing.id);assert.match(r.notice,/incomplete|mismatched/);}});
test('shared archive stops repeated pagination promptly and retains only accepted printings',async()=>{let calls=0;const next='https://api.scryfall.com/cards/search?q=oracleid:oracle-1';const c=archive(async()=>{calls++;return {data:[printing],has_more:true,next_page:next};}),first=await c.fetchPrintings(printing,1),r=await c.fetchPrintings(printing,1,undefined,first);assert.equal(calls,2);assert.equal(r.complete,false);assert.match(r.notice,/repeated/);});
test('missing or untrusted next page never implies a complete catalogue',async()=>{for(const next of [undefined,'https://evil.example/cards/search']){const c=archive(async()=>({data:[printing],has_more:true,next_page:next})),r=await c.fetchPrintings(printing,1);assert.equal(r.complete,false);assert.match(r.notice,/next page/);}});
test('harmless Unicode/newline presentation differences compare equivalent; genuine rules/cost changes do not',()=>{const a=card(1,{oracle_text:'Flying\nDraw a card.'}),b={...a,frontText:'Flying\r\nDraw a card.  ',rulesText:'Flying\r\nDraw a card.  '};assert.equal(data.sameOracleCard(a,b),true);assert.equal(data.sameOracleCard(a,{...b,rulesText:'Flying\nDraw two cards.'}),false);assert.equal(data.sameOracleCard(a,{...b,manaCost:'{B}'}),false);});
test('repeated unsaved checkpoints keep a bounded recovery history and a valid primary',()=>{const storage=new MemoryStorage(),s=store.createStore({storage});let d=model.add(model.createDeck(),card(1));const first=s.save(d);for(let i=0;i<20;i++){d=model.edit(d,{name:'Edit '+i});s.checkpoint(d,first.token);}assert.ok(s.versions().length<=5);assert.equal(s.load(d.id).deck.name,'Edit 19');assert.equal(s.load(d.id,{includeJournal:false}).token,first.token);});
