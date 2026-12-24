/* Exact-printing comparisons. No deck storage access; snapshots never confer trust. */
((root) => {
  'use strict';
  const KEY = 'manascout.comparisons.v1';
  const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
  const FINISHES = ['nonfoil', 'foil', 'etched'];
  const key = x => `${x.id}:${x.finish}`;
  const text = (x, max = 200) => typeof x === 'string' ? x.slice(0,max) : '';
  const fail = message => { throw new Error(message); };
  const node = typeof module === 'object' && module.exports;
  const presentation = node ? require('./printing-presentation.js') : root.ManaScoutPrinting;
  function snapshot(c) {
    const out = {};
    for (const k of ['id','oracle_id','name','set','set_name','collector_number','lang','artist','frame','released_at','illustration_id','scryfall_uri','border_color']) out[k] = text(c[k]);
    for (const k of ['finishes','frame_effects','promo_types']) out[k] = Array.isArray(c[k]) ? c[k].slice(0,30).map(x=>text(x)) : [];
    for (const k of ['full_art','textless','promo']) out[k] = c[k] === true;
    if (Array.isArray(c.card_faces)) out.card_faces = c.card_faces.slice(0, 4).map(face => ({ illustration_id: text(face.illustration_id), oracle_text: text(face.oracle_text, 3000) }));
    out.oracle_text = text(c.oracle_text, 6000);
    out.image_uris = {normal:text(c.image_uris?.normal || c.card_faces?.[0]?.image_uris?.normal,2000)};
    out.prices = presentation.priceSnapshot(c);
    return out;
  }
  function validate(source) {
    if (!source || source.format !== 'manascout-comparison' || source.version !== 1) fail('Unsupported comparison format or version.');
    if (typeof source.name !== 'string' || !source.name.trim() || source.name.length > 100) fail('A comparison needs a name of 1–100 characters.');
    if (!Array.isArray(source.items) || source.items.length < 1 || source.items.length > 4) fail('A comparison must contain 1–4 exact versions.');
    const seen = new Set(); let oracle;
    const items = source.items.map(x => {
      if (!x || !UUID.test(x.id) || !(UUID.test(x.oracleId) || x.oracleId === '' && x.unresolved === true) || !FINISHES.includes(x.finish)) fail('Invalid exact printing, gameplay identity or finish.');
      if (seen.has(key(x))) fail('Duplicate printing and finish.');
      seen.add(key(x));
      if (oracle && x.oracleId && oracle !== x.oracleId) fail('Compare versions of the same gameplay card.');
      oracle = x.oracleId || oracle;
      const card = snapshot(x.card || {});
      // Imported metadata is display-only. Exact records are independently checked on open.
      return {id:x.id, oracleId:x.oracleId, ...(x.oracleId?{}:{unresolved:true}), finish:x.finish, card, status:'Cached snapshot; exact record not checked', live:false};
    });
    return {format:source.format, version:1, name:source.name.trim(), items};
  }
  function add(items, card, finish) {
    card = presentation.canonicalCard(card);
    if (!UUID.test(card?.id) || !UUID.test(card?.oracle_id) || !FINISHES.includes(finish) || !card.finishes?.includes(finish) || !card.games?.includes('paper')) fail('A verified physical printing and available finish are required.');
    const x = {id:card.id,oracleId:card.oracle_id,finish,card:snapshot(card),live:true,status:'Catalogue loaded this session; source price timestamp unknown'};
    if(items.some(i=>key(i)===key(x))) fail('This exact printing and finish is already selected.');
    if(items.length && items[0].oracleId !== x.oracleId) fail('Choose versions of the same gameplay card, or clear this comparison first. Your selections are retained.');
    if(items.length >= 4) fail('Four versions are selected. Remove one before adding another.');
    return [...items,x];
  }
  function encode(name, items) { return JSON.stringify(validate({format:'manascout-comparison',version:1,name,items}),null,2); }
  function decode(raw) {
    if(typeof raw !== 'string' || raw.length > 150000) fail('Comparison file is too large.');
    try { return validate(JSON.parse(raw)); } catch(e) { if(e instanceof SyntaxError) fail('Malformed JSON comparison.'); throw e; }
  }
  function read(storage) {
    const raw = storage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if(parsed.version !== 1 || !Array.isArray(parsed.saved) || parsed.saved.length > 100) fail('Damaged saved comparison library. Export current work before repairing browser storage.');
    return parsed.saved.map(validate);
  }
  function write(storage, saved) {
    if(saved.length > 100) fail('The browser library limit is 100 comparisons. Export or delete an old comparison first.');
    storage.setItem(KEY,JSON.stringify({version:1,saved:saved.map(validate)}));
  }
  async function refresh(item, exact) {
    try {
      const card = presentation.canonicalCard(await exact(item.id));
      if(card.id !== item.id || !UUID.test(card.oracle_id) || (item.oracleId && card.oracle_id !== item.oracleId) || !card.finishes?.includes(item.finish) || !card.games?.includes('paper')) fail('Exact identity or finish could not be confirmed');
      return {...item,oracleId:card.oracle_id,unresolved:false,card:snapshot(card),live:true,status:'Exact record refreshed this session; source price timestamp unknown'};
    } catch { return {...item,live:false,status:'Exact record unavailable or incompatible; cached snapshot only. No substitute selected.'}; }
  }
  const SHARE_MAX = 240;
  function parseShared(raw) {
    if(typeof raw !== 'string' || raw.length>SHARE_MAX || !raw.startsWith('v1:'))fail('Invalid or unsupported shared comparison. Use a link with 1–4 exact versions.');
    const entries=raw.slice(3).split(',');if(entries.length<1||entries.length>4)fail('Shared comparisons support 1–4 versions.');
    const seen=new Set();
    return entries.map(value=>{const parts=value.split('~');const [id,finish]=parts;if(parts.length!==2||!UUID.test(id)||!FINISHES.includes(finish))fail('Invalid shared printing UUID or finish.');const item={id,finish};if(seen.has(key(item)))fail('Duplicate shared printing and finish.');seen.add(key(item));return item;});
  }
  function shareState(items) {const raw='v1:'+items.map(x=>`${x.id}~${x.finish}`).join(',');parseShared(raw);return raw;}
  async function reconstructShared(raw,exact) {
    const requested=parseShared(raw),items=[];let oracle='';
    for(const x of requested){
      let item={...x,oracleId:'',unresolved:true,card:snapshot({}),live:false,status:'Exact record unavailable. Requested UUID and finish retained; no substitute selected.'};
      try {
        const card=presentation.canonicalCard(await exact(x.id));
        if(card.id!==x.id||!UUID.test(card.oracle_id))throw Error('Invalid exact identity');
        if(oracle && oracle!==card.oracle_id)fail('mixed-gameplay-identities');
        oracle=card.oracle_id;
        item={...item,oracleId:card.oracle_id,unresolved:false,card:snapshot(card)};
        if(!card.games?.includes('paper')||!card.finishes?.includes(x.finish))item.status='Requested physical finish unavailable; no substitute selected.';
        else item={...item,live:true,status:'Exact shared record loaded this session; source price timestamp unknown'};
      } catch(err) {if(err.message==='mixed-gameplay-identities')fail('Shared versions refer to different gameplay cards. Comparison rejected; existing choices retained.');}
      items.push(item);
    }
    return items;
  }
  const urlState = node ? require('./url-state.js') : root.ManaScoutURLState;
  const guideSlugs = node ? require('./guide-catalogue.js').slugs : root.ManaScoutGuideCatalogue?.slugs;
  function link(x, base = 'https://manascout.co.uk/') {
    const name = x.card.name?.replace(/\s+/g, ' ').trim();
    return urlState.inspectionUrl(base, {name, id: x.id}, x.finish, urlState.guidePath(name, guideSlugs))?.href || '';
  }
  const cell = value => '"' + (/^[\s]*[=+\-@\t\r\n]/.test(String(value)) ? "'" : '') + String(value ?? '').replaceAll('"','""') + '"';
  function csv(items, rates = presentation.exchange.current()) {
    const rows = [['Name','Printing UUID','Gameplay UUID','Finish','Set','Collector number','Language','Artist','Frame','Released','GBP estimate','Status','Source','Exact inspect link','Qualification']];
    for(const x of items) {
      const c = x.card;
      const price = presentation.priceText(c, x.finish, rates);
      const qualification = `${x.live ? 'Scryfall reference' : 'Cached Scryfall snapshot'}; not a delivered shop quote; source price timestamp unknown`;
      rows.push([c.name,x.id,x.oracleId,x.finish,c.set,c.collector_number,c.lang,c.artist,c.frame,c.released_at,price,x.status,source(c.scryfall_uri),link(x),qualification]);
    }
    return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
  }
  function source(raw) { try {const u=new URL(raw);return u.protocol==='https:' && u.hostname==='scryfall.com'?u.href:'';}catch{return '';} }
  const api={KEY,key,snapshot,validate,add,encode,decode,read,write,refresh,csv,link,source,SHARE_MAX,parseShared,shareState,reconstructShared};
  if(typeof module==='object' && module.exports) {module.exports=api;return;}
  root.ManaScoutComparisons=Object.freeze(api);
  document.addEventListener('DOMContentLoaded',mount);
  function mount() {
    const anchor=document.getElementById('card-details'), bridge=root.ManaScout?.comparison;
    if(!anchor || !bridge) return;
    let items=[],saved=[],preview=null,busy=false,storageOkay=true,storedRevision=null;
    const host=document.createElement('section');host.className='ms-comparisons';host.setAttribute('aria-label','Exact printing comparisons');
    const homeResults=document.getElementById('card-details-section');
    if(homeResults)homeResults.after(host);else anchor.after(host);
    host.innerHTML=`<p role="status" aria-live="polite" class="cmp-status"></p><section class="cmp-current" id="ms-comparison-current" hidden><h2 tabindex="-1">Compare exact versions</h2><p class="cmp-summary"></p><div class="cmp-grid"></div><div class="cmp-differences"></div><button type="button" data-cmp="clear">Clear comparison</button><details><summary>Save and export</summary><label>Comparison name <input class="cmp-name" maxlength="100" value="My comparison"></label><button type="button" data-cmp="save">Save in this browser</button><button type="button" data-cmp="json">Export JSON</button><button type="button" data-cmp="csv">Export CSV</button><button type="button" data-cmp="links">Copy exact links</button><button type="button" data-cmp="share">Copy comparison link</button><textarea class="cmp-links" aria-label="Exact links to copy" hidden readonly></textarea></details></section><details class="cmp-library"><summary>Saved comparisons and import</summary><p>Saved in this browser only. Export a backup to keep or move your work. Decks are separate.</p><div class="cmp-saved"></div><label>Import comparison JSON <input type="file" accept=".json,application/json" class="cmp-file"></label><div class="cmp-preview" hidden></div></details>`;
    const $=s=>host.querySelector(s), say=m=>{$('.cmp-status').textContent=m;};
    try{saved=read(root.localStorage);storedRevision=root.localStorage.getItem(KEY);}catch{storageOkay=false;say('Saved library unavailable or damaged. Current comparisons and exports still work; existing storage is left untouched.');}
    const esc=s=>String(s??'Unknown').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    function persist(next) {
      if(!storageOkay) {saved=next;say('Library kept in memory only. Export JSON: browser storage is unavailable or damaged.');return 'memory';}
      try{if(root.localStorage.getItem(KEY)!==storedRevision)fail('Library changed in another tab.');write(root.localStorage,next);storedRevision=root.localStorage.getItem(KEY);saved=next;say('Saved in this browser. Export a backup for portability.');return 'browser';}catch{saved=next;say('Storage write failed or library changed in another tab. Existing disk data is retained. Work remains in memory; export JSON before reloading.');return 'memory';}
    }
    function renderLibrary() {
      $('.cmp-saved').innerHTML=saved.map((s,i)=>`<div><label>Saved comparison name <input data-saved-name="${i}" maxlength="100" value="${esc(s.name)}"></label><button data-open="${i}">Open</button><button data-rename="${i}">Rename</button><button data-delete="${i}">Delete</button></div>`).join('') || '<p>No saved comparisons.</p>';
    }
    function identity(card, finish) {
      return `${presentation.printing(card)}, ${presentation.language(card.lang)}, ${presentation.finishLabel(finish, card)}`;
    }

    function draw() {
      $('.cmp-current').hidden = !items.length;
      const grid = $('.cmp-grid');
      grid.dataset.count = items.length;
      $('.cmp-summary').textContent = items.length === 1
        ? 'Add another printing or finish to see what differs.' : items[0]?.card.name || '';
      grid.innerHTML = items.map(({card, id, finish, live, status, ...record}) => {
        const src = source(card.scryfall_uri);
        const exact = link({card, id, finish}, location.origin);
        const inspect = exact ? new URL(exact) : null;
        if (inspect && inspect.pathname !== location.pathname) inspect.hash = 'compare=' + shareState(items);
        const title = card.collector_number ? presentation.printing(card) : 'Printing unavailable';
        const treatment = presentation.treatments(card);
        const selected = presentation.finishLabel(finish, live ? card : undefined);
        return `<article>
          <div class="cmp-art">${presentation.markup({card, finish: live ? finish : "", src: bridge.image(card), alt: `${card.name || "Card"} — ${title}`, lazy: true})}</div>
          <div class="cmp-card-copy">
            <h3>${esc(title)}</h3>
            ${treatment.length ? `<p class="cmp-treatment">${esc(treatment.join(" · "))}</p>` : ""}
            <p class="cmp-finish">${esc(selected)}</p>
            <p class="cmp-price"><span data-cmp-price></span><small>${live ? "Scryfall reference" : "Cached reference"}</small></p>
            ${!live ? '<p class="cmp-treatment">Exact finish could not be verified this session.</p>' : ""}
            <div class="cmp-actions">
              ${inspect ? `<a href="${esc(inspect.href)}" aria-label="${esc(`Inspect ${identity(card, finish)}`)}">Inspect</a>` : ""}
              <button type="button" data-remove="${esc(key({id, finish}))}" aria-label="${esc(`Remove ${identity(card, finish)} from comparison`)}">Remove</button>
            </div>
            <details class="cmp-technical">
              <summary>Technical details</summary>
              <dl>
                <dt>Catalogue UUID</dt><dd>${esc(id)}</dd>
                <dt>Illustration UUID</dt><dd>${esc(presentation.artwork(card) || "Not supplied")}</dd>
                <dt>Gameplay UUID</dt><dd>${esc(record.oracleId || "Not supplied")}</dd>
              </dl>
              <p>${esc(status)}</p>
              ${src ? `<a href="${esc(src)}" target="_blank" rel="noopener noreferrer">Scryfall catalogue record</a>` : ""}
            </details>
          </div>
        </article>`;
      }).join('');
      grid.querySelectorAll("[data-cmp-price]").forEach((node, index) => {
        const {card, finish} = items[index];
        presentation.bindPrice(node, card, finish);
      });
      presentation.watchPrices?.(grid, items.map(item => item.card), draw, () => busy);
      const rows = presentation.differences(items.every(item => item.live) ? items : []);
      $('.cmp-differences').innerHTML = items.length < 2 ? '' : `<section aria-label="Differences">
        <h3>Differences</h3>
        ${rows.length ? `<dl>${rows.map(({label, values}) => `<div><dt>${esc(label)}</dt><dd><ul>${values.map((value, index) =>
          `<li><span>${esc(presentation.setCode(items[index].card.set))} #${esc(items[index].card.collector_number)} · ${esc(presentation.finishLabel(items[index].finish, items[index].card))}</span><strong>${esc(value || "Not supplied")}</strong></li>`
        ).join("")}</ul></dd></div>`).join("")}</dl>` : `<p>${items.every(item => item.live) ? "No differences in the catalogue attributes available for these selections." : "Differences appear once the exact records are verified."}</p>`}
      </section>`;
      sync();
    }
    function sync() {
      for (const button of document.querySelectorAll('[data-compare-id]')) {
        const card = bridge.card(button.dataset.compareId);
        if (!card) continue;
        const finish = bridge.finish(card);
        const selected = items.some(item => key(item) === `${card.id}:${finish}`);
        const label = selected ? 'Comparing' : 'Compare';
        if (button.textContent !== label) button.textContent = label;
        if (button.nextElementSibling?.hasAttribute('data-compare-jump')) button.nextElementSibling.hidden = !selected;
        button.setAttribute('aria-pressed', String(selected));
        button.setAttribute('aria-label', `${label} ${card.name}, ${identity(card, finish)}`);
      }
    }
    new MutationObserver(sync).observe(anchor.parentElement,{childList:true,subtree:true});
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-compare-id]');if(!b)return;
      if(busy){say('Please wait for exact record checks to finish.');return;}
      try {
        const card = bridge.card(b.dataset.compareId), finish = bridge.finish(card);
        items = add(items, card, finish);
        draw();
        if (items.length === 1) root.ManaScoutAnalytics?.track('guide_compare_start', {
          guide: root.ManaScoutAnalytics.guide(), selection_count: items.length
        });
        say(`Added ${card.name}, ${identity(card, finish)}. ${items.length} selected.`);
      } catch (err) { say(err.message); }
    });
    function download(raw,ext,type) {const u=URL.createObjectURL(new Blob([raw],{type}));const a=document.createElement('a');a.href=u;a.download='manascout-comparison.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
    async function open(s) {
      busy=true;say('Checking exact records…');items=validate(s).items;$('.cmp-name').value=s.name;draw();
      // At most four requests, sequentially using the shared exact-record client.
      for(let i=0;i<items.length;i++){items[i]=await refresh(items[i],bridge.exact);draw();}
      if(new Set(items.filter(x=>x.oracleId).map(x=>x.oracleId)).size>1){items=[];draw();say('Saved comparison has mixed gameplay identities after refresh. Rejected without edition substitution.');busy=false;return;}
      busy=false;say('Comparison opened. Unavailable records are retained as cached snapshots.');$('.cmp-current h2').focus();
    }
    host.addEventListener('click',async e=>{
      const b=e.target.closest('button');if(!b)return;
      if(busy){say('Please wait for exact record checks to finish.');return;}
      try {
        if(b.dataset.remove){const buttons=[...host.querySelectorAll('[data-remove]')],i=buttons.indexOf(b);items=items.filter(x=>key(x)!==b.dataset.remove);draw();(host.querySelectorAll('[data-remove]')[Math.min(i,items.length-1)]||$('.cmp-library summary')).focus();say('Version removed.');}
        if(b.dataset.cmp==='clear'){items=[];draw();$('.cmp-library summary').focus();say('Comparison cleared. Decks are unchanged.');}
        if(b.dataset.cmp==='save'){const s=decode(encode($('.cmp-name').value,items));const storage=persist([...saved,s]);renderLibrary();root.ManaScoutAnalytics?.track('comparison_save',{selection_count:items.length,storage});}
        if(b.dataset.cmp==='json')download(encode($('.cmp-name').value,items),'json','application/json');
        if (b.dataset.cmp === 'csv') {
          const selected = items.slice();
          download(csv(selected, await presentation.exchange.load()), 'csv', 'text/csv;charset=utf-8');
        }
        if(b.dataset.cmp==='links'||b.dataset.cmp==='share'){const t=$('.cmp-links');t.hidden=false;const shared=new URL('/',location.origin);shared.hash='compare='+shareState(items);t.value=b.dataset.cmp==='share'?shared.href:items.map(item=>link(item)).filter(Boolean).join('\n');t.focus();t.select();let method='manual';try{await navigator.clipboard.writeText(t.value);method='clipboard';say(b.dataset.cmp==='share'?'Whole comparison link copied. Opening it does not save it automatically.':'Exact links copied.');}catch{say('Select and copy the exact links below.');}if(b.dataset.cmp==='share')root.ManaScoutAnalytics?.track('comparison_share',{selection_count:items.length,method});}
        if(b.dataset.open!==undefined)await open(saved[Number(b.dataset.open)]);
        if(b.dataset.rename!==undefined){const i=Number(b.dataset.rename),next=[...saved];next[i]=validate({...next[i],name:host.querySelector(`[data-saved-name="${i}"]`).value});persist(next);renderLibrary();}
        if(b.dataset.delete!==undefined){const next=saved.filter((_,i)=>i!==Number(b.dataset.delete));persist(next);renderLibrary();$('.cmp-library summary').focus();}
        if(b.dataset.cmp==='cancel'){preview=null;$('.cmp-preview').hidden=true;$('.cmp-file').value='';$('.cmp-file').focus();say('Import cancelled. Existing work retained.');}
        if(b.dataset.cmp==='import' && preview){persist([...saved,preview]);renderLibrary();const s=preview;preview=null;$('.cmp-preview').hidden=true;$('.cmp-file').value='';await open(s);}
      } catch(err){say(err.message);}
    });
    $('.cmp-file').addEventListener('change',async e=>{
      preview=null;$('.cmp-preview').hidden=true;
      try{const file=e.target.files[0];if(!file)return;if(file.size>150000)fail('Comparison file is too large.');preview=decode(await file.text());const box=$('.cmp-preview');box.hidden=false;box.innerHTML=`<h3>Import preview: ${esc(preview.name)}</h3><p>${preview.items.map(x=>`${esc(x.card.name || "Unavailable card")} · ${esc(identity(x.card, x.finish))}`).join('<br>')}</p><p>${preview.items.length} exact versions. Imported snapshots are unverified until checked. Import adds a new saved entry; existing saved work is retained. The current working comparison will be replaced.</p><button data-cmp="import">Import and open</button><button data-cmp="cancel">Cancel</button>`;box.querySelector('button').focus();}catch(err){say(err.message);}
    });
    renderLibrary();
    document.addEventListener('click', event => {
      if (busy || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target.closest('a[data-build-deck]');
      if (!link || (link.target && link.target !== '_self') || (!items.length && !location.hash.startsWith('#compare='))) return;
      history.replaceState({...history.state, msComparisonReturn: items.length ? shareState(items) : ''}, '');
    });
    async function restoreExact(raw, returning = false){
      if(busy){say('Wait for the current exact lookup before opening another comparison link.');return;}
      busy=true;
      try{
        say(returning ? 'Restoring the comparison…' : 'Loading shared exact versions…');
        const result=await reconstructShared(raw,bridge.exact);
        items=result;
        if (!returning) $('.cmp-name').value='Shared comparison';
        draw();
        say(returning ? 'Comparison restored after Deck Studio.' : 'Shared comparison opened in memory only. Choose Save to keep it in this browser.');
        if (!returning) $('.cmp-current h2').focus();
      }catch(err){say(err.message);}
      finally{busy=false;}
    }
    function fromSharedLink(){
      if (!location.hash.startsWith('#compare=')) return;
      try {
        if(location.hash.length>SHARE_MAX+20)fail('Shared comparison URL state is too long.');
        void restoreExact(decodeURIComponent(location.hash.slice('#compare='.length)));
      } catch (error) { say(error.message); }
    }
    window.addEventListener('hashchange',fromSharedLink);
    const {msComparisonReturn, ...previousState} = history.state || {};
    if (typeof msComparisonReturn === 'string') {
      history.replaceState(previousState, '');
      if (msComparisonReturn) void restoreExact(msComparisonReturn, true);
    } else fromSharedLink();
  }
})(typeof window==='undefined'?globalThis:window);
