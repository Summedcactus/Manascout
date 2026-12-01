const { createHash } = require("node:crypto");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const guides = require("../data/guides.json");

const css = readFileSync("assets/css/printing-presentation.css", "utf8");
const start = css.indexOf(".ms-edge-atmosphere {");
const mist = css.slice(start, css.indexOf("\n.ms-physical-drift {", start));

test("normal mist remains CSS-driven and only animates transform and opacity", () => {
  assert.match(mist, /pointer-events: none/);
  assert.doesNotMatch(mist, /animation\s*:\s*none/);
  const track = mist.match(/@keyframes ([\w-]+)\s*\{([^]*?)\n\}/);
  assert.ok(track);
  assert.match(mist, new RegExp(`animation: ${track[1]} `));
  const frames = [...track[2].matchAll(/\d+%\s*\{([^}]+)\}/g)];
  assert.ok(frames.length >= 3);
  for (const frame of frames) {
    assert.deepEqual([...frame[1].matchAll(/([\w-]+):/g)].map(field => field[1]).sort(), ["opacity", "transform"]);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.ms-edge-atmosphere > span[^\n]+animation: none/);
});

test("every branch-published page uses reproducible versions for the shared presentation assets", () => {
  const expected = new Map(["assets/css/printing-presentation.css", "assets/js/printing-presentation.js"]
    .map(path => [path, createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 16)]));
  const pages = ["index.html", "card/index.html", "deck/index.html",
    ...guides.map(({ slug }) => `card/${slug}/index.html`)];
  for (const file of pages) {
    const html = readFileSync(file, "utf8");
    const refs = [...html.matchAll(/(?:src|href)="\/(assets\/(?:css|js)\/printing-presentation\.(?:js|css))([^"]*)"/g)];
    assert.equal(refs.length, expected.size, file);
    assert.deepEqual(new Map(refs.map(([, path, query]) => [path, query])),
      new Map([...expected].map(([path, hash]) => [path, `?v=${hash}`])), file);
  }
});
