"use strict";

const { guides, reviewed } = require("../../docs/research/growth-32-printings.json");

module.exports = (slug, historical) => guides[slug]?.figures ? reviewed : historical;
