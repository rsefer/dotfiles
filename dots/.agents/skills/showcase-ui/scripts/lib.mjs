// Shared by every showcase-ui script: arguments, the headless browser, ffmpeg, and opening a film page.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const here = path.dirname(fileURLToPath(import.meta.url));

export const fail = (message) => {
  console.error(`showcase-ui: ${message}`);
  process.exit(1);
};

// `--name value`, `--name=value` and bare `--flag` (true).
export const parseArgs = (argv = process.argv.slice(2)) => {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) fail(`unexpected argument "${arg}"`);
    const eq = arg.indexOf("=");
    if (eq > 0) out[arg.slice(2, eq)] = arg.slice(eq + 1);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) out[arg.slice(2)] = argv[++i];
    else out[arg.slice(2)] = true;
  }
  return out;
};

// The files of one film live in one folder: snapshot.json, film.js, optional film.css, index.html.
export const filmPaths = (args) => {
  const dir = args.dir ? path.resolve(args.dir) : null;
  const pick = (name, file) => (args[name] ? path.resolve(args[name]) : dir ? path.join(dir, file) : null);
  return { dir, snapshot: pick("snapshot", "snapshot.json"), film: pick("film", "film.js"), css: pick("css", "film.css"), page: pick("page", "index.html") };
};

const loadPlaywright = async () => {
  const bases = [process.env.SHOWCASE_PLAYWRIGHT, process.cwd(), here].filter(Boolean);
  for (const base of bases) {
    const require = createRequire(path.join(path.resolve(base), "package.json"));
    for (const name of ["playwright", "playwright-core", "@playwright/test"]) {
      try {
        const mod = await import(pathToFileURL(require.resolve(name)).href);
        const chromium = mod.chromium ?? mod.default?.chromium;
        if (chromium) return chromium;
      } catch {}
    }
  }
  return fail(
    "Playwright is not installed where this runs. In the project, run `npm i -D playwright` then `npx playwright install chromium`, or set SHOWCASE_PLAYWRIGHT to a folder whose node_modules has it.",
  );
};

const cachedShell = () => {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), ".cache/ms-playwright"),
    path.join(os.homedir(), "Library/Caches/ms-playwright"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "ms-playwright"),
  ].filter((root) => root && fs.existsSync(root));
  for (const root of roots) {
    const builds = fs
      .readdirSync(root)
      .filter((d) => d.startsWith("chromium_headless_shell-"))
      .sort()
      .reverse();
    for (const build of builds) {
      for (const sub of fs.readdirSync(path.join(root, build))) {
        for (const name of ["chrome-headless-shell", "headless_shell", "chrome-headless-shell.exe"]) {
          const bin = path.join(root, build, sub, name);
          if (fs.existsSync(bin)) return bin;
        }
      }
    }
  }
  return null;
};

// A capture waits for every tile of the picture instead of taking what is drawn so far.
const RENDER_FLAGS = ["--run-all-compositor-stages-before-draw", "--disable-new-content-rendering-timeout", "--disable-checker-imaging", "--disable-threaded-animation"];

export const launch = async ({ render = false } = {}) => {
  const chromium = await loadPlaywright();
  const args = ["--disable-dev-shm-usage", "--disable-gpu", ...(render ? RENDER_FLAGS : [])];
  if (process.getuid?.() === 0 || process.env.SHOWCASE_NO_SANDBOX) args.push("--no-sandbox");
  const tries = [process.env.SHOWCASE_CHROMIUM, undefined, cachedShell()].filter((v, i) => i === 1 || v);
  let last;
  for (const executablePath of tries) {
    try {
      return await chromium.launch({ args, ...(executablePath ? { executablePath } : {}) });
    } catch (err) {
      last = err;
    }
  }
  return fail(`no Chromium to launch (${String(last?.message ?? last).split("\n")[0]}). Run \`npx playwright install chromium\`, or set SHOWCASE_CHROMIUM to a Chromium binary.`);
};

const FILM_INFO = () => {
  const f = window.__film;
  if (f.failed) return { failed: f.failed, problems: f.problems };
  const { title, W, H, fps, duration, cues, cuts, shots, scenes, timbre, problems } = f;
  return { title, W, H, fps, duration, cues, cuts, shots, scenes, timbre, problems };
};

// Opens a film page with the viewport at the film's own size, so the media queries of the captured styles read
// the same width in the stills and in the render. `size` skips the first load that reads it from the page.
export const openFilm = async (browser, file, { scale = 1, query = "bare", size } = {}) => {
  if (!fs.existsSync(file)) fail(`no film page at ${file}. Build it with scripts/build.mjs first.`);
  const url = `${pathToFileURL(path.resolve(file)).href}?${query}`;
  const head = fs.readFileSync(file, "utf8").slice(0, 2000);
  const colorScheme = /name="showcase-scheme" content="dark"/.test(head) ? "dark" : "light";
  const ready = async (page) => {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__film?.ready, null, { timeout: 120000 });
    return page.evaluate(FILM_INFO);
  };
  let dims = size;
  if (!dims) {
    const probe = await browser.newContext({ viewport: { width: 1080, height: 1080 }, colorScheme });
    const info = await ready(await probe.newPage());
    await probe.close();
    if (info.failed) fail(`the film page failed to start:\n${info.failed}`);
    dims = [info.W, info.H];
  }
  const ctx = await browser.newContext({ viewport: { width: dims[0], height: dims[1] }, deviceScaleFactor: scale, colorScheme });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const film = await ready(page);
  if (film.failed) fail(`the film page failed to start:\n${film.failed}`);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, film, errors };
};

// Prints what the engine's checks found. Returns the number of errors.
export const reportProblems = (film) => {
  for (const p of film.problems) console.log(`${p.level === "error" ? "ERROR" : "warn "} ${p.rule}: ${p.text}`);
  return film.problems.filter((p) => p.level === "error").length;
};

export const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { encoding: options.binary ? "buffer" : "utf8", maxBuffer: 1 << 30, ...options });
  if (result.error?.code === "ENOENT") fail(`${command} is not installed. The render, the sound and the checks need ffmpeg and ffprobe on the PATH.`);
  if (result.status !== 0) fail(`${command} ${args.join(" ")}\n${String(result.stderr ?? "").trim().split("\n").slice(-6).join("\n")}`);
  return result.stdout;
};

// Every frame of a PNG sequence or of a video, scaled to SIDE x SIDE grey cells: enough to see a frame that broke.
export const SIDE = 24;
export const thumbnails = (inputArgs) => {
  const raw = run("ffmpeg", ["-loglevel", "error", ...inputArgs, "-vf", `scale=${SIDE}:${SIDE}:flags=area,format=gray`, "-f", "rawvideo", "-"], { binary: true });
  const cells = SIDE * SIDE;
  const pics = [];
  for (let i = 0; i + cells <= raw.length; i += cells) pics.push(raw.subarray(i, i + cells));
  return pics;
};

export const distance = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
};

export const frameName = (dir, i) => path.join(dir, `f${String(i).padStart(5, "0")}.png`);
