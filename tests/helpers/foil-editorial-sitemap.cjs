const { articles, reviewed } = require("../../data/foil-editorial.json");

const paths = Object.values(articles).map(({ slug }) => `/foil-lab/${slug}/`);
const dates = Object.fromEntries(["/foil-lab/", ...paths].map(path => [`https://manascout.co.uk${path}`, reviewed]));

module.exports = { paths, dates };
