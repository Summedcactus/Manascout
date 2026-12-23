/* Public provider configuration. Activate only after publisher approval. */
window.ManaScoutAdsConfig = Object.freeze({
  enabled: false,
  provider: "infolinks",
  approvalStatus: "declined",
  infolinks: Object.freeze({ pid: 3450074, wsid: 0 })
});

// Independent of ownership verification and the CMP bootstrap.
// Manual editorial unit only. Keep Auto ads disabled in the publisher account.
window.ManaScoutAdSense = Object.freeze({
  enabled: false,
  approved: false,
  ownerAuthorised: false,
  googleCmpVerified: false,
  publisher: "ca-pub-2249291081711812",
  slot: "",
  routes: Object.freeze(["/card/griselbrand/", "/card/sol-ring/", "/card/the-one-ring/"])
});

function startEditorialUnit(site, config) {
  if (!config.enabled || !config.approved || !config.ownerAuthorised || !config.googleCmpVerified ||
      config.publisher !== "ca-pub-2249291081711812" || !/^\d{10}$/.test(config.slot) ||
      site.location.origin !== "https://manascout.co.uk" || !config.routes.includes(site.location.pathname) ||
      site.location.search || site.location.hash || site.ManaScoutAdsConfig.enabled ||
      typeof site.__tcfapi !== "function") return;
  const doc = site.document;
  const main = doc.querySelector("main");
  if (!main || !doc.querySelector(".guide-byline") || doc.getElementById("cookieyes")) return;
  let unit;
  site.__tcfapi("addEventListener", 2, (data, success) => {
    // Deliberately conservative. No ad on missing jurisdiction or incomplete signals.
    const allowed = success && data?.cmpStatus === "loaded" && data.gdprApplies === true &&
      ["tcloaded", "useractioncomplete"].includes(data.eventStatus) && !!data.tcString &&
      data.vendor?.consents?.[755] === true &&
      [1, 2, 3, 4, 7, 9, 10].every(id => data.purpose?.consents?.[id] === true);
    if (!allowed) {
      if (unit) {
        unit.remove();
        site.location.reload();
      }
      return;
    }
    if (unit || site.location.search || site.location.hash) return;
    unit = doc.createElement("aside");
    unit.setAttribute("aria-label", "Advertisement");
    unit.textContent = "Advertisement";
    const ins = doc.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    Object.assign(ins.dataset, { adClient: config.publisher, adSlot: config.slot,
      adFormat: "auto", fullWidthResponsive: "true" });
    unit.append(ins);
    main.after(unit);
    const loader = doc.createElement("script");
    loader.async = true;
    loader.crossOrigin = "anonymous";
    loader.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + config.publisher;
    loader.onerror = () => unit.remove();
    doc.head.append(loader);
    (site.adsbygoogle = site.adsbygoogle || []).push({});
  });
}
startEditorialUnit(window, window.ManaScoutAdSense);
