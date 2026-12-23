"use strict";

const { guides, reviewed } = require("../../docs/research/growth-32-printings.json");

const editorial = require("../../docs/research/growth-46-editorial-ledger.json");

const december = require("../../docs/research/december-sitemap.json");
module.exports = (slug, historical) => december[slug === "home" ? "https://manascout.co.uk/" : `https://manascout.co.uk/card/${slug}/`]?.lastmod || (editorial.pages[slug] || slug === "home"
  ? editorial.reviewed
  : guides[slug]?.figures ? reviewed : historical);
