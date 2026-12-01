/* Bounded aggregate product events. Disabled unless explicit public configuration
 * enables a provider on the canonical production host. No queues, storage or IDs. */
((root)=>{
  'use strict';
  const catalogue=typeof module==='object'&&module.exports ? require('./guide-catalogue.js') : root.ManaScoutGuideCatalogue;
  const retailers=typeof module==='object'&&module.exports ? require('./retailers.js') : root.ManaScoutRetailers;
  const GUIDES=catalogue?.slugs || Object.freeze([]);
  const MERCHANTS=retailers?.merchantIds || Object.freeze([]);
  const FORMATS=Object.freeze(["commander", "standard", "pioneer", "modern", "legacy", "vintage", "pauper", "oathbreaker", "standard_arena", "pioneer_arena", "alchemy", "historic", "timeless", "standardbrawl", "brawl", "gladiator"]);
  const STYLES=Object.freeze(["auto", "tribal", "other", "artifacts", "tokens", "aristocrats", "sacrifice", "spellslinger", "graveyard", "lands", "landfall", "voltron", "counters", "lifegain", "blink", "enchantments", "vehicles", "treasure", "clues", "food", "poison", "discard", "aggro", "control", "ramp", "combo", "value"]);
  const SOURCES=Object.freeze(['nav','guide','cotw','home','direct','import','unknown']);
  const FINISHES=['nonfoil','foil','etched','unknown'];
  const oneOf=values=>v=>typeof v==='string'&&values.includes(v);
  const bool=v=>typeof v==='boolean';
  const integer=(min,max)=>v=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const guide=oneOf(['none',...GUIDES]),count=integer(1,4),week=integer(1,5200);
  const schemas=Object.freeze({
    search_success:{surface:oneOf(['home','guide']),exact_printing:bool,
      search_type:oneOf(['name','exact_printing','set','collector_number','rarity','artist','type','colour','combined']),
      result_band:oneOf(['one','few','many'])},
    exact_printing_select:{source:oneOf(['search','guide','comparison','cotw','unknown']),
      language_group:oneOf(['english','other']),finish:oneOf(FINISHES)},
    guide_compare_start:{guide,selection_count:count},
    printing_table_select:{table:oneOf(['search','archive']),surface:oneOf(['home','guide'])},
    finish_switch:{surface:oneOf(['home','guide','deck'])},
    printing_difference_expand:{surface:oneOf(['guide'])},
    comparison_save:{selection_count:count,storage:oneOf(['browser','memory'])},
    comparison_share:{selection_count:count,method:oneOf(['clipboard','manual'])},
    deck_import_complete:{import_format:oneOf(['text','csv','json']),deck_format:oneOf(FORMATS)},
    deck_export:{export_format:oneOf(['txt','csv','json']),deck_format:oneOf(FORMATS),method:oneOf(['download','clipboard','manual'])},
    cotw_inspect:{week,guide_available:bool,exact_printing:bool},
    cotw_deck_start:{week,exact_printing:bool,commander_seeded:bool},
    deck_studio_open:{source:oneOf(SOURCES)},
    guide_deck_start:{guide:oneOf(GUIDES),commander_seeded:bool},
    deck_generation_start:{deck_format:oneOf(FORMATS),primary_style:oneOf(STYLES),commander_seeded:bool,bracket_selected:integer(1,5)},
    deck_generation_complete:{deck_format:oneOf(FORMATS),primary_style:oneOf(STYLES),commander_seeded:bool,result:oneOf(['success','failure','cancelled'])},
    merchant_exit:{merchant:oneOf(MERCHANTS),guide,exact_printing:bool,finish:oneOf(FINISHES)},
    support_exit:{surface:oneOf(['support']),provider:oneOf(['kofi'])}
  });
  for(const schema of Object.values(schemas))Object.freeze(schema);
  const MAPPING=Object.freeze({search_success:'Search Success',exact_printing_select:'Exact Printing Select',guide_compare_start:'Compare Started',printing_table_select:'Printing Table Select',finish_switch:'Finish Switch',printing_difference_expand:'Printing Difference Expand',comparison_save:'Comparison Save',comparison_share:'Comparison Share',deck_import_complete:'Deck Import Complete',deck_export:'Deck Export',cotw_inspect:'COTW Inspect',cotw_deck_start:'COTW Deck Start',deck_studio_open:'Deck Studio Open',guide_deck_start:'Guide Deck Start',deck_generation_start:'Deck Generation Start',deck_generation_complete:'Deck Generation Complete',merchant_exit:'Merchant Exit',support_exit:'Support Exit'});
  function validate(event,properties){
    try{
      if(typeof event!=='string'||!Object.hasOwn(schemas,event)||!properties||typeof properties!=='object'||Array.isArray(properties))return null;
      const proto=Object.getPrototypeOf(properties);if(proto!==null&&proto!==Object.prototype)return null;
      const schema=schemas[event],keys=Reflect.ownKeys(properties);
      const legacySearch=event==='search_success'&&!keys.includes('search_type')&&!keys.includes('result_band');
      const required=legacySearch?['surface','exact_printing']:Object.keys(schema);
      if(keys.length!==required.length||keys.some(k=>!required.includes(k)))return null;
      const safe={};for(const k of required){
        const desc=Object.getOwnPropertyDescriptor(properties,k);if(!desc||!Object.hasOwn(desc,'value'))return null;
        const value=desc.value;if(!schema[k](value))return null;
        safe[k]=value;
      }
      return Object.freeze({version:1,event,properties:Object.freeze(safe)});
    }catch{return null;}
  }
  function createTracker({adapter=null}={}){
    function track(event,properties){
      const payload=validate(event,properties);if(!payload||typeof adapter!=='function')return false;
      try{const result=adapter(payload);if(result&&typeof result.then==='function')Promise.resolve(result).catch(()=>{});return result!==false;}catch{return false;}
    }
    function guideSlug(){try{const match=root.location?.pathname?.match(/^\/card\/([a-z0-9-]+)\/$/);return match&&GUIDES.includes(match[1])?match[1]:'none';}catch{return 'none';}}
    function trackMerchantExit(input){
      try{
        if(!input||typeof input!=='object')return false;
        const {merchant,guide:slug='none',printingId='',finish='unknown'}=input;
        if(printingId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(printingId))return false;
        return track('merchant_exit',{merchant,guide:slug,exact_printing:!!printingId,finish});
      }catch{return false;}
    }
    return Object.freeze({track,guide:guideSlug,trackMerchantExit});
  }
  function canonicalPath(path){
    if(typeof path!=='string')return null;
    if(['/', '/card/', '/about/', '/deck/', '/contact/', '/original-mtg-printings/', '/privacy/', '/support/', '/terms/'].includes(path))return path;
    const m=path.match(/^\/card\/([a-z0-9-]+)\/$/);return m&&GUIDES.includes(m[1])?path:null;
  }
  const productionHosts=['manascout.co.uk','www.manascout.co.uk'];

  function configuredPage(config,provider,environment){
    const location=environment.location;
    if(config.enabled!==true||config.provider!==provider||config.domain!=='manascout.co.uk'||
      location?.protocol!=='https:'||!productionHosts.includes(location.hostname)||
      environment.navigator?.globalPrivacyControl===true||environment.navigator?.doNotTrack==='1')return null;
    const route=canonicalPath(location.pathname);
    // Construct page identity from the explicit route allowlist.
    return route?'https://manascout.co.uk'+route:null;
  }

  function externalReferrer(environment){
    try{
      const url=new URL(environment.document?.referrer||'');
      if(['http:','https:'].includes(url.protocol)&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)&&
        !productionHosts.includes(url.hostname))return url.origin+'/';
    }catch{}
    return '';
  }

  function analyticsConsent(environment) {
    try {
      const state = environment.getCkyConsent?.();
      return state?.isUserActionCompleted === true && state.categories?.analytics === true;
    } catch {
      return false;
    }
  }

  function createPlausibleAdapter(config={},environment=root){
    try{
      const url=configuredPage(config,'plausible',environment);
      if(!url||!analyticsConsent(environment)||typeof environment.fetch!=='function')return null;
      function send(name,props){
        if(configuredPage(config,'plausible',environment)!==url||!analyticsConsent(environment))return false;
        const body={name,domain:config.domain,url};if(props)body.props=props;
        const referrer=externalReferrer(environment);
        if(referrer)body.referrer=referrer;
        try{const result=environment.fetch('https://plausible.io/api/event',{method:'POST',headers:{'Content-Type':'text/plain'},credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,body:JSON.stringify(body)});Promise.resolve(result).catch(()=>{});return true;}catch{return false;}
      }
      const adapter=payload=>{try{const safe=payload?.version===1&&validate(payload.event,payload.properties);return !!safe&&send(MAPPING[safe.event],safe.properties);}catch{return false;}};
      adapter.pageview=()=>send('pageview');return Object.freeze(adapter);
    }catch{return null;}
  }

  function createGA4Adapter(config={},environment=root){
    try{
      const page=configuredPage(config,'ga4',environment);
      const id=config.ga4MeasurementId;
      // The consent integration owns tag loading, consent changes and stream settings.
      const ready=()=>analyticsConsent(environment)&&environment.ManaScoutAnalyticsConsent?.ga4Ready?.(id)===true&&typeof environment.gtag==='function';
      if(!page||typeof id!=='string'||!/^G-[A-Z0-9]{4,20}$/.test(id)||!ready())return null;
      const identity={page_location:page,page_referrer:externalReferrer(environment),page_title:'ManaScout'};
      environment.gtag('config',id,{...identity,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});

      function send(name,properties){
        try{
          if(configuredPage(config,'ga4',environment)!==page||!ready())return false;
          environment.gtag('event',name,{...properties,...identity,send_to:id});
          return true;
        }catch{return false;}
      }

      const adapter=payload=>{
        try{
          const safe=payload?.version===1&&validate(payload.event,payload.properties);
          return !!safe&&send(safe.event,safe.properties);
        }catch{return false;}
      };
      adapter.pageview=()=>send('page_view');
      return Object.freeze(adapter);
    }catch{return null;}
  }
  function createDebugAdapter(config={},environment=root){
    try {
    if(config.enabled!==true||config.provider!=='debug'||config.debug!==true||!['localhost','127.0.0.1','[::1]'].includes(environment.location?.hostname))return null;
    return payload=>{try{const safe=payload?.version===1&&validate(payload.event,payload.properties);if(!safe)return false;environment.console?.info('[ManaScout event]',safe.event,safe.properties);return true;}catch{return false;}};
    }catch{return null;}
  }

  function startBrowserAnalytics(config, environment) {
    if (environment.ManaScoutAnalytics) return environment.ManaScoutAnalytics;
    const debug = createDebugAdapter(config, environment);
    const { provider, ga4MeasurementId: id } = config;
    const page = configuredPage(config, provider, environment);
    const canStartGA4 = provider === 'ga4' && typeof id === 'string' && /^G-[A-Z0-9]{4,20}$/.test(id);
    const disableKey = canStartGA4 ? 'ga-disable-' + id : '';
    let adapter, tagRequested = false, tagLoaded = false, pageviewSent = false, rejected = false;
    const allowed = () => !!page && configuredPage(config, provider, environment) === page &&
      !rejected && analyticsConsent(environment);
    const tracker = createTracker({adapter: payload => debug ? debug(payload) : allowed() && !!adapter && adapter(payload)});
    environment.ManaScoutAnalytics = tracker;
    if (!page || !(canStartGA4 || provider === 'plausible')) return tracker;

    const document = environment.document;
    if (canStartGA4) {
      environment[disableKey] = true;
      environment.ManaScoutAnalyticsConsent = Object.freeze({
        ga4Ready: measurementId => measurementId === id && tagLoaded && allowed() && environment[disableKey] === false
      });
    }
    if (environment.location.pathname === '/support/') {
      document.querySelector('a[data-support-provider="kofi"]')?.addEventListener('click', () => {
        tracker.track('support_exit', {surface:'support',provider:'kofi'});
      });
    }

    function requestGA4() {
      // An existing Google tag can carry its own settings or queued events.
      if (tagRequested || environment.gtag || environment.dataLayer) return;
      tagRequested = true;
      const layer = [];
      environment.dataLayer = layer;
      environment.gtag = function () { layer.push(arguments); };
      // These local commands contain no product events and run before tag configuration.
      environment.gtag('consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied'
      });
      environment.gtag('set', {
        page_location: page, page_referrer: externalReferrer(environment), page_title: 'ManaScout',
        allow_google_signals: false, allow_ad_personalization_signals: false
      });
      const tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
      tag.addEventListener('load', () => { tagLoaded = true; refresh(); }, {once:true});
      document.head.append(tag);
    }

    function refresh(event) {
      if (event?.type === 'cookieyes_consent_update') {
        // A negative event takes precedence over a still-stale CMP snapshot.
        if (Array.isArray(event.detail?.rejected) && event.detail.rejected.includes('analytics')) {
          rejected = true;
        } else if (Array.isArray(event.detail?.accepted) && event.detail.accepted.includes('analytics')) {
          rejected = false;
        }
      }
      if (!allowed()) {
        // Google documents this flag as a tag-wide off switch. Sending a
        // denied consent update instead may itself cause provider pings.
        if (canStartGA4) environment[disableKey] = true;
        return;
      }
      if (canStartGA4) {
        if (!tagLoaded) { requestGA4(); return; }
        environment[disableKey] = false;
        if (!adapter) {
          environment.gtag('consent', 'update', {analytics_storage:'granted'});
          environment.gtag('js', new Date());
          adapter = createGA4Adapter(config, environment);
        }
      } else {
        adapter ||= createPlausibleAdapter(config, environment);
      }
      if (!pageviewSent && adapter?.pageview()) pageviewSent = true;
    }

    for (const event of ['cookieyes_banner_load', 'cookieyes_banner_loaded', 'cookieyes_consent_update']) {
      document.addEventListener(event, refresh);
    }
    environment.addEventListener?.('pageshow', refresh);
    environment.addEventListener?.('focus', refresh);
    refresh();
    return tracker;
  }
  if(typeof module==='object'&&module.exports)module.exports=Object.freeze({createTracker,createPlausibleAdapter,createGA4Adapter,createDebugAdapter,startBrowserAnalytics,canonicalPath,GUIDES,FORMATS,STYLES,SOURCES,schemas,MAPPING});
  else startBrowserAnalytics(root.ManaScoutAnalyticsConfig||{}, root);
})(typeof window==='undefined'?globalThis:window);
