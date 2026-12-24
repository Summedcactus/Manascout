/* Guided identification. Catalogue results and observations have separate lifecycles. */
(() => {
  "use strict";
  const model = window.ManaScoutIdentifier;
  const ui = model.printing;
  const urls = window.ManaScoutURLState;
  const catalogue = window.ManaScoutIdentifierCatalogue.createCatalogue();
  const foilArticles = JSON.parse(document.getElementById("identifier-foil-guides").textContent);
  const notes = JSON.parse(document.getElementById("identifier-printing-notes").textContent);
  const $ = id => document.getElementById("identifier-" + id);
  const fields = {
    art: ["Which artwork is on your card?", "Check the illustration first. Different printings can share the same picture."],
    set: ["Which set is shown?", "On modern cards the short set code sits beside the collector number."],
    number: ["What is the collector number?", "Read the lower edge. Keep any letter or star. Older editions can have a catalogue number that never appears on the card."],
    catalogue: ["Catalogue number", ""],
    serial: ["Can you see a serial-number panel?", "Look for an individual number such as 042/250 on the face. This is separate from the collector number."],
    foil: ["How does the card look under one light?", "Tilt it gently and watch the whole face. A sleeve can reflect the lamp. If you cannot distinguish the surface, keep the finish open."],
    border: ["What colour is the front border?", "Look at the edge around the whole front rather than the rules box."],
    back: ["What does the back look like?", "Check for a gold border or Collectors’ Edition mark. Compare the entire back."],
    corner: ["What shape are the corners?", "Alpha corners have a broader curve than Beta and Unlimited. Check all corners. Wear or trimming can change their appearance."],
    language: ["What language is printed on the card?", "Compare the rules text or the language code beside the collector number."],
    style: ["How does the artwork meet the frame?", "A borderless print reaches the edge. Extended art grows sideways inside a frame. Choose Unsure for an unfamiliar frame."],
    promo: ["Is there a known promo marking or release?", "Look for a dated stamp or a release mark you recognise. Leave this open if the marking is unclear."],
    artist: ["Whose name is on the art credit?", "Find the artist credit near the bottom edge. The same artist can paint more than one version."],
    nameplate: ["What name appears on the card?", "Some editions use a different visible title for the same gameplay card."],
    side: ["Is one face printed with another card?", "Check both sides for card text. An ordinary Magic back is one playable face."]
  };
  const labels = {
    foil: { foil: "Reflective foil", nonfoil: "Nonfoil / matte print", etched: "Foil etched" },
    corner: { broad: "Broad rounded corners", tight: "Tighter rounded corners", square: "Square corners" },
    back: { standard: "Standard Magic back", collectors: "Collectors’ Edition mark or gold border" },
    style: { borderless: "Borderless", extendedart: "Extended art", showcase: "Recognisable showcase frame", other: "Another frame" },
    border: { black: "Black border", white: "White border", gold: "Gold border", silver: "Silver border", borderless: "Borderless" },
    side: { one: "One card face", two: "Two card faces" },
    serial: { yes: "Yes, a serial panel", no: "No serial panel" },
    promo: { yes: "Yes, a promo", no: "Regular release" }
  };
  const skipLabels = { unsure: "Unsure", unseen: "Not visible", inapplicable: "Not applicable" };
  const stateCache = new Map();
  let session = null;
  let loaded = null;
  let loadRequest = null;
  let activeKey = "";
  let lastUrl = "";
  let altClue = "";
  let resultsLimit = 4;
  let optionsLimit = 4;
  let nameTimer = null;
  let nameRequest = null;

  function element(tag, content = "", attrs = {}) {
    const el = document.createElement(tag);
    el.textContent = content;
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  }
  const button = (text, action, attrs) => element("button", text, { type: "button", "data-action": action, ...attrs });
  const link = (text, href, attrs) => element("a", text, { href, ...attrs });
  const origin = location.origin;
  const recordTitle = item => ui.printing(item.card);
  const shortPrinting = item => ui.setCode(item.record.set) + " #" + item.record.collectorNumber;
  const language = code => code === "qya" ? "Quenya" : ui.language(code);
  const emptySession = values => ({ query: "", set: "", number: "", answers: [], selections: {}, compared: [], ...values });

  function nameOf(key, value, item) {
    if (Object.hasOwn(skipLabels, value)) return skipLabels[value];
    if (key === "language") return language(value);
    if (key === "set") return item ? item.card.set_name || value.toUpperCase() : value.toUpperCase();
    if (key === "art") return item ? artworkCredit(item) : "Selected illustration";
    if (key === "number" || key === "catalogue") return "#" + (item?.record.collectorNumber || value);
    return labels[key]?.[value] || value;
  }

  function artworkCredit(item) {
    const artists = [item.record.illustration.artist, ...item.record.faces.map(face => face.illustration.artist)].filter(Boolean);
    return [...new Set(artists)].join(" / ") || "Artist unavailable";
  }

  function picture(item, large = false) {
    const frame = element("div", "", { class: "identifier-stills" });
    const { card, record } = item;
    const faces = card.card_faces?.length > 1 && card.card_faces.some(face => face.image_uris)
      ? card.card_faces : [card];
    for (const [index, face] of faces.entries()) {
      const image = ui.imageUrl(large ? face.image_uris?.normal : face.image_uris?.small || face.image_uris?.normal);
      const name = face.name || record.name;
      const alt = recordTitle(item) + " · " + name + (faces.length > 1 ? " · Face " + (index + 1) : "");
      const box = element("div", "", { class: "identifier-image" });
      const fallback = element("span", "Artwork unavailable", { class: "identifier-picture-fallback" });
      if (image) {
        const img = element("img", "", { alt, width: "146", height: "204", loading: "lazy", decoding: "async" });
        fallback.hidden = true;
        img.addEventListener("error", () => { img.hidden = true; fallback.hidden = false; }, { once: true });
        img.src = image;
        box.append(img);
        const finish = selected(item);
        if (finish) ui.enhance(img, card, finish, { compact: !large });
      }
      box.append(fallback);
      frame.append(box);
    }
    return frame;
  }

  function zoom(item, trigger) {
    const dialog = $("zoom");
    $("zoom-title").textContent = recordTitle(item);
    $("zoom-art").replaceChildren(picture(item, true), element("p", artworkCredit(item)));
    dialog.showModal();
    dialog.addEventListener("close", () => { if (trigger.isConnected) trigger.focus(); }, { once: true });
  }

  function focusWork() {
    const target = !$("question").hidden ? $("question-title") : $("result-title");
    target.focus();
  }

  function commit(next, replace = false) {
    const target = model.sessionUrl(origin, next);
    if (target.href !== location.href) history[replace ? "replaceState" : "pushState"](null, "", target);
    lastUrl = location.href;
    session = next;
    stampRobots();
  }

  function sessionKey(params) {
    return params.query ? "name:" + params.query : "exact:" + params.set + ":" + params.number;
  }

  function remember(key, state) {
    stateCache.delete(key);
    stateCache.set(key, state);
    if (stateCache.size > 4) stateCache.delete(stateCache.keys().next().value);
  }

  function stopSuggestions() {
    clearTimeout(nameTimer);
    nameRequest?.abort();
    $("names").replaceChildren();
  }

  function showError(error) {
    $("pending").hidden = true;
    $("work").hidden = true;
    $("error").hidden = false;
    $("error-text").textContent = error?.status === 404 ? "No paper card matched those details. Check the name, set code or collector number."
      : error?.status === 429 ? "The catalogue is busy. Your answers are still in the link. Wait a moment before retrying."
      : "The printing catalogue is unavailable. You can retry or use the identification advice below.";
    $("error-text").focus();
  }

  async function open(params, focus = false, retry = false) {
    stopSuggestions();
    const key = params && sessionKey(params);
    if (key === activeKey && loaded && !retry) {
      render();
      if (focus) focusWork();
      return;
    }
    loadRequest?.abort();
    activeKey = key;
    loaded = null;
    altClue = "";
    resultsLimit = 4;
    optionsLimit = 4;
    $("pending").hidden = true;
    $("work").hidden = true;
    $("error").hidden = true;
    if (!params) {
      $("name").value = "";
      $("set").value = "";
      $("number").value = "";
      return;
    }
    $("name").value = params.query;
    $("set").value = params.set || "";
    $("number").value = params.number || "";
    const cached = stateCache.get(key);
    if (cached && !retry) {
      loaded = cached;
      render();
      if (focus) focusWork();
      return;
    }
    if (params.set) $("by-number").open = true;
    const request = new AbortController();
    loadRequest = request;
    $("pending").hidden = false;
    try {
      const state = await catalogue.begin(params, request.signal);
      if (request.signal.aborted || loadRequest !== request) return;
      loaded = state;
      remember(key, state);
      render();
      if (focus) focusWork();
    } catch (error) {
      if (!request.signal.aborted && loadRequest === request) showError(error);
    } finally {
      if (loadRequest === request) $("pending").hidden = true;
    }
  }

  async function loadMore() {
    if (!loaded?.next || $("more-pages").disabled) return;
    loadRequest?.abort();
    const request = new AbortController();
    loadRequest = request;
    $("more-pages").disabled = true;
    $("more-pages").textContent = "Loading printings…";
    try {
      const state = await catalogue.more(loaded, request.signal);
      if (request.signal.aborted || loadRequest !== request) return;
      loaded = state;
      remember(activeKey, state);
      render();
      if ($("more-pages").hidden) focusWork();
    } catch (error) {
      if (!request.signal.aborted && loadRequest === request) {
        loaded = { ...loaded, error };
        render();
      }
    } finally {
      if (loadRequest === request) $("more-pages").disabled = false;
    }
  }

  function stampRobots() {
    document.querySelector('meta[name="robots"]').content = location.search ? "noindex,follow" : "index,follow,max-image-preview:large";
  }

  function restore() {
    if (lastUrl === location.href) return;
    lastUrl = location.href;
    stampRobots();
    const { session: next, error } = model.fromHash(location.hash);
    session = next || null;
    void open(session);
    $("state-notice").hidden = !error;
  }

  function renderAnswers(items) {
    const container = $("answer-items");
    container.replaceChildren();
    for (const { key, value } of session.answers) {
      const sample = items.find(item => model.classify(item, { key, value }) === "match");
      const title = fields[key][0].replace(/\?$/, "");
      const row = element("li");
      row.append(element("span", title + " · " + nameOf(key, value, sample)));
      row.append(button("Change", "change", { "data-key": key, "aria-label": "Change " + title.toLowerCase() }));
      container.append(row);
    }
    $("answers").hidden = !session.answers.length;
    $("answer-back").hidden = !session.answers.length;
  }

  function showFoilHelp(items, container) {
    const entries = new Map();
    const observed = session.answers.find(answer => answer.key === "foil");
    for (const item of items) {
      const finishes = model.printing.available(item.card);
      for (const finish of finishes.filter(value => !observed || !["nonfoil", "foil", "etched"].includes(observed.value) || value === observed.value)) {
        const material = ui.material(item.card, finish);
        if (!entries.has(material.token || material.profile)) entries.set(material.token || material.profile, { item, finish, material });
      }
    }
    if (!entries.size) return;
    const section = element("details", "", { class: "identifier-foil-help" });
    section.append(element("summary", "See finish examples and identification advice"));
    section.append(element("p", "The Foil Lab uses digital lighting. Inspect the physical card under one lamp and confirm the edition and finish separately."));
    for (const { item, finish, material } of entries.values()) {
      const row = element("p", material.label + " · " + recordTitle(item) + " ");
      const lab = ui.labDestination(material);
      const article = foilArticles[material.token === "etched" ? "etched" : material.token || material.profile];
      if (lab) row.append(link(lab.comparison ? "Open Foil Lab comparison" : "Read the Foil Lab notes", lab.href));
      if (article) row.append(document.createTextNode(lab ? " · " : ""), link("Read about " + material.label, article));
      if (material.notice) row.append(element("small", material.notice));
      section.append(row);
    }
    container.append(section);
  }

  function renderQuestion(outcome) {
    const question = outcome.questions.find(q => q.key === altClue) || outcome.questions[0];
    $("question").hidden = !question;
    if (!question) return;
    const { key, options } = question;
    $("question-title").textContent = fields[key][0];
    $("question-copy").textContent = fields[key][1];
    $("number-answer").hidden = key !== "number";
    $("clue").replaceChildren(element("option", "Choose another clue", { value: "" }),
      ...outcome.questions.filter(item => item.key !== key).map(item => element("option", fields[item.key][0], { value: item.key })));
    $("clue-row").hidden = outcome.questions.length < 2;
    const optionsList = $("options");
    optionsList.classList.toggle("identifier-options-art", key === "art");
    optionsList.replaceChildren();
    const ordered = key === "number" ? [...options].sort((a, b) => model.compareNumber(a.value, b.value))
      : [...options].sort((a, b) => b.count - a.count);
    for (const { value, count, example } of ordered.slice(0, optionsLimit)) {
      const title = nameOf(key, value, example);
      const choice = button(key === "art" ? shortPrinting(example) : title, "answer", { "data-key": key, "data-value": value });
      choice.append(element("small", count + (count === 1 ? " printing" : " printings")));
      if (key === "art") {
        const box = element("div", "", { class: "identifier-art-choice" });
        choice.prepend(picture(example), element("strong", title));
        choice.setAttribute("aria-label", "Choose artwork by " + title + " shown on " + recordTitle(example));
        const view = button("Enlarge artwork", "zoom", { "data-id": example.record.id,
          "aria-label": "Enlarge artwork for " + recordTitle(example) });
        box.append(choice, view);
        optionsList.append(box);
      } else optionsList.append(choice);
    }
    $("options-more").hidden = options.length <= optionsLimit;
    $("skip").replaceChildren(...Object.entries(skipLabels).map(([value, label]) =>
      button(label, "answer", { "data-key": key, "data-value": value })));
    $("question-help").replaceChildren();
    if (key === "foil") showFoilHelp(outcome.remaining, $("question-help"));
    if (["border", "back", "corner"].includes(key) && outcome.remaining.some(item => item.old)) {
      $("question-help").append(link("See the early-edition border and corner diagram", "/card/black-lotus/#black-lotus-identity-heading"));
    }
  }

  function selected(item) {
    const observed = session.answers.find(answer => answer.key === "foil")?.value;
    if (item.record.finishes.includes(observed)) return observed;
    const finish = session.selections[item.record.id];
    return item.record.finishes.includes(finish) ? finish : "";
  }

  function finishControl(item, selection) {
    const id = item.record.id;
    const wrapper = element("label", "Physical finish ");
    const chooser = element("select", "", { "data-finish-for": id, "aria-label": "Physical finish for " + recordTitle(item) });
    chooser.append(element("option", "Choose a finish", { value: "" }));
    for (const finish of item.record.finishes) chooser.append(element("option", ui.material(item.card, finish).label, { value: finish }));
    chooser.value = selection;
    chooser.disabled = !item.record.finishes.length || session.answers.some(answer => answer.key === "foil" && answer.value === selection);
    wrapper.append(chooser);
    return wrapper;
  }

  function showResult(item, unique) {
    const { card, record } = item;
    const selection = selected(item);
    const article = element("article", "", { class: "identifier-record", "data-printing-id": record.id });
    const art = element("div", "", { class: "identifier-record-art" });
    art.append(picture(item), button("Enlarge artwork", "zoom", { "data-id": record.id, "aria-label": "Enlarge artwork for " + recordTitle(item) }));
    const facts = element("div", "", { class: "identifier-record-copy" });
    facts.append(element("h3", unique ? record.name : recordTitle(item)));
    if (unique) facts.append(element("p", recordTitle(item)));
    if (record.flavourName || record.printedName && record.printedName !== record.name) {
      const title = record.printedName || record.flavourName;
      const label = record.language === "qya" && /[\uE000-\uF8FF]/u.test(title) ? "Tengwar lettering" : title;
      facts.append(element("p", "Printed title · " + label));
    }
    facts.append(element("p", artworkCredit(item) + " · Catalogue language " + language(record.language)));
    const features = [...new Set([ui.frame(card), ...ui.treatments(card)])];
    if (features.length) facts.append(element("p", features.join(" · ")));
    if (item.old) facts.append(element("p", "Catalogue number. This edition does not print it on the card."));
    const finishes = record.finishes.map(finish => ui.material(card, finish).label);
    facts.append(element("p", finishes.length ? "Listed finishes · " + finishes.join(" · ") : "Catalogue finish unavailable."));
    const confirmed = item.findings.filter(answer => answer.relation === "match");
    const unresolved = item.findings.filter(answer => answer.relation === "unknown" || answer.relation === "not-applicable");
    if (confirmed.length) facts.append(element("p", "Matches · " + confirmed.map(answer => nameOf(answer.key, answer.value, item)).join(" · ")));
    if (unresolved.length) facts.append(element("p", "Still open · " + unresolved.map(answer => fields[answer.key][0].replace(/\?$/, "")).join(" · ")));
    if (card.game_changer === true) facts.append(element("p", "Commander Game Changer · check the table’s bracket."));
    if (card.legalities?.commander && card.legalities.commander !== "legal") {
      facts.append(element("p", card.legalities.commander === "banned" ? "Banned in Commander." : "This card is not listed as legal in Commander."));
    }
    facts.append(finishControl(item, selection));
    const note = notes[record.id];
    if (note) {
      const context = element("p", note.note + " ");
      context.append(link("Read the evidence", note.source));
      facts.append(context);
    }
    const actions = element("div", "", { class: "identifier-actions" });
    const guide = urls.guidePath(record.name);
    if (selection) {
      const exact = urls.inspectionUrl(origin, card, selection);
      actions.append(link("Inspect this printing", exact.href), link("Open in Deck Studio", model.deckUrl(origin, item, selection).href));
      if (record.oracleId) {
        const isSelected = session.compared.includes(record.id);
        actions.append(button(isSelected ? "Remove from comparison" : "Select to compare", "compare", { "data-id": record.id, "aria-pressed": isSelected }));
      }
      const price = element("span", "");
      ui.bindPrice(price, card, selection);
      const line = element("p", ui.material(card, selection).label + " · ");
      line.append(price, " · Scryfall reference. Source price timestamp unavailable.");
      facts.append(line);
    } else facts.append(element("small", "Choose a physical finish to inspect, compare or open in Deck Studio."));
    if (guide) actions.append(link("Read the " + record.name + " guide", guide));
    facts.append(actions);
    if (unique || selection) showFoilHelp([item], facts);
    article.append(art, facts);
    return article;
  }

  function renderResults(outcome, complete) {
    const { remaining, excluded, verified } = outcome;
    const title = $("result-title");
    title.textContent = !remaining.length ? "No candidates match these observations"
      : verified ? "One catalogue match" : remaining.length === 1 ? "One possible printing" : "Possible printings";
    $("result-copy").textContent = !remaining.length ? "Change an earlier answer, or leave the clue open."
      : matchedMessage(remaining.length, verified, complete);
    $("recovery").hidden = remaining.length !== 0;
    $("results").replaceChildren(...remaining.slice(0, resultsLimit).map(item => showResult(item, remaining.length === 1)));
    ui.watchPrices?.($("results"), remaining.slice(0, resultsLimit).filter(item => selected(item)).map(item => item.card), () => renderResults(outcome, complete));
    $("results-more").hidden = remaining.length <= resultsLimit;
    $("excluded").hidden = !excluded.length;
    $("excluded-list").replaceChildren(...excluded.slice(0, 5).map(item => {
      const reason = item.findings.find(answer => answer.relation === "contradiction");
      const values = item.characteristics[reason.key];
      const actual = (Array.isArray(values) ? values : [values]).map(value => nameOf(reason.key, value, item)).join(" or ");
      return element("li", recordTitle(item) + " lists " + actual + ". Your answer was " + nameOf(reason.key, reason.value) + ".");
    }));
    $("excluded-more").textContent = excluded.length > 5 ? (excluded.length - 5) + " more excluded by the same checked observations." : "";
    const comparison = session.compared.map(id => remaining.find(item => item.record.id === id)).filter(Boolean);
    $("clear-comparison").hidden = !session.compared.length;
    const share = $("compare-link");
    share.hidden = comparison.length !== 2 || comparison.some(item => !selected(item) ||
      item.record.oracleId !== comparison[0].record.oracleId);
    if (!share.hidden) {
      const target = new URL(urls.guidePath(comparison[0].record.name) || "/", origin);
      target.hash = "compare=" + window.ManaScoutComparisons.shareState(comparison.map(item => ({ id: item.record.id, finish: selected(item) })));
      share.href = target.href;
    }
  }

  function matchedMessage(count, verified, complete) {
    if (!complete) return "These are the records retrieved so far. Other printings may still match.";
    if (verified) return "The supplied clues identify this catalogue record. Check the physical copy and its finish separately.";
    if (count === 1) return "Only one retrieved record remains. Some clues are still open.";
    return "Several records fit the clues so far. Missing catalogue details keep a record in the list.";
  }

  function render() {
    if (!loaded || !session) return;
    $("pending").hidden = true;
    $("error").hidden = true;
    $("work").hidden = false;
    const items = [...loaded.candidates.values()];
    const complete = !!loaded.oracle && !loaded.next && !loaded.blocked;
    const outcome = model.result(items, session.answers, complete);
    const count = outcome.remaining.length;
    const answered = session.answers.filter(answer => !Object.hasOwn(skipLabels, answer.value)).length;
    $("progress").textContent = loaded.entry.record.name + " · " + count + " of " + items.length +
      (items.length === 1 ? " printing" : " printings") + " still possible · " + answered + (answered === 1 ? " clue checked" : " clues checked");
    $("more-pages").hidden = !loaded.next;
    $("more-pages").textContent = loaded.error ? "Retry catalogue page" : "Load more catalogue printings";
    $("coverage").textContent = loaded.error ? "A catalogue page could not load. These results may be incomplete."
      : loaded.blocked || !loaded.oracle ? "The full catalogue could not be checked."
      : loaded.next ? "Showing a partial catalogue. You can keep narrowing these records or load more." : "";
    renderAnswers(items);
    renderQuestion(outcome);
    renderResults(outcome, complete);
  }

  function answer(key, value) {
    const next = model.validateAnswer(key, value);
    if (!next) return;
    commit({ ...session, answers: [...session.answers.filter(entry => entry.key !== key), next] });
    optionsLimit = 4;
    resultsLimit = 4;
    altClue = "";
    render();
    focusWork();
  }

  function revise(key) {
    commit({ ...session, answers: session.answers.filter(entry => entry.key !== key) });
    altClue = key;
    optionsLimit = 4;
    render();
    focusWork();
  }

  document.addEventListener("click", async event => {
    const control = event.target.closest("[data-action]");
    if (!control) return;
    const { action, key, value, id } = control.dataset;
    switch (action) {
      case "answer": answer(key, value); break;
      case "change": revise(key); break;
      case "back": revise(session.answers.at(-1)?.key); break;
      case "clear":
        commit({ ...session, answers: [], selections: {}, compared: [] });
        altClue = "";
        render();
        focusWork();
        break;
      case "start":
        commit(null);
        void open(null);
        $("name").value = "";
        $("name").focus();
        break;
      case "retry": void open(session, true, true); break;
      case "more-pages": void loadMore(); break;
      case "options-more": {
        const first = optionsLimit;
        optionsLimit += 4;
        render();
        $("options").children[first]?.querySelector("button")?.focus();
        if (!$("options").children[first]?.querySelector("button")) $("options").children[first]?.focus();
        break;
      }
      case "results-more": {
        const first = resultsLimit;
        resultsLimit += 4;
        render();
        $("results").children[first]?.querySelector("button")?.focus();
        break;
      }
      case "zoom": {
        const item = loaded?.candidates.get(id);
        if (item) zoom(item, control);
        break;
      }
      case "compare": {
        const existing = session.compared.includes(id);
        if (!existing && session.compared.length >= 2) {
          $("feedback").textContent = "Remove one version before choosing another.";
          break;
        }
        commit({ ...session, compared: existing ? session.compared.filter(value => value !== id) : [...session.compared, id] });
        render();
        $("feedback").textContent = session.compared.length + " selected for comparison.";
        $("results").querySelector('[data-action="compare"][data-id="' + id + '"]')?.focus();
        break;
      }
      case "clear-comparison":
        commit({ ...session, compared: [] });
        render();
        $("feedback").textContent = "Comparison selection cleared.";
        focusWork();
        break;
      case "copy": {
        const url = model.sessionUrl(origin, session).href;
        try {
          await navigator.clipboard.writeText(url);
          $("feedback").textContent = "Identification link copied.";
        } catch {
          $("share-url").hidden = false;
          $("share-url").value = url;
          $("share-url").focus();
          $("share-url").select();
        }
        break;
      }
    }
  });

  $("work").addEventListener("change", event => {
    if (event.target === $("clue")) {
      altClue = event.target.value;
      optionsLimit = 4;
      render();
      focusWork();
      return;
    }
    const id = urls.printing(event.target.dataset.finishFor);
    const item = loaded?.candidates.get(id);
    if (!item) return;
    const selections = { ...session.selections };
    if (item.record.finishes.includes(event.target.value)) {
      delete selections[id];
      selections[id] = event.target.value;
      const keys = Object.keys(selections);
      if (keys.length > 12) delete selections[keys.find(key => !session.compared.includes(key))];
    } else delete selections[id];
    commit({ ...session, selections, compared: session.compared.filter(key => key !== id || selections[id]) });
    render();
    $("results").querySelector('[data-finish-for="' + id + '"]')?.focus({ preventScroll: true });
  });

  $("name-form").addEventListener("submit", event => {
    event.preventDefault();
    const query = model.name($("name").value);
    if (!query) { $("name").focus(); return; }
    $("state-notice").hidden = true;
    commit(emptySession({ query }));
    void open(session, true);
  });

  $("set-form").addEventListener("submit", event => {
    event.preventDefault();
    const set = model.setCode($("set").value);
    const number = model.number($("number").value);
    if (!set || !number) {
      $(set ? "number" : "set").focus();
      $("set-note").textContent = "Enter the short set code and collector number, including any letter or star.";
      return;
    }
    $("state-notice").hidden = true;
    commit(emptySession({ set, number, answers: [{ key: "set", value: set }, { key: "catalogue", value: number.toLowerCase() }] }));
    void open(session, true);
  });

  $("name").addEventListener("input", () => {
    stopSuggestions();
    const query = model.name($("name").value);
    if (query.length < 2) return;
    const request = new AbortController();
    nameRequest = request;
    nameTimer = setTimeout(async () => {
      try {
        const names = await catalogue.suggestions(query, request.signal);
        if (!request.signal.aborted) $("names").replaceChildren(...names.map(value => element("option", "", { value })));
      } catch {
        // Exact-name submit remains available when suggestions fail.
      }
    }, 250);
  });

  $("number-answer").addEventListener("submit", event => {
    event.preventDefault();
    const field = $("observed-number");
    const value = model.number(field.value);
    if (value) {
      field.value = "";
      answer("number", value);
    } else {
      field.setCustomValidity("Enter the collector number, including any letter or star.");
      field.reportValidity();
    }
  });
  $("observed-number").addEventListener("input", event => event.target.setCustomValidity(""));
  document.querySelector(".identifier-skip").addEventListener("click", event => {
    event.preventDefault();
    $("main").focus();
  });
  $("zoom-close").addEventListener("click", () => $("zoom").close());
  window.addEventListener("popstate", restore);
  window.addEventListener("hashchange", restore);
  restore();
})();
