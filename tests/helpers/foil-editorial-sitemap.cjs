const { articles, reviewed } = require("../../data/foil-editorial.json");

const paths = Object.values(articles).map(({ slug }) => `/foil-lab/${slug}/`);
const collectorPaths = [...paths, "/printing-identifier/"];
const dates = Object.fromEntries(["/foil-lab/", ...paths].map(path => [`https://manascout.co.uk${path}`, reviewed]));

dates["https://manascout.co.uk/printing-identifier/"] = "2026-12-14";

module.exports = { paths, dates, collectorPaths };
