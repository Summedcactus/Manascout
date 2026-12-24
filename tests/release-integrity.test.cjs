const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const presentation = require('../assets/js/printing-presentation.js');
const transport = require('../assets/js/scryfall-client.js');
const client = require('../assets/js/deck-client.js');
const quality = require('../assets/js/deck-quality.js');
const identity = require('../assets/js/deck-identity.js');
const model = require('../assets/js/deck-model.js');
const generator = require('../assets/js/deck-generator.js');
const {cards,pages,responses,weekly} = JSON.parse(gunzipSync(fs.readFileSync('tests/fixtures/release-2026.json.gz')));
const sol = cards['8ee443cc-e17a-493b-9c93-1f9e141a30e4'];
const front = cards['d74a72a2-d46a-41c2-a400-70571197b020'];
const leader = cards[weekly.at(-1)];
const project = record => record.ids ? {...record,data:record.ids.map(id=>cards[id])} : record;
const source = fs.readFileSync('assets/js/app.js','utf8');
function archive(getScryfall) {
  const c={presentation,URL,URLSearchParams,generation:1,API:transport.origin,printingSearchUrl:transport.searchPageUrl,getScryfall};
  vm.runInNewContext(source.slice(source.indexOf('  async function fetchPrintings('),source.indexOf('  function pickScore(')),c);
  return c.fetchPrintings;
}
test('reversible identity requires both agreeing faces, never a queried name alone',()=>{
  assert.equal(front.oracle_id,undefined);
  assert.equal(presentation.archiveRecord(front,sol.oracle_id).name,'Sol Ring');
  const face = front.card_faces[0];
  for(const bad of [{...face,name:'Something else'},{...face,oracle_id:leader.oracle_id},{...face,oracle_id:null},null])
    assert.equal(presentation.archiveRecord({...front,card_faces:[face,bad]},sol.oracle_id),null);
  for(const bad of [{...sol,id:'missing'},{...sol,collector_number:''},{...sol,finishes:[]},{...leader,name:'Sol Ring'}])
    assert.equal(presentation.archiveRecord(bad,sol.oracle_id),null);
});
for(const [oracle,records] of Object.entries(pages)) {
  const card=cards[records[0].ids[0]];
  test('archive replay for '+card.name+' preserves each returned UUID across pages',async()=>{
    let calls=0,result;
    const fetch=archive(async url=>{
      const params=new URL(url).searchParams;
      assert.ok(params.get('q').includes(oracle));
      assert.equal(params.get('unique'),'prints');
      assert.equal(+(params.get('page')||1),++calls);
      return project(records[calls-1]);
    });
    for(const record of records){
      result=await fetch(card,1,null,result);
      assert.equal(result.complete,!record.has_more);
      assert.equal(result.rejected,0);
    }
    const expected=new Set(records.flatMap(x=>x.ids));
    assert.deepEqual(new Set(result.cards.map(x=>x.id)),expected);
    if(oracle===sol.oracle_id){
      assert.equal(expected.size,441);
      assert.equal(result.cards.filter(x=>x.games.includes('paper')).length,436);
      assert.ok(result.cards.some(x=>x.set==='who'&&x.collector_number==='836'&&presentation.matchesMaterial(x,'surgefoil')));
    }
  });
}
test('contaminated first page and failed continuation keep verified records, with sticky partial state',async()=>{
  const rows=pages[sol.oracle_id];
  let fail=true;
  const fetch=archive(async url=>{
    const page=Number(new URL(url).searchParams.get('page')||1);
    if(page===2&&fail)throw Error('network');
    const record=project(rows[page-1]);
    if(page===1)record.data.push(leader,{...sol,id:null});
    return record;
  });
  let result=await fetch(sol,1);
  assert.equal(result.rejected,2);
  assert.equal(result.accepted.size,175);
  await assert.rejects(fetch(sol,1,null,result),/network/);
  fail=false;
  result=await fetch(sol,1,null,result);
  result=await fetch(sol,1,null,result);
  assert.equal(result.cards.length,441);
  assert.equal(result.complete,false);
  assert.ok(result.retry && !result.cards.some(x=>x.id===leader.id));
});
test('all exact treatment fixtures honour the selected finish and have a Lab destination',()=>{
  for(const x of require('../docs/research/materials-2026.json').examples){
    const p=x.printing;
    const card={id:p.id,finishes:p.finishes,promo_types:p.promo.types,frame_effects:p.frame.effects};
    const m=presentation.material(card,'foil');
    assert.equal(m.profile,x.catalogueTreatment||'foil',x.key);
    assert.ok(presentation.labDestination(m).comparison,x.key);
    if(p.finishes.includes('nonfoil'))assert.equal(presentation.surface(card,'nonfoil'),'nonfoil');
  }
  for(const token of ['texturedfoil','textured','Textured Foil']){
    assert.ok(presentation.matchesMaterial({promo_types:[token],finishes:['foil']},'textured'));
  }
  assert.equal(presentation.material({finishes:['foil'],promo_types:['cosmicfoil']},'foil').optics,'control');
});
const cases=[
  ['Not of This World','Tribal Instant', 'This spell costs {7} less to cast if it targets a spell or ability that targets a creature you control with power 7 or greater.',[]],
  ['Scion of Draco','Artifact Creature','Domain — This spell costs {2} less to cast for each basic land type among lands you control.',[]],
  ['Monument to Endurance','Artifact','Whenever you discard a card, choose one that hasn’t been chosen this turn —\n• Draw a card.\n• Create a Treasure token.',[]],
  ['Sign in Blood','Sorcery','Target player draws two cards and loses 2 life.',['draw']],
  ['Opponent','Creature','Target opponent draws two cards and creates a Treasure token.',[]],
  ['Conditional','Artifact','{T}, Sacrifice a land: Create a Treasure token.',[]],
  ['Psychosis Crawler','Artifact Creature','Whenever you draw a card, each opponent loses 1 life.',[]],
  ['Looting','Artifact','{T}: Draw a card, then discard a card.',[]],
  ['Transformation','Enchantment','Whenever you discard a card, draw a card.',[]],
  ['Mind Stone','Artifact','{T}: Add {C}.\n{1}, {T}, Sacrifice this artifact: Draw a card.',['ramp','draw']]
];
for(const [name,frontType,rulesText,expected] of cases)test('independent role expectation for '+name,()=>{
  const card={name,frontType,rulesText,manaValue:2};
  for(const role of ['ramp','draw']){
    assert.equal(quality.infrastructure(card).has(role),expected.includes(role));
    assert.equal(identity.classify(card).has(role),expected.includes(role));
  }
});
test('Griselbrand uses the higher conflicting market in totals and preserves missing data',()=>{
  const rates={EUR:.83643,USD:.78223};
  const value=presentation.marketReferences(leader,'foil',rates);
  assert.equal(value.low.toFixed(2),'54.64');
  assert.equal(value.value.toFixed(2),'110.12');
  assert.equal(presentation.priceValue(leader,'foil',{}),null);
  assert.equal(presentation.priceValue({...leader,prices:{}},'nonfoil',rates),null);
});
for (const [budget,description] of [[100,'£100 tight budget'],[250,'£250 Heavy Ramp / Heavy Draw / Value'],[null,'Unlimited with priced basic recovery']]) {
test(description+' checks prices against the actual queries',async()=>{
  const requests=[];
  const fetchImpl=async(url,options={})=>{
    requests.push(url);
    let data;
    if(options.body){
      assert.equal(url,'https://api.scryfall.com/cards/collection');
      data={object:'list',data:JSON.parse(options.body).identifiers.map(x=>cards[x.id]),not_found:[]};
    }else{
      const row=responses[url]||cards[url.split('/').at(-1)];
      assert.ok(row,'unrecorded request '+url);
      data=project(row);
    }
    return {ok:true,status:200,json:async()=>data};
  };
  const api=client.createClient({fetchImpl,interval:0,now:()=>Date.parse('2026-12-23T16:00:00Z')});
  const commander=await api.printing({id:leader.id});
  const draft=model.select(model.add(model.createDeck(),commander,{zone:'commander'}),commander);
  const before=JSON.stringify(draft);
  let seed=412;
  const {deck,estimate}=await generator.generate(draft,{budget,bracket:4,...(budget===250?{priorities:{ramp:'heavy',draw:'heavy'},secondaryStyle:'value'}:{})},
    {client:api,random:()=>((seed=seed*16807%2147483647)/2147483647)});
  assert.equal(JSON.stringify(draft),before);
  assert.ok(requests.some(url=>url.includes('Swamp')&&url.includes('unique=prints')));
  assert.equal(deck.entries.reduce((n,e)=>n+e.quantity,0),100);
  const ids=new Set();
  let total=0,rocks=0;
  for(const entry of deck.entries){
    const raw=cards[entry.printingId];
    assert.ok(raw.finishes.includes(entry.finish));
    assert.equal(raw.legalities.commander,'legal');
    assert.ok(raw.color_identity.every(color=>color==='B'));
    if(entry.zone==='commander')assert.equal(raw.id,leader.id);
    if(!raw.type_line.includes('Basic Land')){
      assert.equal(entry.quantity,1);
      assert.ok(!ids.has(raw.oracle_id));
      ids.add(raw.oracle_id);
    }
    if(!raw.type_line.includes('Land') && raw.cmc<=3 && /(?:^|\n)\{T\}: Add /.test(raw.oracle_text))rocks++;
    const suffix=entry.finish==='nonfoil'?'':'_'+entry.finish;
    const euro=Number(raw.prices['eur'+suffix])*.83643,dollar=Number(raw.prices['usd'+suffix])*.78223;
    const high=Math.max(euro,dollar),low=Math.min(euro,dollar);
    const price=low && high-low>=5 && high>=low*1.3?high:euro||dollar;
    if (budget!==null || raw.name==='Swamp') assert.ok(price>0,raw.name);
    total+=price*entry.quantity;
  }
  assert.ok(rocks>=(budget===250?9:5),'not enough early mana sources');
  if (budget===null) {
    assert.ok(deck.entries.some(e=>cards[e.printingId].name==='Swamp' && e.quantity>20));
    assert.equal(estimate,null);
  } else assert.ok(total<=budget && Math.abs(total-estimate.gbp)<.001);
  if (budget===250 && process.env.MANASCOUT_REPORT) {
    const list=deck.entries.map(entry=>{
      const raw=cards[entry.printingId];
      return {name:raw.name,set:raw.set.toUpperCase(),no:raw.collector_number,id:raw.id,
        quantity:entry.quantity,finish:entry.finish,zone:entry.zone,text:raw.oracle_text || raw.card_faces?.[0]?.oracle_text,
        mana:raw.mana_cost,mv:raw.cmc,type:raw.type_line,ci:raw.color_identity,oracle:raw.oracle_id,
        gameChanger:raw.game_changer,legal:raw.legalities.commander,prices:raw.prices};
    });
    fs.writeFileSync(process.env.MANASCOUT_REPORT,JSON.stringify({list,roles:deck.generation.counts,targets:deck.generation.targets,
      total,earlyManaSources:rocks,requests},null,2));
  }
});
}
