// Renders still frames of a film and a contact sheet of them: the storyboard to read before any render.
// usage: node stills.mjs --dir <film dir> [--times 1,2.5,4 | --every <seconds>] [--out <dir>] [--flat] [--scale 1]
// With no time given, each shot is shown three times: just after its cut, in its middle, just before its end.
// --flat turns the camera, the lens and the fades off, to read the component's state at a time on its own.
// Exits 1 when the engine's checks report an error.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fail, filmPaths, launch, openFilm, parseArgs, reportProblems } from "./lib.mjs";

const args = parseArgs();
const paths = filmPaths(args);
if (!paths.page) fail("usage: node stills.mjs --dir <film dir> [--times 1,2.5,4 | --every <seconds>] [--flat]");
const outDir = path.resolve(args.out ?? path.join(path.dirname(paths.page), args.flat ? "stills-flat" : "stills"));

const browser = await launch();
const { ctx, page, film, errors } = await openFilm(browser, paths.page, { scale: Number(args.scale ?? 1), query: args.flat ? "bare&flat" : "bare" });
let times;
if (args.times) times = String(args.times).split(",").filter(Boolean).map(Number);
else if (args.every) times = Array.from({ length: Math.ceil(film.duration / Number(args.every)) }, (_, i) => i * Number(args.every));
else times = film.shots.flatMap((q) => [Math.min(q.t0 + 0.6, (q.t0 + q.t1) / 2), (q.t0 + q.t1) / 2, q.t1 - 0.05]);
const shotOf = (t) => film.shots.findIndex((q) => t < q.t1) + 1 || film.shots.length;

fs.mkdirSync(outDir, { recursive: true });
for (const file of fs.readdirSync(outDir)) if (/^(t[\d.]+|sheet)\.png$/.test(file)) fs.unlinkSync(path.join(outDir, file));
const shots = [];
for (const t of times) {
  await page.evaluate(async (at) => {
    window.__film.seek(at);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, t);
  await page.waitForTimeout(60);
  const file = path.join(outDir, `t${t.toFixed(2).padStart(6, "0")}.png`);
  await page.screenshot({ path: file });
  shots.push({ file, label: `${t.toFixed(2)} s · shot ${shotOf(t)}` });
}
await ctx.close();

// The contact sheet is laid out by the browser too, so it needs no image library.
const columns = Math.min(shots.length, args.columns ? Number(args.columns) : shots.length > 12 ? 6 : shots.length % 3 === 0 ? 3 : 4);
const cell = Math.round(1560 / columns);
const sheet = await browser.newPage({ viewport: { width: columns * cell + 24, height: 600 } });
// A page may only show local images when it is itself a local file.
const layout = path.join(outDir, "sheet.html");
fs.writeFileSync(
  layout,
  `<!DOCTYPE html><meta charset="utf-8"><body style="margin:12px;background:#d9d9dd;font:500 12px/1 system-ui,sans-serif;color:#222"><div style="display:grid;grid-template-columns:repeat(${columns},1fr);gap:10px">${shots
    .map((sh) => `<figure style="margin:0"><img src="${path.basename(sh.file)}" style="display:block;width:100%"><figcaption style="padding:5px 0 3px">${sh.label}</figcaption></figure>`)
    .join("")}</div></body>`,
);
await sheet.goto(pathToFileURL(layout).href);
await sheet.waitForFunction(() => [...document.images].every((img) => img.complete));
const sheetFile = path.join(outDir, "sheet.png");
await sheet.screenshot({ path: sheetFile, fullPage: true });
fs.unlinkSync(layout);
await browser.close();

console.log(`${shots.length} stills and ${sheetFile}`);
console.log(`film: ${film.W} x ${film.H}, ${film.duration} s at ${film.fps} fps, ${film.shots.length} shots, ${film.cues.length} cues`);
const failed = reportProblems(film);
if (errors.length) console.log(`page errors: ${errors.slice(0, 5).join(" | ")}`);
process.exit(failed || errors.length ? 1 : 0);
