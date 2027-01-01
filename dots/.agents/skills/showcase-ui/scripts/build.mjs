// Builds the film page: one self-contained HTML file with the captured subject, the stage engine, the sound
// library and the film. Open it in a browser to play the film; the stills and the render read the same file.
// usage: node build.mjs --dir <film dir>
//    or: node build.mjs --snapshot <snapshot.json> --film <film.js> --page <index.html> [--css <film.css>]
import fs from "node:fs";
import path from "node:path";
import { fail, filmPaths, here, parseArgs } from "./lib.mjs";

const paths = filmPaths(parseArgs());
if (!paths.snapshot || !paths.film || !paths.page) fail("usage: node build.mjs --dir <film dir>");
for (const file of [paths.snapshot, paths.film]) if (!fs.existsSync(file)) fail(`missing ${file}`);

const read = (file) => fs.readFileSync(file, "utf8");
const inStyle = (text) => text.replace(/<\/style/gi, "<\\/style");
const inScript = (text) => text.replace(/<\/script/gi, "<\\/script");
const snapshot = JSON.parse(read(paths.snapshot));
const { css, ...rest } = snapshot;
const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ruido = path.join(here, "vendor/ruido");
const version = read(path.join(ruido, "VERSION")).trim();

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="showcase-scheme" content="${snapshot.scheme === "dark" ? "dark" : "light"}">
<title>${escape(snapshot.title ?? "Film")}</title>
<style id="sc-defaults">
/* What the browser itself draws for a state the capture recorded. Before the captured styles and without weight,
   so that any rule of the component wins, as it does over the browser's own. */
:where(#sc-mount [data-sc-focus-visible]) { outline: auto 1px -webkit-focus-ring-color; }
/* The scheme the page used at capture: a rule or a class of the page still decides. */
:where(html) { color-scheme: ${(snapshot.used ?? snapshot.scheme) === "dark" ? "dark" : "light"}; }
</style>
<style id="subject-styles">
${inStyle(css)}
</style>
<style id="stage-styles">
${inStyle(read(path.join(here, "engine/stage.css")))}
</style>
${paths.css && fs.existsSync(paths.css) ? `<style id="film-styles">\n${inStyle(read(paths.css))}\n</style>` : ""}
</head>
<body>
<div id="sc-app">
  <div id="sc-fitbox">
    <div id="sc-stage" data-screen-label="0:00">
      <div id="sc-world">
        <div id="sc-mount"></div>
        <div id="sc-fx"></div>
      </div>
    </div>
  </div>
  <div id="sc-controls"></div>
</div>
<span id="sc-measure"></span>
<script type="application/json" id="sc-snapshot">${JSON.stringify(rest).replace(/</g, "\\u003c")}</script>
<script>
/*! ruido ${version} (https://github.com/AnaArsonist/ruido). MIT License. Copyright (c) 2026 ruido contributors. */
${inScript(read(path.join(ruido, "ruido.iife.js")))}
</script>
<script>
${inScript(read(path.join(here, "engine/stage.js")))}
</script>
<script>
${inScript(read(path.join(here, "engine/kit.js")))}
</script>
<script>
${inScript(read(paths.film))}
</script>
</body>
</html>
`;
fs.mkdirSync(path.dirname(paths.page), { recursive: true });
fs.writeFileSync(paths.page, page);
console.log(`${paths.page}  ${(page.length / 1024).toFixed(0)} KB`);
