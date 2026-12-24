/* Identifier queries use the shared request scheduler and validated pagination. */
((root) => {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const model = node ? require("./printing-identifier-model.js") : root.ManaScoutIdentifier;
  const urls = node ? require("./url-state.js") : root.ManaScoutURLState;
  const shared = node ? require("./scryfall-client.js") : root.ManaScoutScryfall;

  function createCatalogue(transport = shared) {
    const origin = transport.origin;
    const get = (url, signal) => transport.get(url, { signal, cache: true });
    const fail = (message, status) => Object.assign(new Error(message), { status });

    async function match(session, signal) {
      const address = session.query
        ? origin + "/cards/named?" + new URLSearchParams({ exact: session.query })
        : origin + "/cards/" + encodeURIComponent(session.set) + "/" + encodeURIComponent(session.number);
      let card = await get(address, signal);
      // Named lookup can prefer a digital release. Recover its exact gameplay family on paper.
      const oracle = urls.printing(card?.oracle_id);
      if (session.query && !model.candidate(card) && oracle) {
        const results = await get(origin + "/cards/search?" + new URLSearchParams({ q: "game:paper oracleid:" + oracle }), signal);
        card = results.data?.find(record => record.oracle_id === oracle && model.candidate(record));
      }
      const entry = model.candidate(card);
      if (!entry || (!session.query && (entry.record.set !== session.set ||
          entry.record.collectorNumber.toLowerCase() !== session.number.toLowerCase()))) {
        throw fail("There is no matching paper printing for those details.", 404);
      }
      return entry;
    }

    function first(entry) {
      const oracle = entry.record.oracleId;
      if (!oracle) return "";
      const query = new URLSearchParams({
        q: "game:paper oracleid:" + oracle, unique: "prints",
        include_extras: "true", include_multilingual: "true", include_variations: "true"
      });
      return origin + "/cards/search?" + query;
    }

    async function more(state, signal, budget = 2) {
      const candidates = new Map(state.candidates);
      const visited = new Set(state.visited);
      let next = state.next;
      let blocked = !!state.blocked;
      let reported = state.reported;
      const accepted = new Set(state.accepted);
      let error = null;
      for (let page = 0; next && page < budget; page++) {
        const address = transport.searchPageUrl(next);
        if (!address || visited.has(address) || visited.size >= 512) {
          blocked = true;
          next = "";
          break;
        }
        try {
          const list = await get(address, signal);
          if (list.object !== "list" || !Array.isArray(list.data) || typeof list.has_more !== "boolean") {
            throw fail("This catalogue page was incomplete.");
          }
          visited.add(address);
          if (Number.isSafeInteger(list.total_cards)) {
            if (reported !== undefined && reported !== list.total_cards) blocked = true;
            reported = list.total_cards;
          }
          for (const row of list.data) {
            const card = model.printing.archiveRecord(row, state.oracle);
            const item = card && model.candidate(card);
            if (!item || accepted.has(item.record.id)) {
              blocked = true;
              continue;
            }
            accepted.add(item.record.id);
            candidates.set(item.record.id, item);
          }
          next = list.has_more ? transport.searchPageUrl(list.next_page) : "";
          if (list.has_more && !next) blocked = true;
        } catch (reason) {
          if (signal?.aborted || reason.name === "AbortError") throw reason;
          error = reason;
          break;
        }
      }
      if (!next && reported !== undefined && accepted.size !== reported) blocked = true;
      return { ...state, candidates, visited, next, blocked, error, accepted, reported };
    }

    async function begin(session, signal) {
      const entry = await match(session, signal);
      return more({ entry, oracle: entry.record.oracleId, candidates: new Map([[entry.record.id, entry]]),
        visited: new Set(), next: first(entry) }, signal);
    }

    async function suggestions(query, signal) {
      if (model.name(query).length < 2) return [];
      const result = await get(origin + "/cards/autocomplete?" + new URLSearchParams({ q: query }), signal);
      return Array.isArray(result?.data) ? result.data.filter(model.name).slice(0, 10) : [];
    }

    return Object.freeze({ begin, more, suggestions });
  }

  const api = Object.freeze({ createCatalogue });
  if (node) module.exports = api;
  else root.ManaScoutIdentifierCatalogue = api;
})(typeof window === "undefined" ? globalThis : window);
