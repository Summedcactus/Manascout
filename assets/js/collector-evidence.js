/* Versioned research snapshot for exact paper printings. No browser startup or network calls. */
((root) => {
  "use strict";

  const version = 1;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const physicalFinishes = ["nonfoil", "foil", "etched"];
  const text = value => typeof value === "string" && value.trim() ? value : null;
  const id = value => typeof value === "string" && uuid.test(value) ? value.toLowerCase() : null;
  const terms = value => Array.isArray(value) ? [...new Set(value.filter(item => text(item)))] : null;
  const flag = value => typeof value === "boolean" ? value : null;

  function scan(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      return url.origin === "https://cards.scryfall.io" && !url.username && !url.password
        ? url.href : null;
    } catch {
      return null;
    }
  }

  function illustration(record) {
    return {
      artist: text(record?.artist),
      id: id(record?.illustration_id),
      scan: scan(record?.image_uris?.normal)
    };
  }

  function printingSnapshot(card) {
    const printingId = id(card?.id);
    if (card?.object !== "card" || !printingId || !Array.isArray(card.games) || !card.games.includes("paper") ||
        !text(card.name) || !text(card.set) || !text(card.collector_number) || !text(card.lang)) return null;
    const promoTypes = terms(card.promo_types);
    return {
      id: printingId,
      oracleId: id(card.oracle_id),
      name: card.name,
      printedName: text(card.printed_name),
      flavourName: text(card.flavor_name),
      set: card.set,
      collectorNumber: card.collector_number,
      language: card.lang,
      layout: text(card.layout),
      releaseDate: text(card.released_at),
      rarity: text(card.rarity),
      illustration: illustration(card),
      faces: Array.isArray(card.card_faces) ? card.card_faces.map(face => ({
        name: text(face?.name),
        printedName: text(face?.printed_name),
        illustration: illustration(face)
      })) : [],
      finishes: (terms(card.finishes) || []).filter(finish => physicalFinishes.includes(finish)),
      frame: {
        code: text(card.frame),
        borderColour: text(card.border_color),
        fullArt: flag(card.full_art),
        textless: flag(card.textless),
        effects: terms(card.frame_effects)
      },
      promo: { flag: flag(card.promo), types: promoTypes },
      serializedTag: promoTypes === null ? null : promoTypes.includes("serialized"),
      catalogueSource: `https://api.scryfall.com/cards/${printingId}`
    };
  }

  const api = Object.freeze({ version, printingSnapshot });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ManaScoutCollectorEvidence = api;
})(typeof window === "undefined" ? globalThis : window);
