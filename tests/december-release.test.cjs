const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const pricing = require("../assets/js/printing-presentation.js");
const { createClient } = require("../assets/js/scryfall-client.js");
const generator = require("../assets/js/deck-generator.js");
const cards = require("../docs/research/december-references.json");
const poster = cards.find(c => c.collector_number === "485");
const fx = {EUR:.83655, USD:.78195};

test("exact poster markets diverge without changing primary or mixing finishes", () => {
  assert.equal(pricing.priceText(poster,"foil",fx), "Est. £54.65 (EUR reference) · Markets differ. USD reference Est. £110.08");
  assert.match(pricing.priceText(poster,"nonfoil",fx), /^Est. £42.59 /);
  for (const card of cards.filter(c => ["Griselbrand","Sylvan Primordial"].includes(c.name))) {
    assert.equal(card.commander,"legal");
    assert.equal(card.game_changer,true);
  }
});

test("a saved deck and comparison use updated source prices, preserving quantities and language", () => {
  const card = {id:poster.id, language:"EN",availableFinishes:["foil"],pricesEUR:{foil:1}};
  const deck = {cards:{[card.id]:card},entries:[{printingId:card.id,quantity:3,finish:"foil"}]};
  const rates = {EUR:.8};
  assert.equal(generator.estimate(deck,rates).total,2.4);
  pricing.observePrices({...poster,prices:{eur_foil:"20.00"}});
  assert.equal(generator.estimate(deck,rates).total,48);
  assert.equal(pricing.priceSnapshot(poster).eur_foil,"20.00");
  assert.equal(pricing.priceValue({...card,language:"JA"},"foil",rates),.8);
  pricing.observePrices({...poster,prices:{eur:"99"}});
  assert.equal(generator.estimate(deck,rates).unknown,3);
});

test("collection bypasses cache and sends only bounded UUIDs", async () => {
  const calls=[];
  const client=createClient({interval:0,fetchImpl:async (url,options)=>{
    calls.push(options);
    return {ok:true,json:async()=>({data:[poster]})};
  }});
  assert.throws(()=>client.collection(Array(76).fill(poster.id)));
  await client.collection([poster.id]);
  await client.collection([poster.id]);
  assert.equal(calls.length,2);
  assert.equal(calls[1].cache,"no-store");
  assert.deepEqual(JSON.parse(calls[1].body),{identifiers:[{id:poster.id}]});
});

test("AdSense requires every gate, affirmative TCF state and responds to withdrawal",()=>{
  const scope={window:{}};
  vm.runInNewContext(fs.readFileSync("assets/js/ads-config.js","utf8"),scope);
  let listener, requests=0, reloads=0;
  const node=()=>({style:{},dataset:{},setAttribute(){},append(){},after(){},remove(){}});
  const site={...scope.window,location:{origin:"https://manascout.co.uk",pathname:"/card/griselbrand/",reload(){reloads++;}},
    document:{querySelector:node,getElementById:()=>null,createElement:node,head:{append(){requests++;}}},
    __tcfapi(a,b,cb){listener=cb;}};
  const cfg={...site.ManaScoutAdSense,enabled:true,approved:true,ownerAuthorised:true,googleCmpVerified:true,slot:"1234567890"};
  for(const key of ["enabled","approved","ownerAuthorised","googleCmpVerified"]) {
    scope.startEditorialUnit(site,{...cfg,[key]:false});
    assert.equal(listener,undefined);
  }
  scope.startEditorialUnit(site,cfg);
  const data={cmpStatus:"loaded",eventStatus:"tcloaded",gdprApplies:true,tcString:"fixture",
    vendor:{consents:{755:false}},purpose:{consents:Array(11).fill(true)}};
  listener(data,true);
  assert.equal(requests,0);
  data.vendor.consents[755]=true;
  listener(data,true);
  listener(data,true);
  assert.equal(requests,1);
  listener({...data,eventStatus:"useractioncomplete",tcString:""},true);
  assert.equal(reloads,1);
});
