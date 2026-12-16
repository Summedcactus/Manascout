"use strict";

const { guides, reviewed } = require("../../docs/research/growth-32-printings.json");

const editorial = require("../../docs/research/growth-46-editorial-ledger.json");

module.exports = (slug, historical) => editorial.pages[slug] || slug === "home"
  ? editorial.reviewed
  : guides[slug]?.figures ? reviewed : historical;
