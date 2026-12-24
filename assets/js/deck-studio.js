/* Deck Studio controller: navigation and compact preview, backed by one deck model. */
(() => {
  "use strict";
  const presentation = window.ManaScoutPrinting;
  const formats = window.ManaScoutDeckFormats;
  const data = window.ManaScoutDeckData;
  const model = window.ManaScoutDeckModel;
  const client = window.ManaScoutDeckClient?.createClient();
  const view = window.ManaScoutDeckView;
  const rules = window.ManaScoutDeckRules;
  const persistence = window.ManaScoutDeckStore;
  const generator = window.ManaScoutDeckGenerator;
  const inspection = window.ManaScoutDeckHealth;
  let activeDeckFilter="all", inspectionCache=null;
  const $ = id => document.getElementById(id);
  const body = document.body;
  if (!body.classList.contains("deck-studio") || !data || !model || !client || !view || !rules || !persistence || !formats) return;

  const mobile = window.matchMedia("(max-width: 820px)");
  const panels = { deck: $("studio-deck"), discover: $("studio-discover"), stats: $("studio-stats") };
  const headings = { deck: $("deck-heading"), discover: $("discover-heading"), stats: $("stats-heading") };
  const nav = document.querySelector(".ds-mobile-nav");
  const navButtons = [...nav.querySelectorAll("[data-panel]")];
  const collapsed = new Set();
  const scrollPositions = new Map();
  const preview = $("card-preview");
  let deck = model.createDeck();
  let activePanel = "deck";
  let selection = null;
  let current = null;
  let currentFinish = "";
  let face = 0;
  let loading = false;
  let discoveryJob = null;
  let generationJob = null;
  const entryParams=new URLSearchParams(window.location.search);
  const commanderIntent=entryParams.get("intent")==="commander";
  const rawEntrySource=entryParams.get("source");
  const entrySource=rawEntrySource===null?"direct":["nav","guide","cotw","home","direct","import","unknown"].includes(rawEntrySource)?rawEntrySource:"unknown";
  window.ManaScoutAnalytics?.track("deck_studio_open",{source:entrySource});

  let refreshing = false;
  let assigningLeader = false;
  let lastDiscoveredOracle = "";
  let returnFocus = null;
  let returnFocusKey = null;
  const eligibilityJobs = new Map();
  const eligibilityErrors = new Map();
  let storage;
  try { storage = window.localStorage; } catch { /* Editing and JSON backup remain available. */ }
  const store = persistence.createStore({ storage });
  let savedToken = null, dirty = false, storagePaused = false, saveTimer = 0, savePromise = null;
  let lastSaveError = "", recoveryRows = [];
  let lastCheckpoint = "";

  function syncLayout() {
    body.dataset.activePanel = activePanel;
    body.dataset.discoverCollapsed = String(!mobile.matches && collapsed.has("discover-body"));
    body.dataset.statsCollapsed = String(!mobile.matches && collapsed.has("stats-body"));
    nav.hidden = !mobile.matches;
    for (const [name, panel] of Object.entries(panels)) panel.hidden = mobile.matches && activePanel !== name;
    for (const button of navButtons) button.setAttribute("aria-pressed", String(button.dataset.panel === activePanel));
    for (const button of document.querySelectorAll("[data-collapse]")) {
      const id = button.dataset.collapse;
      const closed = !mobile.matches && collapsed.has(id);
      $(id).hidden = closed;
      button.hidden = mobile.matches;
      button.setAttribute("aria-expanded", String(!closed));
      button.textContent = closed ? "+" : "−";
      button.setAttribute("aria-label", `${closed ? "Expand" : "Collapse"} ${id === "discover-body" ? "Discover" : "Deck insights"} panel`);
    }
  }

  // Capture only UI position, never duplicate the model. A surviving card is a scroll anchor.
  function captureBrowser() {
    const panel = panels.deck, track = $("deck-filter-track");
    const bounds = panel.getBoundingClientRect();
    const boundary = Math.max(bounds.top, $("deck-filters").getBoundingClientRect().bottom);
    const anchor = panel.hidden ? null : [...$("deck-entries").querySelectorAll(".ds-deck-entry")].find(entry => {
      const rect = entry.getBoundingClientRect();
      return !entry.hidden && rect.bottom > boundary && rect.top < bounds.bottom;
    });
    return { id: panel.dataset.deckId, top: panel.hidden ? scrollPositions.get("deck") ?? panel.scrollTop : panel.scrollTop, left: track.scrollLeft || 0, anchor, anchorTop: anchor?.getBoundingClientRect().top };
  }
  function restoreBrowser(position) {
    if (!position || position.id !== panels.deck.dataset.deckId) return;
    const panel = panels.deck, anchor = position.anchor;
    if (panel.hidden) scrollPositions.set("deck", position.top);
    else if (anchor?.isConnected && !anchor.hidden) panel.scrollTop += anchor.getBoundingClientRect().top - position.anchorTop;
    else panel.scrollTop = position.top;
    $("deck-filter-track").scrollLeft = position.left;
  }
  let healthPosition = null, previewPosition = null;
  $("deck-health").querySelector("summary").addEventListener("click", () => {
    if (!$("deck-health").open) healthPosition = captureBrowser();
  });
  $("deck-health").addEventListener("toggle", () => {
    if (!$("deck-health").open) { restoreBrowser(healthPosition); healthPosition = null; }
  });

  const printingSelector = window.ManaScoutDeckPrintingSelector?.create({
    client, getDeck: () => deck, capture: captureBrowser, restore: restoreBrowser,
    onError(error) { renderDeck(); message(`Printing change not applied: ${error.message} The saved edition is preserved.`); },
    fallbackFocus: () => [...$("deck-filters").querySelectorAll("button")].find(button => button.dataset.filter === activeDeckFilter) || headings.deck,
    onApply(result, session) {
      commitState(result.deck, "Exact printing updated. Cards, quantities and deck strategy are preserved.", true);
      if (session.position.anchor?.dataset.key === session.key) session.position.anchor = [...$("deck-entries").querySelectorAll(".ds-deck-entry")].find(article => article.dataset.key === result.key);
      if (deck.selection?.printingId === result.deck.entries.find(entry => entry.key === result.key)?.printingId && current?.id === session.original.id) renderCard(deck.cards[deck.selection.printingId], deck.selection.finish);
    }
  });

  const appearanceControls = window.ManaScoutDeckAppearanceControls?.create({
    client, getDeck: () => deck, capture: captureBrowser, restore: restoreBrowser,
    beforeStart() { printingSelector?.cancel(); cancelGeneration("Generation cancelled while preparing deck appearance."); },
    onError(error) { renderDeck(); message(`Appearance not applied: ${error.message}`); },
    onApply(result, context) {
      let recoveryWarning="";
      try { store.checkpoint(context.source,savedToken); } catch { recoveryWarning=" Recovery could not be stored; Undo remains in this tab. Download a JSON backup."; }
      const selected=context.source.selection;
      commitState(result.deck,"Appearance updated; gameplay composition is unchanged."+recoveryWarning,"appearance");
      if(context.position.anchor){const key=result.keyMap?.[context.position.anchor.dataset.key];if(key)context.position.anchor=[...$("deck-entries").querySelectorAll(".ds-deck-entry")].find(article=>article.dataset.key===key);}
      if(current?.id===selected?.printingId&&deck.selection)renderCard(deck.cards[deck.selection.printingId],deck.selection.finish);
      [...$("deck-filters").querySelectorAll("button")].find(button=>button.dataset.filter===activeDeckFilter)?.focus({preventScroll:true});
    }
  });

  function activatePanel(name, focus = true) {
    if (!Object.hasOwn(panels, name)) return;
    if (name !== activePanel) { printingSelector?.cancel(); appearanceControls?.cancel("Appearance preview cancelled during panel navigation."); }
    if (mobile.matches) scrollPositions.set(activePanel, panels[activePanel].scrollTop);
    activePanel = name;
    if (name === "discover") collapsed.delete("discover-body");
    if (name === "stats") collapsed.delete("stats-body");
    syncLayout();
    if (mobile.matches) panels[name].scrollTop = scrollPositions.get(name) || 0;
    if (focus) headings[name].focus({ preventScroll: true });
  }

  navButtons.forEach((button, index) => {
    button.addEventListener("click", () => activatePanel(button.dataset.panel));
    button.addEventListener("keydown", event => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % navButtons.length;
      if (event.key === "ArrowLeft") next = (index + navButtons.length - 1) % navButtons.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = navButtons.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      activatePanel(navButtons[next].dataset.panel, false);
      navButtons[next].focus();
    });
  });
  for (const button of document.querySelectorAll("[data-collapse]")) {
    button.addEventListener("click", () => {
      const id = button.dataset.collapse;
      collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id);
      syncLayout();
    });
  }
  mobile.addEventListener("change", () => {
    const focusedPanel = Object.values(panels).find(panel => panel.contains(document.activeElement));
    syncLayout();
    if (focusedPanel?.hidden && !preview.open) headings[activePanel].focus({ preventScroll: true });
  });
  $("show-discover").hidden = false;
  document.querySelector(".ds-nojs-discover").hidden = true;
  $("show-discover").addEventListener("click", () => activatePanel("discover"));
  document.querySelector(".ds-skip").addEventListener("click", () => activatePanel("deck"));
  body.dataset.studioReady = "true";
  syncLayout();

  function closePreview() { if (preview.open) preview.close(); }
  function openPreview(trigger) {
    printingSelector?.cancel(); appearanceControls?.cancel("Appearance preview cancelled while inspecting a card.");
    cancelDiscovery("Discovery cancelled while another printing was opened.");
    if (!current) return;
    if (typeof preview.showModal !== "function") {
      $("selection-status").textContent = "This browser cannot open the card drawer. The selected printing is shown in the workspace; use a current browser for full preview details.";
      return;
    }
    returnFocus = trigger || document.querySelector("#inspiration [data-open-preview]");
    returnFocusKey = returnFocus?.dataset.key ? { key: returnFocus.dataset.key, action: returnFocus.dataset.action } : null;
    if (!preview.open) { previewPosition = captureBrowser(); preview.showModal(); }
  }
  for (const trigger of document.querySelectorAll("[data-open-preview]")) trigger.addEventListener("click", () => openPreview(trigger));
  $("close-preview").addEventListener("click", closePreview);
  $("back-to-workspace").addEventListener("click", closePreview);
  preview.addEventListener("close", () => {
    restoreBrowser(previewPosition); previewPosition = null;
    if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({ preventScroll: true });
    else {
      const replacement = returnFocusKey && [...document.querySelectorAll("button[data-action]")].find(button => button.dataset.key === returnFocusKey.key && button.dataset.action === returnFocusKey.action && button.getClientRects().length);
      (replacement || headings[activePanel]).focus({ preventScroll: true });
    }
  });
  preview.addEventListener("click", event => {
    if (event.target !== preview) return;
    const bounds = preview.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closePreview();
  });

  function setImage(element, image, alt) {
    element.hidden = !image;
    if (!image) { element.removeAttribute("src"); return; }
    element.alt = alt;
    element.src = image.url;
  }
  for (const id of ["inspiration-image", "selection-thumb"]) $(id).addEventListener("error", () => { $(id).hidden = true; });
  $("preview-image").addEventListener("error", () => {
    $("preview-image").hidden = true;
    $("image-status").textContent = "Artwork could not load. Printing details are still available below.";
    $("image-status").hidden = false;
  });
  function showFace() {
    $("image-status").hidden = true;
    const image = current.images[face];
    setImage($("preview-image"), image, image ? `${image.name} — ${presentation.printing(current)}` : "");
    presentation.enhance($("preview-image"), current, currentFinish);
    $("flip-preview").hidden = current.images.length < 2;
    $("flip-preview").textContent = face === 0 ? "View other face" : "View front face";
    if (!image) {
      $("image-status").textContent = "No artwork was supplied for this printing. Its identifying details are shown below.";
      $("image-status").hidden = false;
    }
  }
  $("flip-preview").addEventListener("click", () => { face = (face + 1) % current.images.length; showFace(); });

  function renderCard(card, finish = card.finish) {
    cancelGeneration("Generation cancelled because another card was selected.");
    cancelDiscovery("Discovery cancelled because another printing was selected.");
    current = card;
    currentFinish = finish;
    face = 0;
    const printing = presentation.printing(card);
    const finishName = finish ? presentation.finishLabel(finish, card) : "Not supplied";
    const values = {
      "selection-name": card.name, "selection-set": `${card.setCode} #${card.collectorNumber}`,
      "inspiration-name": card.name, "inspiration-printing": [printing, presentation.language(card.language), finishName].filter(Boolean).join(" · "),
      "preview-name": card.name, "preview-type": card.type, "preview-mv": card.manaValue,
      "preview-printing": printing, "preview-artist": card.artist, "preview-finish": finishName,
      "preview-finishes": presentation.finishList(card), "preview-language": presentation.language(card.language),
      "preview-treatment": presentation.treatments(card).join(" · ") || presentation.frame(card) || "Frame not supplied", "preview-released": card.released,
      "preview-id": card.id, "preview-oracle": card.oracle, "preview-brief": card.summary, "preview-note": card.availableFinishes.includes(finish) ? card.finishNotice : "The selected finish is not listed as available for this printing. Any saved entry is preserved; adding that finish is disabled."
    };
    for (const [id, value] of Object.entries(values)) $(id).textContent = value;
    setImage($("inspiration-image"), card.images[0], `${card.name} — ${printing}`);
    presentation.enhance($("inspiration-image"), card, finish);
    const picker = $("preview-finish-select");
    picker.replaceChildren(...card.availableFinishes.map(value => {
      const option = view.node("option", "", presentation.finishLabel(value, card));
      option.value = value;
      return option;
    }));
    picker.value = finish;
    $("preview-finish-control").hidden = card.availableFinishes.length < 2;
    $("preview-finish").hidden = !$("preview-finish-control").hidden;
    setImage($("selection-thumb"), card.images[0], "");
    showFace();
    const inspect = finish && window.ManaScoutURLState?.inspectionUrl(window.location.href, card, finish);
    for (const [id, href] of [["preview-guide", inspect?.href], ["preview-source", card.sourceUrl]]) {
      $(id).hidden = !href;
      if (href) $(id).href = href;
      else $(id).removeAttribute("href");
    }
    $("discover-selection").hidden = false;
    $("inspiration").hidden = false;
    $("selection-status").textContent = "Selected printing loaded. Choose its role in the card preview.";
    const entryMetadataChanged = deck.cards[card.id] && deck.cards[card.id] !== card && deck.entries.some(entry => entry.printingId === card.id);
    const selectedDeck = model.select(deck, card, currentFinish);
    if (selectedDeck !== deck) { printingSelector?.cancel(); appearanceControls?.cancel("Appearance preview cancelled because the selected card changed."); deck = selectedDeck; dirty = true; scheduleSave(); if (entryMetadataChanged) renderDeck(); }
    renderPreviewActions();
    if ((deck.format === "commander" || commanderIntent) && !rules.background(card)) checkCommander(card,{forSeed:commanderIntent});
  }

  $("preview-finish-select").addEventListener("change", event => {
    const finish = event.target.value;
    if (!current?.availableFinishes.includes(finish) || finish === currentFinish) return;
    renderCard(current, finish);
    window.ManaScoutAnalytics?.track("finish_switch", { surface: "deck" });
  });

  function showError(error) {
    $("selection-error-message").textContent = error.message;
    $("selection-error").hidden = false;
    $("retry-printing").hidden = !error.retryable;
    $("selection-status").textContent = "The deck workspace is still available. No card has been added.";
  }

  async function loadSelection() {
    if (!selection || loading) return;
    loading = true;
    cancelDiscovery("Discovery cancelled while an exact printing loads.");
    syncDiscoveryButton();
    $("selection-error").hidden = true;
    $("retry-printing").disabled = true;
    $("inspiration").setAttribute("aria-busy", "true");
    $("selection-status").textContent = "Loading your exact printing from Scryfall…";
    try {
      renderCard(await client.printing(selection));
      if (window.history?.replaceState && window.location.href) {
        const url = new URL(window.location.href);
        for (const parameter of ["card", "printing", "finish", "guide"]) url.searchParams.delete(parameter);
        window.history.replaceState({}, "", url.href);
      }
      // Opening a handoff preview is intentional; navigation and the empty deck remain intact.
      openPreview();
    } catch (error) { showError(error); }
    finally {
      loading = false;
      syncDiscoveryButton();
      $("retry-printing").disabled = false;
      $("inspiration").removeAttribute("aria-busy");
    }
  }
  $("retry-printing").addEventListener("click", loadSelection);
  function message(text) { $("deck-message").textContent = text; }
  function commitState(next, text = "", printingEdit = false) {
    if (next !== deck && !printingEdit) printingSelector?.cancel();
    if (next !== deck && printingEdit!=="appearance") appearanceControls?.cancel("Appearance preview cancelled because the deck changed.");
    if (next !== deck) { cancelGeneration("Generation cancelled because the deck changed."); deck = next; dirty = true; scheduleSave(); }
    renderDeck();
    const warning = rules.validate(deck, client).issues.find(i => i.severity === "error" || i.severity === "unsupported");
    message((text || "Deck updated.") + (warning ? ` Warning: ${warning.message}` : ""));
  }
  function renderPreviewActions() {
    syncGeneration();
    if (!current) return;
    const zone = $("preview-zone").value || "main";
    const entry = previewEntry();
    $("preview-remove").disabled = !entry;
    $("preview-remove").textContent = entry?.zone === "commander" ? `Remove ${formats.get(deck.format).leaderLabel?.toLowerCase() || "leader"}` : entry?.zone === "signature" ? "Remove signature spell" : "Remove one";
    $("preview-add").disabled = !current.availableFinishes.includes(currentFinish);
    $("preview-context").textContent = entry?.zone === "commander" ? "This exact printing and finish is assigned as a leader. Additional copies go into the main deck." : entry?.zone === "signature" ? "This printing is a signature spell. Additional copies go into the main deck; owner and copy restrictions still apply." : entry ? `${entry.quantity} ${entry.quantity === 1 ? "copy" : "copies"} of this printing and finish in ${zone === "main" ? "the main deck" : "the sideboard"}.` : "Selected printing. This version has not been added to this section.";
    const analysis=inspectDeck();
    const classified=analysis?.cardRoles[current.id]||inspection?.classifyCard(current,{styles:analysis?.styles||[]});
    $("preview-roles").textContent=classified?"Detected roles: "+classified.roles.filter(role=>inspection.label(role)!==role).map(inspection.label).join(" · "):"No evidence-based roles identified.";
    renderCommanderAction();
  }
  function previewEntry() {
    if (!current) return null;
    const matches = e => e.printingId === current.id && e.finish === currentFinish;
    return deck.entries.find(e => matches(e) && e.zone === ($("preview-zone").value || "main")) || deck.entries.find(e => matches(e) && ["commander", "signature"].includes(e.zone)) || null;
  }
  const formatOptions = formats.profiles.filter(profile => profile.primary).map(profile => { const option = view.node("option", "", profile.name); option.value = profile.id; return option; });
  for (const group of [...new Set(formats.profiles.filter(profile => !profile.primary).map(profile => profile.group))]) {
    const optgroup = view.node("optgroup"); optgroup.label = group;
    for (const profile of formats.profiles.filter(profile => !profile.primary && profile.group === group)) { const option = view.node("option", "", profile.name); option.value = profile.id; optgroup.append(option); }
    formatOptions.push(optgroup);
  }
  $("deck-format").replaceChildren(...formatOptions);
  $("unsupported-formats").replaceChildren(...formats.unsupported.map(format => view.node("li", "", `${format.name}: ${format.reason}`)));
  function inspectDeck() {
    if(!inspection)return null;
    const key={id:deck.id,entries:deck.entries,cards:deck.cards,generation:deck.generation,format:deck.format};
    if(!inspectionCache||Object.keys(key).some(k=>inspectionCache.key[k]!==key[k])){
      if(inspectionCache?.key.id!==deck.id)activeDeckFilter="all";
      inspectionCache={key,analysis:inspection.analyse(deck)};
    }
    return inspectionCache.analysis;
  }
  function applyDeckFilter() {
    const analysis=inspectDeck();if(!analysis)return;
    const keys=inspection.filterKeys(analysis,activeDeckFilter);
    const shown=view.filterEntries(deck,$("deck-entries"),keys);
    const selected=analysis.categories.find(category=>category.id===activeDeckFilter)||analysis.categories[0];
    $("deck-filter-status").textContent=`${selected.label}: ${shown} / ${analysis.categories[0].count} main-deck cards shown. Command zone, special zones and sideboard stay visible.`;
    for(const b of [...$("deck-filters").querySelectorAll("button"),...$("deck-health").querySelectorAll("button[data-filter]")])b.setAttribute("aria-pressed",String(b.dataset.filter===activeDeckFilter));
    if([...$("deck-entries").querySelectorAll(".ds-deck-entry")].some(entry=>entry.hidden&&entry.contains(document.activeElement))){
      [...$("deck-filters").querySelectorAll("button")].find(button=>button.dataset.filter===activeDeckFilter)?.focus({preventScroll:true});
    }
  }
  function selectDeckFilter(event){
    const button=event.target.closest("button[data-filter]");if(!button)return;
    printingSelector?.cancel(); appearanceControls?.cancel("Appearance preview cancelled while changing deck filters.");
    const position=captureBrowser();
    const previous=activeDeckFilter;
    activeDeckFilter=button.dataset.filter;
    const analysis=inspectDeck();
    if(analysis&&analysis.categories.some(category=>category.group==="additional"&&[previous,activeDeckFilter].includes(category.id)))activeDeckFilter=view.renderFilters(analysis,activeDeckFilter,$("deck-filter-essential"),$("deck-filter-strategy"));
    applyDeckFilter();
    if($("deck-health").contains(button)){
      healthPosition=null;
      $("deck-health").open=false;
      [...$("deck-filters").querySelectorAll("button")].find(control=>control.dataset.filter===activeDeckFilter)?.focus({preventScroll:true});
    }
    restoreBrowser(position);
  }
  $("deck-filters").addEventListener("click",selectDeckFilter);
  $("deck-health").addEventListener("click",selectDeckFilter);
  function renderInspectionHealth(validation) {
    const analysis=inspectDeck();if(!analysis)return;
    view.renderHealth(inspection.evaluate(analysis,validation),{panel:$("deck-health"),state:$("health-state"),brief:$("health-brief"),context:$("health-context"),legality:$("health-legality"),theme:$("health-theme"),infrastructure:$("health-infrastructure"),coverage:$("health-style-coverage"),activeFilter:activeDeckFilter,observed:$("health-observations"),other:$("health-other-roles"),warnings:$("health-warnings"),styleLabel:key=>window.ManaScoutDeckIdentity.definition(key)?.label||key,roleLabel:inspection.label});
  }
  function renderDeck() {
    const position=captureBrowser();
    panels.deck.dataset.deckId=deck.id;
    const valuation = $("deck-valuation");
    if (valuation && generator?.estimate && presentation?.watchPrices) {
      const snapshot = deck;
      const paint = () => {
        if (snapshot !== deck) return;
        const { total, unknown } = generator.estimate(deck, presentation.exchange.current());
        valuation.textContent = deck.entries.length ? (unknown ? "Partial subtotal · " : "Deck total · ") +
          presentation.formatPrice(total) + (unknown ? " · " + unknown + " unpriced copies" : "") : "";
      };
      presentation.watchPrices(valuation, deck.entries.map(e => deck.cards[e.printingId]).filter(Boolean), paint, () => refreshing);
      paint();
      if (deck.entries.length) presentation.exchange.load().then(paint);
    }
    if (document.activeElement !== $("deck-name")) $("deck-name").value = deck.name;
    $("deck-format").value = deck.format;
    const profile = formats.get(deck.format);
    const mode = $("commander-discovery-mode");
    mode.hidden = deck.format !== "commander";
    if (mode.hidden) {
      $("studio-discovery-mode").value = "any";
      if (document.activeElement === $("studio-discovery-mode")) $("studio-discover-random").focus({ preventScroll: true });
    }
    for (const id of ["commander", "standard"]) $("format-" + id).setAttribute("aria-pressed", String(deck.format === id));
    $("format-note").textContent = `${profile.name} · ${profile.platform === "arena" ? "Arena" : "Paper"} · ${profile.min === profile.max ? `exactly ${profile.min}` : `${profile.min}+`} cards${profile.leaders ? " including special zones" : " in the main deck"} · ${profile.copies === 1 ? "singleton" : "four-copy limit"} (Oracle exceptions apply) · ${profile.sideboard ? `up to ${profile.sideboard} sideboard` : "no sideboard"}.${profile.restricted ? " Restricted cards: one total across all sections." : ""} ${profile.note || ""} Switching preserves every entry.`;
    $("format-source").href = profile.source;
    for (const id of ["search-zone", "preview-zone"]) {
      const select = $(id);
      select.querySelector('option[value="sideboard"]').disabled = !profile.sideboard;
      if (!profile.sideboard) select.value = "main";
    }
    $("view-artwork").setAttribute("aria-pressed", String(deck.view === "artwork"));
    $("view-list").setAttribute("aria-pressed", String(deck.view === "list"));
    const count = model.count(deck);
    $("empty-deck").hidden = count > 0;
    $("deck-entries").hidden = count === 0;
    const validation = rules.validate(deck, client);
    $("deck-count").textContent = `${validation.total} / ${profile.min}${profile.min !== profile.max ? "+" : ""} · ${profile.name}${profile.sideboard || validation.side ? ` · ${validation.side} / ${profile.sideboard} side` : ""}`;
    const analysis=inspectDeck();
    $("deck-filters").hidden=!analysis||!analysis.categories[0].count;
    if(analysis)activeDeckFilter=view.renderFilters(analysis,activeDeckFilter,$("deck-filter-essential"),$("deck-filter-strategy"));
    view.renderEntries(deck, $("deck-entries"), client,analysis);
    applyDeckFilter();
    renderPreviewActions();
    renderStatistics();
    appearanceControls?.sync();
    restoreBrowser(position);
  }
  function addCard(card, zone = "main", quantity = 1, finish = card.finish) {
    if (zone === "sideboard" && !formats.get(deck.format).sideboard) throw Error("This format has no sideboard. Existing entries are preserved.");
    commitState(model.add(deck, card, { zone, quantity, finish }), `Added ${quantity} × ${card.name} to ${zone === "main" ? "the main deck" : "the sideboard"}.`);
  }
  $("deck-name").addEventListener("input", () => {
    printingSelector?.cancel(); appearanceControls?.cancel("Appearance preview cancelled because the deck name changed.");
    const next = model.edit(deck, { name: $("deck-name").value });
    if (next !== deck) { cancelGeneration("Generation cancelled because the deck changed."); deck = next; dirty = true; scheduleSave(); }
  });
  function changeFormat(format) {
    cancelDiscovery("Discovery cancelled because the format changed.");
    const previous = formats.get(deck.format);
    commitState(model.edit(deck, { format }), "Format changed. All entries have been preserved.");
    if (current && deck.format === "commander") checkCommander(current);
    if (previous.platform !== formats.get(format).platform && $("studio-search").value.trim()) runSearch();
  }
  $("deck-format").addEventListener("change", () => changeFormat($("deck-format").value));
  for (const format of ["commander", "standard"]) $("format-" + format).addEventListener("click", () => changeFormat(format));
  for (const mode of ["artwork", "list"]) $("view-" + mode).addEventListener("click", () => commitState(model.edit(deck, { view: mode })));
  $("preview-zone").addEventListener("change", renderPreviewActions);
  $("preview-add").addEventListener("click", () => {
    try { if (current && !$("preview-add").disabled) addCard(current, $("preview-zone").value || "main", Number($("preview-quantity").value), currentFinish); }
    catch (error) { message(error.message); }
  });
  $("preview-remove").addEventListener("click", () => {
    const entry = previewEntry();
    if (entry) commitState(model.setQuantity(deck, entry.key, entry.quantity - 1), `Removed one ${current.name}.`);
  });
  $("deck-entries").addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const entry = deck.entries.find(e => e.key === button.dataset.key);
    if (!entry) return;
    try {
      if (button.dataset.action === "change-printing") {
        appearanceControls?.cancel("Appearance preview cancelled for individual printing selection.");
        cancelDiscovery("Discovery cancelled while editing a deck printing.");
        closePreview(); printingSelector?.open(entry.key, button); return;
      }
      if (button.dataset.action === "inspect-entry") {
        renderCard(deck.cards[entry.printingId], entry.finish); openPreview(button); return;
      }
      if (button.dataset.action === "increase") commitState(model.setQuantity(deck, entry.key, entry.quantity + 1));
      if (button.dataset.action === "decrease") commitState(model.setQuantity(deck, entry.key, entry.quantity - 1));
      if (button.dataset.action === "remove") commitState(model.setQuantity(deck, entry.key, 0), "Entry removed. Other printings are unchanged.");
      if (button.dataset.action === "move-main") commitState(model.moveOne(deck, entry.key, "main"));
      if (button.dataset.action === "move-sideboard") commitState(model.moveOne(deck, entry.key, "sideboard"));
    } catch (error) { message(error.message); }
  });

  function syncDiscoveryButton() {
    $("studio-discover-random").disabled = !!discoveryJob || loading;
    $("studio-discover-random").setAttribute("aria-busy", String(!!discoveryJob));
    $("discover-random-label").textContent = discoveryJob ? "Discovering…" : "Discover";
  }
  function cancelDiscovery(note = "Discovery cancelled.") {
    if (!discoveryJob) return;
    discoveryJob.controller.abort();
    discoveryJob = null;
    syncDiscoveryButton();
    $("discovery-status").textContent = note;
  }
  function discoveryMode() { return deck.format === "commander" ? $("studio-discovery-mode").value : "any"; }
  $("studio-discovery-mode").addEventListener("change", () => cancelDiscovery("Discovery cancelled because its mode changed."));
  $("studio-discover-random").addEventListener("click", async () => {
    if (discoveryJob || loading) return;
    const job = { controller: new AbortController(), deckId: deck.id, format: deck.format, mode: discoveryMode() };
    discoveryJob = job;
    syncDiscoveryButton();
    $("discovery-status").textContent = job.mode === "commander" ? "Discovering a verified Commander candidate… Press Escape to cancel." : `Discovering a ${formats.get(job.format).name} card… Press Escape to cancel.`;
    try {
      const card = await client.random({ format: job.format, signal: job.controller.signal, excludeOracleId: lastDiscoveredOracle, commanderOnly: job.mode === "commander" });
      if (discoveryJob !== job || job.controller.signal.aborted || deck.id !== job.deckId || deck.format !== job.format || discoveryMode() !== job.mode) return;
      const profile = formats.get(job.format);
      if (!client.isVerified(card) || !formats.supportedLegality(card, profile) || !card.games?.includes(profile.platform)) throw Error("The discovered card's current format and platform could not be verified.");
      if (job.mode === "commander" && client.proof(card) !== true) throw Error("Commander eligibility has not been verified. Your deck is unchanged.");
      discoveryJob = null;
      syncDiscoveryButton();
      renderCard(card);
      lastDiscoveredOracle = card.oracleId;
      $("discovery-status").textContent = `Selected ${card.name} · ${profile.name} · ${profile.platform}. Inspect this printing, then choose its role.`;
      openPreview($("studio-discover-random"));
    } catch (error) {
      if (discoveryJob === job && error.name !== "AbortError") $("discovery-status").textContent = `Discovery unavailable. ${error.message} Your deck and selected printing are unchanged.`;
    } finally {
      if (discoveryJob === job) { discoveryJob = null; syncDiscoveryButton(); }
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && discoveryJob && !preview.open) { event.preventDefault(); cancelDiscovery(); }
  });
  window.addEventListener("pagehide", () => cancelDiscovery());

  const results = new Map();
  let resultCards = [], resultShown = 0, nextPage = "", searchQuery = "", searchToken = 0;
  let searchController = null, autoController = null, searchTimer = 0, autoTimer = 0;
  function showMoreResults() {
    const batch = resultCards.slice(resultShown, resultShown + 24);
    for (const card of batch) results.set(card.id, card);
    view.appendResults(batch, $("search-results"));
    resultShown += batch.length;
    $("search-more").hidden = resultShown >= resultCards.length && !nextPage;
    $("search-status").textContent = resultShown ? `${resultShown} results shown. Quick Add keeps your place.` : "No matching cards. Try another name or query.";
  }
  async function runSearch(append = false) {
    const query = $("studio-search").value.trim();
    if (!query) { $("search-status").textContent = "Enter a card name, then choose Search. Discover works without a search term."; $("studio-search").focus(); return; }
    searchController?.abort(); searchController = new AbortController();
    const token = ++searchToken;
    if (!append) { searchQuery = query; resultCards = []; resultShown = 0; nextPage = ""; results.clear(); $("search-results").replaceChildren(); }
    $("search-status").textContent = "Searching Scryfall…";
    $("search-results").setAttribute("aria-busy", "true"); $("search-more").disabled = true;
    try {
      const response = await client.search(searchQuery, { signal: searchController.signal, page: append ? nextPage : "", format: deck.format });
      if (token !== searchToken) return;
      resultCards.push(...response.cards); nextPage = response.nextPage; showMoreResults();
    } catch (error) { if (error.name !== "AbortError" && token === searchToken) $("search-status").textContent = error.message; }
    finally { if (token === searchToken) { $("search-results").removeAttribute("aria-busy"); $("search-more").disabled = false; } }
  }
  $("studio-search").addEventListener("input", () => {
    clearTimeout(searchTimer); clearTimeout(autoTimer); searchController?.abort(); autoController?.abort(); ++searchToken;
    $("search-results").removeAttribute("aria-busy"); $("search-more").disabled = false;
    const query = $("studio-search").value.trim();
    $("studio-suggestions").replaceChildren();
    if (query.length < 2) { results.clear(); resultCards = []; resultShown = 0; nextPage = ""; $("search-results").replaceChildren(); $("search-more").hidden = true; $("search-status").textContent = "Type at least two characters, or press Search."; return; }
    autoController = new AbortController();
    const signal = autoController.signal;
    autoTimer = setTimeout(async () => {
      try {
        const names = await client.autocomplete(query, { signal });
        if (signal.aborted) return;
        $("studio-suggestions").replaceChildren(...names.map(name => { const option = view.node("option"); option.value = name; return option; }));
      } catch { /* Autocomplete is optional; explicit search retains its error handling. */ }
    }, 180);
    searchTimer = setTimeout(() => runSearch(), 350);
  });
  function submitCardSearch(event) {
    event.preventDefault();
    clearTimeout(searchTimer); clearTimeout(autoTimer); autoController?.abort();
    runSearch();
  }
  $("studio-search-form").addEventListener("submit", submitCardSearch);
  $("studio-search-submit").addEventListener("click", submitCardSearch);
  $("search-more").addEventListener("click", () => { if (resultShown < resultCards.length) showMoreResults(); else if (nextPage) runSearch(true); });
  $("search-results").addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    const card = results.get(button?.dataset.key);
    if (!card) return;
    if (button.dataset.action === "inspect-search") { renderCard(card); openPreview(button); }
    if (button.dataset.action === "quick-add") {
      try { addCard(card, $("search-zone").value || "main"); $("search-status").textContent = `Added ${card.name}. Keep searching or add another.`; }
      catch (error) { $("search-status").textContent = error.message; }
    }
  });

  function renderStatistics() {
    const validation = rules.validate(deck, client), stats = rules.statistics(deck);
    $("deck-validity").textContent = validation.label;
    $("deck-validity").dataset.state = validation.status;
    const profile = formats.get(deck.format);
    $("stat-count-label").textContent = profile.leaders ? "Deck + special zones" : "Main deck";
    $("stat-count").textContent = `${validation.total} / ${profile.min}${profile.min !== profile.max ? "+" : ""}`;
    $("stat-leader-label").textContent = profile.leaderLabel ? profile.leaderLabel + "s" : "Preserved leaders";
    $("stat-signature-row").hidden = !profile.signature && !validation.signature;
    $("stat-signatures").textContent = String(validation.signature);
    $("stat-average").textContent = stats.average === null ? "—" : stats.average.toFixed(2);
    $("stat-lands").textContent = String(stats.lands); $("stat-creatures").textContent = String(stats.creatures);
    $("stat-commanders").textContent = String(validation.command);
    $("stat-sideboard").textContent = `${validation.side} / ${profile.sideboard}`;
    const chart = $("mana-curve"); chart.replaceChildren(); chart.hidden = stats.average === null;
    const maximum = Math.max(1, ...stats.curve);
    stats.curve.forEach((count, i) => {
      const column = view.node("li", "ds-curve-column");
      const bar = view.node("span", "ds-curve-bar"); bar.setAttribute("aria-hidden", "true"); bar.style.height = `${count / maximum * 52}px`;
      column.setAttribute("aria-label", `Mana value ${i === 7 ? "7 or more" : i}: ${count} cards`);
      column.append(view.node("strong", "", String(count)), bar, view.node("span", "", i === 7 ? "7+" : String(i))); chart.append(column);
    });
    $("curve-note").textContent = stats.average === null ? "Add nonland cards with known mana values to see the curve." : `Nonland cards only; quantities included. X is zero outside the stack.${stats.unknownMana ? ` ${stats.unknownMana} cards have unknown mana values and are excluded.` : ""}`;
    for (const [id, values] of [["color-distribution", stats.distribution], ["type-breakdown", stats.types]]) {
      const nodes = [];
      const names = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colourless" };
      for (const [label, count] of Object.entries(values)) {
        const row = view.node("div"); row.append(view.node("dt", "", names[label] || label), view.node("dd", "", String(count))); nodes.push(row);
      }
      $(id).replaceChildren(...nodes);
    }
    $("deck-warning-details").hidden = !validation.issues.length;
    $("deck-warning-summary").textContent = `${validation.issues.length} construction ${validation.issues.length === 1 ? "issue" : "issues"}`;
    $("deck-issues").replaceChildren(...validation.issues.map(issue => view.node("li", `ds-issue-${issue.severity}`, issue.message)));
    renderInspectionHealth(validation);
    return validation;
  }
  function commanderCards() { return deck.entries.filter(e => e.zone === "commander").map(e => deck.cards[e.printingId]); }
  function renderCommanderStart() {
    const cue=$("preview-start-context"),button=$("preview-new-commander");
    const seeded=commanderIntent&&current?.id===selection?.id;
    cue.hidden=!seeded;button.hidden=!seeded||commanderCards().some(c=>c.id===current?.id);
    if(!seeded)return;
    cue.textContent=`Build around ${current.name}. This exact printing is a preview. Start a new Commander draft deliberately; your existing draft is saved or protected before switching.`;
    button.disabled=assigningLeader||!client.isVerified(current)||client.proof(current)!==true||!formats.supportedLegality(current,formats.get("commander"))||!current.games?.includes("paper")||!current.availableFinishes.includes(currentFinish)||rules.colorChoice(current)||rules.background(current);
  }
  $("preview-new-commander").addEventListener("click",async()=>{
    const button=$("preview-new-commander");if(!current||button.hidden||button.disabled)return;
    const card=current,finish=currentFinish,original=deck;button.disabled=true;
    try{
      if(!(await canLeaveDraft()))return;
      if(deck.id!==original.id||deck.revision!==original.revision||current?.id!==card.id||currentFinish!==finish)return;
      if(!client.isVerified(card)||client.proof(card)!==true||!formats.supportedLegality(card,formats.get("commander"))||!card.games?.includes("paper")||!card.availableFinishes.includes(finish)||rules.colorChoice(card)||rules.background(card))throw Error("Recheck this printing and Commander eligibility before starting.");
      const next=model.select(model.add(model.createDeck({format:"commander",name:(card.name+" Commander").slice(0,80)}),card,{finish,zone:"commander"}),card,finish);
      activateDraft({deck:next,token:null,dirty:true},"New Commander draft started. Existing saved decks are retained.");
      closePreview();activatePanel("deck");
    }catch(error){message(error.message);}finally{renderCommanderStart();}
  });
  function renderCommanderAction() {
    renderCommanderStart();
    const profile = formats.get(deck.format), button = $("preview-commander");
    button.hidden = !profile.leaders;
    $("signature-controls").hidden = !profile.signature;
    $("preview-pair").hidden = true;
    $("preview-role-note").hidden = deck.format !== "commander";
    if (!current) return;
    const fresh = client.isVerified(current), legality = current.legalities[profile.legalityKey] || "unknown";
    const eligible = rules.leaderEligibility(current, profile, client.proof), pending = profile.eligibility === "commander" && eligibilityJobs.has(current.oracleId);
    const eligibleBackground = profile.eligibility === "commander" && rules.background(current) && commanderCards().length === 1 && rules.pair(commanderCards()[0], current).valid && client.proof(commanderCards()[0]) === true;
    let note = fresh ? `${profile.name} card status: ${legality.replace(/_/g, " ")}.` : "Current legality is not verified. Recheck card data before assigning a leader.";
    if (!current.games?.includes(profile.platform)) note += ` This exact printing is unavailable in ${profile.platform}. It is preserved; select an appropriate printing.`;
    button.disabled = !fresh || pending || !formats.supportedLegality(current, profile) || !current.games?.includes(profile.platform) || !current.availableFinishes.includes(currentFinish);
    const role = profile.leaderLabel?.toLowerCase() || "commander";
    button.textContent = `Use as ${profile.leaderLabel || "Commander"}`;
    if (profile.leaders) {
      if (rules.colorChoice(current)) { note += " This leader needs a pregame colour choice; that configuration is unsupported."; button.disabled = true; }
      else if (profile.eligibility === "commander" && rules.background(current)) { note += eligibleBackground ? " Can join the selected Choose a Background commander." : " This Background needs a verified Choose a Background commander first."; button.disabled = button.disabled || !eligibleBackground; }
      else if (eligible === false) { note += ` Not eligible as a ${role}. You may include it in the main deck instead, subject to the other deck rules.`; button.disabled = true; }
      else if (eligible === null) { note += pending ? " Checking commander eligibility." : ` ${profile.leaderLabel} eligibility has not been verified.`; button.disabled = true; }
      else note += ` ${profile.leaderLabel} eligibility checked; pairing and deck rules still apply.`;
    }
    if (fresh && deck.format === "commander" && current.gameChanger) note += " Game Changer. Check the table’s bracket.";
    $("preview-legality").textContent = note;
    const verification=profile.eligibility === "commander" ? client.commanderState?.(current) : null;
    if(verification?.state === "verified-legal" && verification.refreshError)$("preview-legality").textContent += " Previously verified; currently unable to refresh. Verification keeps its normal expiry. Use Recheck current card data to retry.";
    if (profile.eligibility === "commander" && eligibilityErrors.has(current.oracleId)) $("preview-legality").textContent += ` Last eligibility check failed: ${eligibilityErrors.get(current.oracleId)}`;
    $("preview-add").textContent = deck.format === "commander" ? `Add to the ${commanderCards().length === 2 ? "98" : "99"}` : "Add to deck +";
    if (deck.format === "commander" && fresh && (!formats.supportedLegality(current, profile) || !current.games?.includes(profile.platform))) $("preview-add").disabled = true;
    if (commanderCards().some(card => card.id === current.id)) { button.disabled = true; button.textContent = `Assigned as ${role}`; }
    if (deck.format === "commander") {
      const leaders = commanderCards();
      const assigned = leaders.some(c => c.id === current.id);
      button.textContent = assigned ? "Assigned as commander" : leaders.length ? "Replace Commander" : "Set as Commander";
      button.hidden = assigned || eligible !== true || rules.background(current) || rules.colorChoice(current) || !fresh || !formats.supportedLegality(current, profile) || !current.games?.includes(profile.platform);
      button.disabled = button.disabled || assigningLeader;
      const canPair = leaders.length === 1 && model.count(deck, "commander") === 1 && !assigned && leaders[0].oracleId !== current.oracleId && leaders[0].name !== current.name && fresh && current.games?.includes(profile.platform) && client.isVerified(leaders[0]) && (client.proof(leaders[0]) === true || rules.background(leaders[0])) && (eligible === true || eligibleBackground) && rules.pair(leaders[0], current).valid && !rules.colorChoice(current) && formats.supportedLegality(current, profile) && current.availableFinishes.includes(currentFinish);
      $("preview-pair").hidden = !canPair;
      $("preview-pair").disabled = assigningLeader;
      $("preview-pair").textContent = rules.background(current) ? "Add Background" : "Add as partner";
      button.classList.remove("ds-secondary"); button.classList.add("ds-primary");
      $("preview-add").classList.remove("ds-primary"); $("preview-add").classList.add("ds-secondary");
      const assignedRole = generator?.context(deck)?.seed.zone;
      $("selection-status").textContent = assignedRole === "commander" ? "This exact printing is assigned as Commander." : assignedRole === "main" ? "This exact printing is assigned to the main deck. Generate Deck checks its compatibility before building." : "Preview only. Choose a role to use this printing; searching or discovery does not assign it.";
      $("preview-role-note").textContent = assignedRole === "commander" ? "Assigned Commander" : assignedRole === "main" ? "Main-deck seed assigned" : "Choose a role";
      $("inspiration-role").textContent = assignedRole === "commander" ? "ASSIGNED COMMANDER" : assignedRole === "main" ? "ADDED TO THE MAIN DECK" : "PREVIEW / CHOOSE A ROLE";
    } else {
      button.classList.remove("ds-primary"); button.classList.add("ds-secondary");
      $("preview-add").classList.remove("ds-secondary"); $("preview-add").classList.add("ds-primary");
      $("inspiration-role").textContent = previewEntry() ? "ADDED TO THIS DECK" : "SELECTED PRINTING / NOT ADDED";
    }
    for (const control of [button, $("preview-pair")]) if (control.hidden && document.activeElement === control) $("preview-add").focus({ preventScroll: true });
    if (profile.signature) {
      const selected = $("signature-owner").value;
      $("signature-owner").replaceChildren(...commanderCards().map(card => { const option = view.node("option", "", card.name); option.value = card.id; return option; }));
      if (commanderCards().some(card => card.id === selected)) $("signature-owner").value = selected;
      const type = current.layout === "split" ? current.type : current.frontType;
      $("preview-signature").disabled = !fresh || !commanderCards().length || !/\bInstant\b|\bSorcery\b/.test(type) || !formats.supportedLegality(current, profile) || !current.games?.includes(profile.platform) || !current.availableFinishes.includes(currentFinish);
    }
  }
  async function checkCommander(card, { refresh = false, forSeed = false } = {}) {
    if ((!forSeed && formats.get(deck.format).eligibility !== "commander") || !client.isVerified(card) || rules.background(card) || (!refresh && client.proof(card) !== null)) return;
    let task = eligibilityJobs.get(card.oracleId);
    if (!task) { eligibilityErrors.delete(card.oracleId); task = client.commanderEligibility(card, { refresh }); eligibilityJobs.set(card.oracleId, task); }
    renderCommanderAction();
    try { await task; }
    catch (error) { eligibilityErrors.set(card.oracleId, error.message); if (current?.id === card.id) message(client.proof(card) === true ? `Previously verified commander retained; eligibility refresh is unavailable: ${error.message}` : `Commander eligibility could not be verified: ${error.message} You can still edit the main deck.`); }
    finally { eligibilityJobs.delete(card.oracleId); if (current?.id === card.id) renderCommanderAction(); syncGeneration(); renderStatistics(); }
  }
  async function assignCommander({ pairing = false } = {}) {
    const control = pairing ? $("preview-pair") : $("preview-commander");
    if (!current || assigningLeader || control.hidden || control.disabled || deck.format !== "commander") return;
    const snapshot = deck, card = current, finish = currentFinish;
    assigningLeader = true; renderCommanderAction();
    const unchanged = () => deck === snapshot && current?.id === card.id && currentFinish === finish && deck.format === "commander";
    try {
      const leaders = commanderCards();
      if (!client.isVerified(card) || !formats.supportedLegality(card, formats.get("commander")) || !card.games.includes("paper") || !card.availableFinishes.includes(finish) || rules.colorChoice(card)) throw Error("Recheck this printing before assigning its role.");
      if (!rules.background(card) && client.proof(card) !== true) throw Error("Commander eligibility must be verified first.");
      if (pairing) {
        if (leaders.length !== 1 || model.count(deck, "commander") !== 1 || leaders[0].oracleId === card.oracleId || leaders[0].name === card.name || !rules.pair(leaders[0], card).valid) throw Error("This is not a supported commander pairing.");
      } else if (leaders.length) {
        const signatures = deck.entries.filter(e => e.zone === "signature");
        const pairNote = leaders.length === 2 ? " This ends the current commander pairing." : "";
        const signatureNote = signatures.length ? " Preserved signature spells will also move to the main deck and their leader assignments will be cleared." : "";
        if (!(await confirmAction("Replace Commander?", `Replace ${leaders.map(c => c.name).join(" + ")} with ${card.name}? Existing commanders move to the main deck with their exact printings, finishes and quantities intact.${pairNote}${signatureNote} Colour-identity and copy warnings may need correction. A recovery snapshot will be kept.`, "Replace Commander"))) return;
        if (!unchanged()) return;
        if (savePromise) await savePromise;
        if (!unchanged()) return;
        store.checkpoint(snapshot, savedToken);
      }
      if (!unchanged()) return;
      let next = deck;
      if (!pairing) for (const entry of deck.entries.filter(e => e.zone === "commander" || e.zone === "signature")) {
        next = model.add(model.setQuantity(next, entry.key, 0), deck.cards[entry.printingId], { finish: entry.finish, quantity: entry.quantity, zone: "main", ...(entry.identityChoices?{identityChoices:entry.identityChoices}:{}) });
      }
      const inMain = next.entries.find(e => e.printingId === card.id && e.finish === finish && e.zone === "main");
      next = inMain ? model.moveOne(next, inMain.key, "commander") : model.add(next, card, { finish, zone: "commander" });
      commitState(next, `${card.name} ${pairing ? "joined the supported commander pairing" : "set as Commander"}. The selected printing and finish are preserved.`);
      $("selection-status").textContent = "Commander role assigned. Generate Deck is available when current construction checks for the seed pass.";
    } catch (error) { message(error.message); }
    finally { assigningLeader = false; renderPreviewActions(); }
  }
  $("preview-pair").addEventListener("click", () => assignCommander({ pairing: true }));
  $("preview-commander").addEventListener("click", async () => {
    if (deck.format === "commander") return assignCommander();
    const originalId = current?.id, deckId = deck.id, originalFormat = deck.format, profile = formats.get(deck.format);
    if (!current || !profile.leaders) return;
    try {
      let card = current;
      if (!client.isVerified(card)) {
        const fresh = await client.printing({ id: card.id, requestedFinish: currentFinish, guide: card.guide });
        if (deck.id !== deckId || current?.id !== originalId || deck.format !== originalFormat) return;
        commitState(model.replaceRecords(deck, [fresh])); renderCard(fresh, currentFinish); card = fresh;
      }
      if (!formats.supportedLegality(card, profile)) throw Error(`${card.name} is not currently legal in ${profile.name}.`);
      if (!card.games?.includes(profile.platform)) throw Error(`This printing is unavailable in ${profile.platform}. The preview has been preserved.`);
      if (rules.colorChoice(card)) throw Error("Pregame colour-choice leaders are not supported. This card can still be added to the main deck.");
      if (profile.eligibility === "commander" && !rules.background(card)) await checkCommander(card);
      if (deck.id !== deckId || current?.id !== originalId || deck.format !== originalFormat) return;
      const isBackground = profile.eligibility === "commander" && rules.background(card);
      if (!isBackground && rules.leaderEligibility(card, profile, client.proof) !== true) throw Error(`${profile.leaderLabel} eligibility has not passed. Use Add to deck for the main deck instead.`);
      const commanders = commanderCards();
      if (commanders.some(c => c.oracleId === card.oracleId || c.name === card.name)) throw Error("This card is already assigned as a leader.");
      if (model.count(deck, "commander") >= profile.leaders) throw Error(`Remove or move an existing leader before selecting another. ${profile.name} permits at most ${profile.leaders}.`);
      if (!commanders.length && isBackground) throw Error("Choose a Background commander first; a Background cannot command alone.");
      if (commanders.length) { const pairing = rules.pair(commanders[0], card); if (!pairing.valid || (profile.signature && ["Background", "Doctor's companion"].includes(pairing.kind))) throw Error(pairing.reason || "Unsupported Oathbreaker pairing."); }
      const inMain = deck.entries.find(e => e.printingId === card.id && e.finish === currentFinish && e.zone === "main");
      commitState(inMain ? model.moveOne(deck, inMain.key, "commander") : model.add(deck, card, { finish: currentFinish, zone: "commander" }), `${card.name} assigned as a ${profile.leaderLabel.toLowerCase()}. It counts within the ${profile.min}-card total.`);
    } catch (error) { message(error.message); }
  });
  $("preview-signature").addEventListener("click", () => {
    if (!current || !formats.get(deck.format).signature) return;
    try {
      const owner = commanderCards().find(card => card.id === $("signature-owner").value);
      if (!owner) throw Error("Assign an Oathbreaker before choosing its signature spell.");
      if (deck.entries.some(entry => entry.zone === "signature" && entry.assignedTo === owner.id)) throw Error("Move or remove this Oathbreaker's existing signature spell first. It has been preserved.");
      const type = current.layout === "split" ? current.type : current.frontType;
      if (!client.isVerified(current) || !formats.supportedLegality(current, formats.get(deck.format)) || !/\bInstant\b|\bSorcery\b/.test(type)) throw Error("Choose a current, legal instant or sorcery for the signature spell.");
      if (!Array.isArray(current.colorIdentity) || !Array.isArray(owner.colorIdentity) || current.colorIdentity.some(color => !owner.colorIdentity.includes(color))) throw Error("The signature spell must fit its own Oathbreaker's colour identity.");
      const entry = deck.entries.find(e => e.zone === "main" && e.printingId === current.id && e.finish === currentFinish);
      commitState(entry ? model.moveOne(deck, entry.key, "signature", owner.id) : model.add(deck, current, { zone: "signature", finish: currentFinish, assignedTo: owner.id }), `Assigned ${current.name} as ${owner.name}'s signature spell.`);
    } catch (error) { message(error.message); }
  });
  const generationFields = ["generation-bracket", "generation-budget", "generation-custom-budget", "generation-strategy", "generation-curve", "generation-randomness", "generation-secondary", "generation-tertiary", "generation-ramp", "generation-draw", "generation-removal", "generation-wipes", "generation-protection", "generation-tutors", "generation-combo", "generation-adherence"];
  const generationDefaults = Object.fromEntries(generationFields.map(id => [id, $(id).value]));
  function generationInput() {
    if (!generator || generator.context(deck)) return deck;
    const commander = deck.entries.find(entry => entry.zone === "commander");
    return commander ? { ...deck, selection: commander } : deck;
  }
  $("open-generation")?.addEventListener("click", () => {
    closePreview();
    activatePanel("deck");
    $("generation-heading").focus();
  });
  function syncGeneration() {
    const input = generationInput();
    const assigned = generator?.context(input);
    let validRole = false;
    if (assigned) {
      const keys = new Set([...assigned.commanders.map(e => e.key), assigned.seed.key]);
      const roleDeck = { ...deck, entries: deck.entries.filter(e => keys.has(e.key)) };
      validRole = rules.validate(roleDeck, client).issues.every(i => i.code === "size" || (i.code === "commander-missing" && assigned.seed.zone === "main"));
    }
    if (!validRole && $("generation-controls").contains(document.activeElement)) $("preview-add").focus({ preventScroll: true });
    $("generation-controls").hidden = !validRole;
    if ($("open-generation")) $("open-generation").hidden = !validRole;
    if ($("generation-leaders")) $("generation-leaders").textContent = assigned ?
      [...new Set([...assigned.commanders, assigned.seed])].map(entry => {
        const c = deck.cards[entry.printingId];
        return c.name + " · " + c.setCode + " #" + c.collectorNumber + " · " + entry.finish;
      }).join(" + ") : "";
    $("generate-deck").disabled = !!generationJob || !validRole || loading || refreshing;
    $("generate-deck").textContent = generationJob ? "Generating…" : "Generate Deck";
    $("generate-deck").setAttribute("aria-busy", String(!!generationJob));
    $("cancel-generation").hidden = !generationJob;
    const suggested = generator?.strategies(input) || [];
    const key = deck.id + ":" + (assigned?.commanders.map(e=>e.printingId).join(":") || assigned?.seed.printingId || "") + ":" + suggested.map(x=>x.value).join(":");
    const primary=$("generation-strategy"), secondary=$("generation-secondary"), tertiary=$("generation-tertiary");
    const commanderChanged=primary.dataset.identity !== key;
    const draftChanged=primary.dataset.deck!==deck.id;
    const savedIdentity=draftChanged?deck.generation:null;
    const settings=deck.generationSettings || {};
    if (draftChanged) {
      for (const id of generationFields) {
        const fallback = savedIdentity?.[id.slice(11)] ?? generationDefaults[id];
        const control = $(id);
        control.value = settings[id] ?? String(fallback);
        if (control.selectedIndex === -1) control.value = generationDefaults[id];
      }
      $("generation-custom-label").hidden = $("generation-budget").value !== "custom";
      $("generation-status").textContent = deck.generation ? "Saved generation settings restored." : "Build around this assigned printing.";
    }
    if(savedIdentity&&!deck.generationSettings)for(const k of ["ramp","draw","removal","wipes","protection","tutors","combo","adherence"])if(savedIdentity.priorities[k])$("generation-"+k).value=savedIdentity.priorities[k];
    const savedPrimary=settings["generation-strategy"] ?? savedIdentity?.primaryStyle;
    const selectedPrimary=commanderChanged?(suggested.some(x=>x.value===savedPrimary)?savedPrimary:"auto"):primary.value || "auto";
    const effectivePrimary=selectedPrimary==="auto"?suggested[0]?.value:selectedPrimary;
    const selectedSecondary=commanderChanged?settings["generation-secondary"] ?? savedIdentity?.secondaryStyle ?? "":secondary.value;
    const effectiveSecondary=suggested.some(x=>x.value===selectedSecondary&&x.value!==effectivePrimary)?selectedSecondary:"";
    for(const [select, selected, blocked, first] of [
      [primary,selectedPrimary,[],"Auto · " + (suggested[0]?.label || "analyse after commander selection")],
      [secondary,effectiveSecondary,[effectivePrimary],"None"],
      [tertiary,commanderChanged?settings["generation-tertiary"] ?? savedIdentity?.tertiaryStyle ?? "":tertiary.value,[effectivePrimary,effectiveSecondary],"None"]
    ]) {
      const choices=suggested.filter(x=>!blocked.includes(x.value));
      const choiceKey=key+":"+blocked.join(":");
      if(select.dataset.choices===choiceKey)continue;
      const initial=view.node("option","",first);initial.value=select===primary?"auto":"";
      select.replaceChildren(initial,...choices.map(x=>{const option=view.node("option","",x.label);option.value=x.value;return option;}));
      select.value=choices.some(x=>x.value===selected)?selected:initial.value;select.dataset.choices=choiceKey;
    }
    primary.dataset.identity=key; primary.dataset.deck=deck.id;
    $("generation-identity-note").textContent = assigned?.commanders.length ? `Commander analysis: ${suggested.map(x=>x.label).join(" · ")}. Targets are checked before the deck is applied.` : "Choose supporting styles after a compatible commander is found. Auto uses that commander's strongest inferred identity.";
  }
  function generationProperties(snapshot){
    const requested=$("generation-strategy").value;
    const known=["auto","artifacts","tokens","aristocrats","sacrifice","spellslinger","graveyard","lands","landfall","voltron","counters","lifegain","blink","enchantments","vehicles","treasure","clues","food","poison","discard","aggro","control","ramp","combo","value"];
    return {deck_format:snapshot.format,primary_style:known.includes(requested)?requested:requested.startsWith("tribal:")?"tribal":"other",commander_seeded:snapshot.entries.some(e=>e.zone==="commander")};
  }
  function finishGeneration(job,result){
    if(!job||job.analyticsFinished)return;job.analyticsFinished=true;
    window.ManaScoutAnalytics?.track("deck_generation_complete",{...job.analytics,result});
  }
  function cancelGeneration(note = "Generation cancelled. Your deck is unchanged.") {
    if (!generationJob) return;
    finishGeneration(generationJob,"cancelled");generationJob.controller.abort(); generationJob = null;
    $("generation-status").textContent = note;
    syncGeneration();
  }
  $("cancel-generation").addEventListener("click", () => { cancelGeneration(); $("generate-deck").focus({ preventScroll: true }); });
  for (const id of generationFields) $(id).addEventListener("change", () => {
    cancelGeneration("Generation cancelled because deck options changed.");
    $("generation-custom-label").hidden = $("generation-budget").value !== "custom";
    syncGeneration();
    const generationSettings = Object.fromEntries(generationFields.map(key => [key, $(key).value]));
    commitState(model.edit(deck, { generationSettings }), "Generation settings updated.");
  });
  $("generate-deck").addEventListener("click", async () => {
    if (!generator?.context(generationInput()) || $("generate-deck").disabled || $("generation-controls").hidden || generationJob || loading) return;
    cancelDiscovery("Discovery cancelled while generating a deck.");
    const snapshot = deck;
    const job = { controller: new AbortController(), snapshot, analytics:generationProperties(snapshot), analyticsFinished:false };
    generationJob = job; syncGeneration();
    window.ManaScoutAnalytics?.track("deck_generation_start",{...job.analytics,bracket_selected:Number($("generation-bracket").value)});
    const active = () => generationJob === job && !job.controller.signal.aborted && deck === snapshot;
    try {
      const replaces = generator.needsConfirmation(generationInput());
      if (replaces) {
        const confirmed = await confirmAction("Generate a new deck around this card?", "Existing manual/generated contents will be replaced. The selected printing and finish, and assigned commanders, are preserved. A recovery snapshot will be kept before replacement. You can also download a JSON backup here.", "Generate");
        if (!active()) return;
        if (!confirmed) { cancelGeneration(); return; }
      }
      if ($("generation-budget").value === "custom" && !$("generation-custom-budget").value.trim()) throw Error("Enter a custom GBP budget, or choose No limit.");
      const result = await generator.generate(generationInput(), {
        bracket: $("generation-bracket").value, budget: $("generation-budget").value === "custom" ? $("generation-custom-budget").value : $("generation-budget").value,
        strategy: $("generation-strategy").value,
        secondaryStyle: $("generation-secondary").value, tertiaryStyle: $("generation-tertiary").value,
        priorities: Object.fromEntries(["ramp","draw","removal","wipes","protection","tutors","combo","adherence"].map(k=>[k,$("generation-"+k).value])), curve: $("generation-curve").value, randomness: $("generation-randomness").value
      }, { client, signal: job.controller.signal, progress: text => { if (active()) $("generation-status").textContent = text; } });
      if (!active()) return;
      // A recoverable snapshot must precede destructive replacement; failure preserves the deck.
      if (replaces) {
        if (savePromise) await savePromise;
        if (!active()) return;
        store.checkpoint(snapshot, savedToken);
      }
      if (!active()) return;
      generationJob = null;
      commitState(result.deck, result.note);
      current = deck.cards[deck.selection.printingId]; currentFinish = deck.selection.finish;
      renderCard(current, currentFinish);
      $("generation-status").textContent = result.note;
      closePreview(); activatePanel("deck");
      finishGeneration(job,"success");
    } catch (error) {
      finishGeneration(job,error.name==="AbortError"?"cancelled":"failure");
      if (generationJob === job && error.name !== "AbortError") {
        const note = `Generation unavailable${error.stage ? " at " + error.stage : ""}: ${error.message} Existing deck and selection preserved. Retry Generate Deck or Recheck current card data.`;
        $("generation-status").textContent = note; message(note);
      }
    } finally { if(!job.analyticsFinished)finishGeneration(job,"cancelled");if (generationJob === job) generationJob = null; syncGeneration(); }
  });
  window.addEventListener("pagehide", () => { printingSelector?.cancel(); appearanceControls?.cancel(); cancelGeneration(); });
  async function refreshDeckData() {
    if (refreshing || !Object.keys(deck.cards).length) return;
    const snapshot=deck, deckId = deck.id;
    cancelGeneration("Generation cancelled while current card data is rechecked.");
    refreshing = true; syncGeneration(); $("refresh-card-data").disabled = true; $("data-check-status").textContent = "Checking current card data…";
    try {
      const fresh = await client.refresh(Object.values(deck.cards));
      if (deck !== snapshot) { if(deck.id===deckId)$("data-check-status").textContent="Deck changed while rechecking. Your newer edits are preserved; recheck again when ready."; return; }
      const missing=Object.values(snapshot.cards).filter(card=>!fresh.some(record=>record.id===card.id));
      const retained=fresh.filter(card=>client.commanderState?.(card)?.cardRefreshError).length;
      const missingRetained=missing.filter(card=>client.isVerified(card)).length;
      commitState(model.replaceRecords(deck, fresh));
      const checkedDeck=deck;
      for (const commander of commanderCards()) if (!rules.background(commander) && client.isVerified(commander)) await checkCommander(commander, { refresh: true });
      if (deck !== checkedDeck) return;
      $("data-check-status").textContent = `${fresh.length-retained} printing records rechecked.${retained+missingRetained ? ` ${retained+missingRetained} previously verified record(s) retained because refresh data was incomplete; retry the recheck.` : ""}${missing.length>missingRetained ? ` ${missing.length-missingRetained} printing record(s) remain unavailable; recheck or choose another printing.` : ""} Any missing records or unsupported configurations remain flagged.`;
      if (current && deck.cards[current.id]) renderCard(deck.cards[current.id], currentFinish);
    } catch (error) { if (deck.id === deckId) $("data-check-status").textContent = error.message + (Object.values(deck.cards).every(card=>client.isVerified(card)) ? " Previously verified records are preserved until their normal expiry. Retry Recheck current card data." : " Cached entries are preserved; some records still need current verification. Retry Recheck current card data."); }
    finally { refreshing = false; $("refresh-card-data").disabled = false; renderStatistics(); renderPreviewActions(); }
  }
  $("refresh-card-data").addEventListener("click", refreshDeckData);
  setInterval(() => { renderStatistics(); renderPreviewActions(); }, 60000);
  function setSaveStatus(short, detail = "") {
    $("deck-state").textContent = short;
    $("deck-state").dataset.state = short === "Saved locally" ? "saved" : dirty ? "unsaved" : "memory";
    $("save-status-message").textContent = detail || short;
    $("preview-save-status").textContent = detail || short;
  }
  function renderLibrary() {
    const chosenRecovery = $("recovery-versions").value;
    let rows = [];
    try { const library = store.list(); rows = library.decks; if (library.issues.length) $("save-status-message").textContent += ` ${library.issues.length} damaged/unsupported saved records were preserved; check recovery versions or restore a JSON backup.`; }
    catch { /* The current in-memory draft remains usable and visible in the selector. */ }
    const options = rows.map(record => { const option = view.node("option", "", `${record.deck.name} · ${model.count(record.deck)} cards · ${new Date(record.savedAt).toLocaleString()}`); option.value = record.deck.id; return option; });
    if (!rows.some(record => record.deck.id === deck.id)) { const option = view.node("option", "", `${deck.name} · unsaved draft`); option.value = deck.id; options.unshift(option); }
    $("saved-decks").replaceChildren(...options); $("saved-decks").value = deck.id;
    $("delete-deck").disabled = !savedToken; $("reload-deck").disabled = !savedToken;
    try { recoveryRows = store.versions().map(record => ({ id: record.deck.id, token: record.token, name: record.deck.name, savedAt: record.savedAt, kind: record.kind })); } catch { recoveryRows = []; }
    const placeholder = view.node("option", "", "Choose a version"); placeholder.value = "";
    $("recovery-versions").replaceChildren(placeholder, ...recoveryRows.map(record => { const option = view.node("option", "", `${record.name} · ${new Date(record.savedAt).toLocaleString()}${record.kind === "recovery" ? " · recovery checkpoint" : ""}`); option.value = `${record.id}.${record.token}`; return option; }));
    if (recoveryRows.some(record => `${record.id}.${record.token}` === chosenRecovery)) $("recovery-versions").value = chosenRecovery;
    updateRecoveryButtons();
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    if (storagePaused) { setSaveStatus("Save paused", lastSaveError); return; }
    setSaveStatus("Unsaved changes", "Unsaved changes. Autosave will run when edits pause; drafts are local to this browser.");
    saveTimer = setTimeout(() => saveNow(false), 800);
  }
  async function locked(operation) { return window.navigator?.locks?.request ? window.navigator.locks.request("manascout-deckstudio-v1", operation) : operation(); }
  async function saveNow(manual = true) {
    clearTimeout(saveTimer);
    if (savePromise) { const success = await savePromise; if (!success) return false; return dirty ? saveNow(manual) : true; }
    if (storagePaused && !manual) return false;
    const snapshot = deck, expectedToken = savedToken;
    setSaveStatus("Saving…", "Saving this draft in this browser…"); $("save-deck").disabled = true;
    const task = (async () => {
      try {
        const result = await locked(() => store.save(snapshot, { expectedToken }));
        if (deck.id === snapshot.id) {
          savedToken = result.token; storagePaused = false; lastSaveError = ""; dirty = deck.revision !== snapshot.revision;
          setSaveStatus(dirty ? "Unsaved changes" : "Saved locally", result.warning || "Saved in this browser only. Download JSON backups to keep a copy elsewhere.");
          renderLibrary(); if (dirty) scheduleSave();
        }
        return true;
      } catch (error) {
        if (deck.id === snapshot.id) { dirty = true; storagePaused = true; lastSaveError = error.message; setSaveStatus(error.code === "conflict" ? "Save conflict" : "Save failed", error.message); renderLibrary(); }
        return false;
      } finally { $("save-deck").disabled = false; }
    })();
    savePromise = task;
    const success = await task; if (savePromise === task) savePromise = null;
    return success && manual && dirty && deck.id === snapshot.id ? saveNow(true) : success;
  }
  function downloadBackup() {
    try {
      const blob = new Blob([persistence.encodeBackup(deck)], { type: "application/json" });
      const href = URL.createObjectURL(blob), anchor = view.node("a");
      anchor.href = href; anchor.download = `${deck.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "manascout-deck"}.json`;
      document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(href), 1000);
      window.ManaScoutAnalytics?.track("deck_export",{export_format:"json",deck_format:deck.format,method:"download"});
      message("JSON backup prepared. Keep the downloaded file somewhere safe; browser drafts do not sync across devices.");
    } catch (error) { message(`Backup could not be downloaded: ${error.message}`); }
  }
  const confirmDialog = $("draft-confirm");
  let pendingConfirm = null, confirmTrigger = null;
  function confirmAction(title, text, accept) {
    if (pendingConfirm) return Promise.resolve(false);
    if (typeof confirmDialog.showModal !== "function") return Promise.resolve(window.confirm(`${title}\n\n${text}`));
    $("draft-confirm-title").textContent = title; $("draft-confirm-message").textContent = text; $("draft-confirm-accept").textContent = accept;
    confirmTrigger = document.activeElement;
    return new Promise(resolve => { pendingConfirm = resolve; confirmDialog.showModal(); });
  }
  function resolveConfirm(value) { const resolve = pendingConfirm; pendingConfirm = null; confirmDialog.close(); resolve?.(value); }
  $("draft-confirm-cancel").addEventListener("click", () => resolveConfirm(false));
  $("draft-confirm-accept").addEventListener("click", () => resolveConfirm(true));
  $("draft-confirm-backup").addEventListener("click", downloadBackup);
  confirmDialog.addEventListener("cancel", () => { pendingConfirm?.(false); pendingConfirm = null; });
  confirmDialog.addEventListener("close", () => { pendingConfirm?.(false); pendingConfirm = null; if (confirmTrigger?.isConnected) confirmTrigger.focus({ preventScroll: true }); });
  async function canLeaveDraft() {
    if (savePromise) await savePromise;
    if (!dirty) return true;
    if (await saveNow(false)) return true;
    const leave = await confirmAction("Leave unsaved changes?", "This draft could not be saved. Download a JSON backup before continuing, or keep editing. Continuing will replace the working view without saving these edits.", "Continue without saving");
    if (leave) { try { store.checkpoint(deck, savedToken); } catch { /* Explicitly confirmed leaving; the download action was offered. */ } }
    return leave;
  }
  function activateDraft(record, note = "", markDirty = false) {
    printingSelector?.cancel(); appearanceControls?.cancel("Appearance preview cancelled while switching drafts.");
    cancelGeneration("Generation cancelled because the active draft changed.");
    cancelDiscovery("Discovery cancelled because the active draft changed.");
    clearTimeout(saveTimer);
    delete $("generation-strategy").dataset.deck;
    delete $("generation-strategy").dataset.identity;
    for (const key of ["strategy","secondary","tertiary"]) delete $("generation-"+key).dataset.choices;
    deck = record.deck; savedToken = record.token || null; dirty = !!record.dirty || markDirty; storagePaused = false; lastSaveError = "";
    if (record.recovered) { deck = { ...deck, id: model.newId(), revision: 0 }; savedToken = null; dirty = true; note = "Recovered a previous snapshot as a new draft. The damaged original was left untouched."; }
    current = null; currentFinish = ""; closePreview();
    $("inspiration").hidden = true; $("discover-selection").hidden = true; $("deck-name").value = deck.name;
    $("selection-status").textContent = "No printing selected. Search a card or inspect an entry.";
    renderDeck();
    if (deck.selection && deck.cards[deck.selection.printingId]) renderCard(deck.cards[deck.selection.printingId], deck.selection.finish);
    setSaveStatus(dirty ? "Unsaved changes" : savedToken ? "Saved locally" : "Not saved", note || (savedToken ? "Restored a local draft. Current legality must be rechecked; drafts do not sync across devices." : "Your new draft has not been saved yet."));
    renderLibrary(); if (dirty) scheduleSave();
  }
  $("save-deck").addEventListener("click", () => saveNow(true));
  $("saved-decks").addEventListener("change", async () => {
    const id = $("saved-decks").value;
    if (id === deck.id) return;
    if (!(await canLeaveDraft())) { $("saved-decks").value = deck.id; return; }
    try { activateDraft(store.load(id)); try { store.active(deck.id); } catch { setSaveStatus("Loaded locally", "The draft loaded, but the last-opened selection could not be saved."); } refreshDeckData(); }
    catch (error) { message(error.message); renderLibrary(); }
  });
  $("new-deck").addEventListener("click", async () => {
    if (!(await canLeaveDraft())) return;
    activateDraft({ deck: model.createDeck(), token: null, dirty: false }); activatePanel("deck");
  });
  $("save-copy").addEventListener("click", async () => {
    if (savePromise) await savePromise;
    const copy = { ...deck, id: model.newId(), name: `${deck.name.slice(0, 73)} (copy)`, revision: 0, updatedAt: Date.now() };
    activateDraft({ deck: copy, token: null, dirty: true }, "This copy has a new identity; the existing saved deck is unchanged."); await saveNow(true);
  });
  $("reload-deck").addEventListener("click", async () => {
    const id = deck.id;
    if (dirty && !(await confirmAction("Reload the saved version?", "Unsaved edits will leave the working view. Download a backup first to keep them. The saved deck will not be overwritten.", "Reload saved version"))) return;
    let checkpoint;
    if (dirty) { try { checkpoint = store.checkpoint(deck, savedToken); } catch { /* Explicit confirmation and the download option remain the fallback. */ } }
    try { const record = store.load(id, { includeJournal: false }); if (checkpoint) store.discardJournal(id, checkpoint.token); activateDraft(record); refreshDeckData(); } catch (error) { message(error.message); }
  });
  $("delete-deck").addEventListener("click", async () => {
    if (!savedToken) return;
    const id = deck.id;
    if (!(await confirmAction("Delete this saved deck?", `Delete “${deck.name}” from Saved decks and discard its unsaved edits? Recent snapshots remain in recovery until their backups are explicitly erased.`, "Delete deck"))) return;
    if (deck.id !== id) return;
    try {
      await locked(() => store.remove(id, savedToken));
      const next = store.list().decks[0]; activateDraft(next || { deck: model.createDeck(), token: null });
      if (next) { try { store.active(deck.id); } catch {} refreshDeckData(); }
      message("Deck deleted from Saved decks. Recovery snapshots are still available.");
    } catch (error) { message(error.message); }
  });
  $("download-backup").addEventListener("click", downloadBackup);
  $("restore-backup").addEventListener("click", () => $("backup-file").click());
  $("backup-file").addEventListener("change", async () => {
    const file = $("backup-file").files?.[0]; if (!file) return;
    try {
      if (file.size > persistence.maxBytes) throw Error("Backup files must be JSON under 20 MB.");
      const imported = persistence.decodeBackup(await file.text());
      if (!(await canLeaveDraft())) return;
      imported.name = `${imported.name.slice(0, 69)} (restored)`;
      activateDraft({ deck: imported, token: null, dirty: true }, "Backup restored as a separate draft. Current legality is unverified until rechecked.");
      await saveNow(true); refreshDeckData();
      window.ManaScoutAnalytics?.track("deck_import_complete",{import_format:"json",deck_format:imported.format});
    } catch (error) { message(error.message); }
    finally { $("backup-file").value = ""; }
  });
  function updateRecoveryButtons() {
    const record = recoveryRows.find(r => `${r.id}.${r.token}` === $("recovery-versions").value);
    $("recover-version").disabled = !record;
    try { $("erase-recovery").disabled = !record || store.isSaved(record.id) || record.id === deck.id; } catch { $("erase-recovery").disabled = true; }
  }
  $("recovery-versions").addEventListener("change", updateRecoveryButtons);
  $("recover-version").addEventListener("click", async () => {
    const record = recoveryRows.find(r => `${r.id}.${r.token}` === $("recovery-versions").value);
    if (!record || !(await canLeaveDraft())) return;
    try { const recovered = store.restoreVersion(record.id, record.token); recovered.name = `${recovered.name.slice(0, 68)} (recovered)`; activateDraft({ deck: recovered, token: null, dirty: true }, "Recovery version opened as a new draft; the existing saved deck was not replaced."); await saveNow(true); refreshDeckData(); }
    catch (error) { message(error.message); }
  });
  $("erase-recovery").addEventListener("click", async () => {
    const record = recoveryRows.find(r => `${r.id}.${r.token}` === $("recovery-versions").value);
    if (!record || record.id === deck.id) return;
    if (!(await confirmAction("Permanently erase recovery copies?", `Erase all local recovery snapshots for the deleted deck “${record.name}”? This cannot be undone. Download any needed backup before continuing.`, "Erase recovery copies"))) return;
    try { await locked(() => store.purgeDeleted(record.id)); renderLibrary(); message("Recovery copies for the deleted deck were erased."); } catch (error) { message(error.message); }
  });
  window.addEventListener("storage", event => {
    if (event.key !== null && event.key !== store.pointerKey(deck.id)) return;
    try { const latest = event.newValue ? JSON.parse(event.newValue).token : null; if (latest === savedToken) return; } catch { /* A damaged external write is also a conflict. */ }
    cancelGeneration("Generation cancelled because this draft changed in another tab.");
    clearTimeout(saveTimer); dirty = true; storagePaused = true;
    lastSaveError = "This draft changed or was deleted in another tab. Your working version is preserved. Save a copy or explicitly reload; autosave is paused to prevent an overwrite.";
    setSaveStatus("Save conflict", lastSaveError); renderLibrary();
  });
  function checkpointIfNeeded() {
    if (!dirty) return;
    const signature = `${deck.id}:${deck.revision}:${savedToken}`;
    if (lastCheckpoint === signature) return;
    try { store.checkpoint(deck, savedToken); lastCheckpoint = signature; } catch { /* Storage failure warnings and the unload guard remain active. */ }
  }
  window.addEventListener("pagehide", checkpointIfNeeded);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { checkpointIfNeeded(); if (dirty && !storagePaused) saveNow(false); } });
  window.addEventListener("beforeunload", event => { if (dirty) { event.preventDefault(); event.returnValue = ""; checkpointIfNeeded(); } });

  window.ManaScoutDeckInteroperabilityControls?.create({
    client, getDeck:()=>deck, onJSON:downloadBackup, onRestore:()=>$("backup-file").click(),
    beforeOpen(){printingSelector?.cancel();appearanceControls?.cancel("Import/export opened.");cancelGeneration("Generation cancelled while opening import/export.");cancelDiscovery("Discovery cancelled while opening import/export.");},
    async onImport(next, original, isActive){
      if(`${deck.id}:${deck.revision}`!==original)return false;
      if(!(await canLeaveDraft()))return false;
      if(`${deck.id}:${deck.revision}`!==original||!isActive())return false;
      activateDraft({deck:next,token:null,dirty:true},"Imported as a new draft. Existing saved decks are retained; generic printing/finish choices remain unspecified in portable exports.");
      activatePanel("deck",false);await saveNow(true);return true;
    }
  });

  try { selection = data.parseSelection(window.location.search); }
  catch (error) { showError(error); }
  let restoredAtStartup = false;
  try {
    const active = store.loadActive();
    if (active) { activateDraft(active); restoredAtStartup = true; if (!selection) refreshDeckData(); }
    else { renderDeck(); renderLibrary(); }
  } catch (error) { renderDeck(); setSaveStatus("Memory only", error.message); renderLibrary(); }
  if (selection) loadSelection().finally(() => { if (restoredAtStartup && Object.values(deck.cards).some(card => !client.isVerified(card))) refreshDeckData(); });
})();
