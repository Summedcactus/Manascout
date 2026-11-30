/* Optional editorial ads. CookieYes remains the only source of consent. */
((root) => {
  "use strict";

  const providerScript = "https://resources.infolinks.com/js/infolinks_main.js";
  const consentEvents = ["cookieyes_banner_load", "cookieyes_banner_loaded", "cookieyes_consent_update"];

  function eligiblePath(path, slugs) {
    if (path === "/card/") return true;
    const match = /^\/card\/([a-z0-9-]+)\/$/.exec(path);
    return !!match && slugs.includes(match[1]);
  }

  function advertisementConsent(environment) {
    try {
      const state = environment.getCkyConsent?.();
      return state?.isUserActionCompleted === true && state.categories?.advertisement === true;
    } catch {
      return false;
    }
  }

  function start(environment) {
    const config = environment.ManaScoutAdsConfig;
    const directory = environment.ManaScoutGuideCatalogue?.slugs || [];
    if (config?.enabled !== true || config.approvalStatus !== "approved" || config.provider !== "infolinks" ||
        !eligiblePath(environment.location?.pathname || "", directory)) return;

    const { pid, wsid } = config.infolinks || {};
    if (!Number.isSafeInteger(pid) || pid < 1 || !Number.isSafeInteger(wsid) || wsid < 0) return;
    const document = environment.document;
    if (document.documentElement.hasAttribute("data-ms-infolinks-observing")) return;
    document.documentElement.setAttribute("data-ms-infolinks-observing", "");

    let loaded = false;
    function refresh(event) {
      const rejected = event?.type === "cookieyes_consent_update" &&
        Array.isArray(event.detail?.rejected) && event.detail.rejected.includes("advertisement");
      if (rejected || !advertisementConsent(environment)) {
        // Reload after withdrawal so the already executed provider cannot keep
        // running in this document. Saved CookieYes preferences gate the new load.
        if (loaded && event?.type === "cookieyes_consent_update") {
          for (const type of consentEvents) document.removeEventListener(type, refresh);
          environment.location.reload();
        }
        return;
      }
      if (loaded || document.getElementById("ms-infolinks-provider")) return;
      loaded = true;
      environment.infolinks_pid = pid;
      environment.infolinks_wsid = wsid;
      const script = document.createElement("script");
      script.id = "ms-infolinks-provider";
      script.async = true;
      script.src = providerScript;
      document.head.append(script);
    }

    for (const event of consentEvents) document.addEventListener(event, refresh);
    refresh();
  }

  if (typeof module === "object" && module.exports) module.exports = { start, eligiblePath, advertisementConsent };
  else start(root);
})(typeof window === "undefined" ? globalThis : window);
