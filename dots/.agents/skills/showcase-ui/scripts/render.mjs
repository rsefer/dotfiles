// Renders a film to an MP4: one screenshot per frame across parallel browsers, a repair pass for the frames the
// browser captured before it had finished drawing, the encode, then the sound track.
// usage: node render.mjs --dir <film dir> [--out <film.mp4>] [--scale 2] [--workers <n>] [--crf 12]
//                        [--timbre glass|wood|synth] [--peak -8] [--silent] [--keep-frames] [--force]
// --scale 2 renders a 1080 film at 2160 (4K for the square and wide formats); --scale 1 is a fast proof.
// Writes <out> and <out minus .mp4>.silent.mp4, the picture alone, which scripts/sound.mjs scores again in seconds.
// A run that stops can be started again: the frames on disk are kept as long as the film page has not changed.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { distance, fail, filmPaths, frameName, launch, openFilm, parseArgs, reportProblems, run, thumbnails } from "./lib.mjs";
import { mux, synth } from "./sound.mjs";

const self = fileURLToPath(import.meta.url);
const args = parseArgs();

// ---- one worker: a range of frames, or the listed frames of a range ----
const worker = async () => {
  const fps = Number(args.fps);
  const from = Number(args.from);
  const until = Number(args.to);
  const checks = Number(args.checks ?? 0);
  const listed = args.list ? new Set(fs.readFileSync(args.list, "utf8").split(/\s+/).filter(Boolean).map(Number)) : null;
  const browser = await launch({ render: true });
  const { page, errors } = await openFilm(browser, args.page, { scale: Number(args.scale), size: args.size.split("x").map(Number) });
  const started = Date.now();
  const note = (text) => fs.writeFileSync(path.join(args.frames, `progress-${from}.txt`), `${text}\n`);
  let retried = 0;
  for (let i = from; i < until; i++) {
    const file = frameName(args.frames, i);
    if (listed ? !listed.has(i) : fs.existsSync(file)) continue;
    await page.evaluate(async (t) => {
      window.__film.seek(t);
      window.__film.frame(t);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, i / fps);
    // With checks, a frame is kept once two captures in a row are the same picture: a capture taken before the
    // browser finished drawing differs from the next one. The long timeout is for a machine with every core busy.
    let shot = await page.screenshot({ type: "png", timeout: 300000 });
    for (let tries = 0; tries < checks; tries++) {
      const again = await page.screenshot({ type: "png", timeout: 300000 });
      const same = again.equals(shot);
      shot = again;
      if (same) break;
      retried++;
    }
    fs.writeFileSync(`${file}.part`, shot);
    fs.renameSync(`${file}.part`, file);
    if ((i - from) % 25 === 24) note(`${i - from + 1}/${until - from} ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
  note(`done ${until - from} ${((Date.now() - started) / 1000).toFixed(0)}s retried ${retried} ${errors.join(" | ")}`);
  await browser.close();
  if (errors.length) process.exit(3);
};

// ---- the whole film ----
// Memory a new process can take. On macOS the free count leaves out what the system gives back on demand, and
// on Linux the kernel publishes its own estimate.
const freeBytes = () => {
  try {
    if (process.platform === "darwin") {
      const text = spawnSync("vm_stat", [], { encoding: "utf8" }).stdout ?? "";
      const page = Number(/page size of (\d+)/.exec(text)?.[1] ?? 16384);
      const pages = ["free", "inactive", "speculative", "purgeable"].reduce((sum, name) => sum + Number(new RegExp(`Pages ${name}:\\s+(\\d+)`).exec(text)?.[1] ?? 0), 0);
      if (pages) return pages * page;
    }
    if (process.platform === "linux") {
      const kb = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync("/proc/meminfo", "utf8"))?.[1];
      if (kb) return Number(kb) * 1024;
    }
  } catch {}
  return os.freemem();
};

const main = async () => {
  const paths = filmPaths(args);
  if (!paths.page) fail("usage: node render.mjs --dir <film dir> [--out <film.mp4>] [--scale 2] [--workers <n>]");
  run("ffmpeg", ["-version"]);
  run("ffprobe", ["-version"]);
  const out = path.resolve(args.out ?? path.join(path.dirname(paths.page), "film.mp4"));
  if (!out.endsWith(".mp4")) fail("--out must end in .mp4");
  const silent = out.replace(/\.mp4$/, ".silent.mp4");
  const scale = Number(args.scale ?? 2);

  const browser = await launch();
  const { film } = await openFilm(browser, paths.page);
  await browser.close();
  if (reportProblems(film) && !args.force) fail("the film has errors: fix them, or pass --force to render anyway");
  const fps = film.fps;
  const total = Math.round(film.duration * fps);
  const framesDir = path.resolve(args.frames ?? path.join(path.dirname(out), `.frames-${path.basename(out, ".mp4")}`));
  if ((film.W * scale) % 2 || (film.H * scale) % 2) fail(`${film.W * scale} x ${film.H * scale}: the video needs an even width and height. Change the format or the scale.`);
  // One 4K browser holds about 0.75 GB. The machine is filled to 85% of its free memory and keeps two cores.
  const perWorker = scale >= 2 ? 0.75 : 0.4;
  const room = Math.floor(((freeBytes() / 2 ** 30) * 0.85) / perWorker);
  const cores = os.availableParallelism?.() ?? os.cpus().length;
  const workers = Math.max(1, Math.min(Number(args.workers) || Math.min(cores - 2, room, 16), total));
  console.log(`${film.W * scale} x ${film.H * scale}, ${total} frames at ${fps} fps, ${workers} workers, frames in ${framesDir}`);

  // Frames of an earlier build of the page are not this film's frames.
  const page = fs.statSync(paths.page);
  const stamp = `${page.size} ${page.mtimeMs} ${scale}`;
  const stampFile = path.join(framesDir, "stamp.txt");
  if (fs.existsSync(framesDir)) {
    // Only a folder of frames is ever emptied: one that holds anything else is not this script's to delete.
    if (!fs.existsSync(stampFile) && fs.readdirSync(framesDir).length) fail(`${framesDir} is not empty and is not a folder of frames. Pass another --frames, or none.`);
    if (!fs.existsSync(stampFile) || fs.readFileSync(stampFile, "utf8") !== stamp) fs.rmSync(framesDir, { recursive: true, force: true });
  }
  fs.mkdirSync(framesDir, { recursive: true });
  fs.writeFileSync(stampFile, stamp);

  const onDisk = () => fs.readdirSync(framesDir).filter((f) => /^f\d{5}\.png$/.test(f)).length;
  const launchWorkers = async (jobs, label) => {
    const ticker = setInterval(() => console.log(`${label}: ${onDisk()} of ${total} frames on disk`), 30000);
    const codes = await Promise.all(
      jobs.map(
        (job) =>
          new Promise((resolve) => {
            const child = spawn(process.execPath, [self, "--worker", "--page", paths.page, "--frames", framesDir, "--fps", String(fps), "--scale", String(scale), "--size", `${film.W}x${film.H}`, ...job], {
              stdio: ["ignore", "inherit", "inherit"],
            });
            child.on("exit", resolve);
          }),
      ),
    );
    clearInterval(ticker);
    return codes;
  };
  // Renders the listed frames again, over the ones on disk, split across the workers.
  const renderList = async (frames, checks, label) => {
    const todo = [...frames].sort((a, b) => a - b);
    const listing = path.join(framesDir, "redo.txt");
    fs.writeFileSync(listing, todo.join("\n"));
    const share = Math.ceil(todo.length / workers);
    const jobs = [];
    for (let k = 0; k < todo.length; k += share) {
      const part = todo.slice(k, k + share);
      jobs.push(["--from", String(part[0]), "--to", String(part[part.length - 1] + 1), "--list", listing, "--checks", String(checks)]);
    }
    const codes = await launchWorkers(jobs, label);
    if (codes.some((code) => code !== 0)) fail(`${label}: a worker stopped with an error. Run the same command again: the frames on disk are kept.`);
  };

  // 1. Every frame once, fast. A worker that stops does not stop the others: what is missing is rendered after.
  const share = Math.ceil(total / workers);
  const ranges = [];
  for (let from = 0; from < total; from += share) ranges.push(["--from", String(from), "--to", String(Math.min(from + share, total)), "--checks", "0"]);
  await launchWorkers(ranges, "render");
  const missing = () => Array.from({ length: total }, (_, i) => i).filter((i) => !fs.existsSync(frameName(framesDir, i)));
  if (missing().length) await renderList(missing(), 0, "fill");
  if (missing().length) fail(`${missing().length} frames could not be rendered. Run the same command again: the frames on disk are kept.`);
  console.log(`render: ${total} of ${total} frames`);

  // 2. Repair. A frame is suspect when its file size or its picture breaks from its neighbours in the same shot.
  //    Real motion is suspect too: such a frame comes out identical when rendered again, which clears it.
  const bounds = [0, ...film.cuts.map((cut) => Math.round(cut * fps)), total];
  const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
  const suspects = () => {
    const out = new Set();
    const sizes = Array.from({ length: total }, (_, i) => fs.statSync(frameName(framesDir, i)).size);
    const pics = thumbnails(["-framerate", String(fps), "-i", path.join(framesDir, "f%05d.png")]);
    if (pics.length !== total) fail(`ffmpeg read ${pics.length} frames, the film has ${total}`);
    for (let n = 0; n + 1 < bounds.length; n++) {
      const [a, b] = [bounds[n], bounds[n + 1]];
      for (let i = a; i < b; i++) {
        const lo = Math.max(a, i - 6);
        const hi = Math.min(b, i + 7);
        const near = [];
        for (let j = lo; j < hi; j++) if (j !== i) near.push(sizes[j]);
        const ratio = near.length ? sizes[i] / median(near) : 1;
        if (ratio < 0.92 || ratio > 1.1) out.add(i);
        const typical = Buffer.alloc(pics[i].length);
        for (let c = 0; c < typical.length; c++) {
          const column = [];
          for (let j = lo; j < hi; j++) column.push(pics[j][c]);
          typical[c] = median(column);
        }
        if (distance(pics[i], typical) > 0.15) out.add(i);
      }
    }
    return out;
  };
  const digest = (i) => crypto.createHash("sha1").update(fs.readFileSync(frameName(framesDir, i))).digest("hex");
  const cleared = new Set();
  const rounds = 6;
  let settled = false;
  for (let round = 1; round <= rounds; round++) {
    const todo = [...suspects()].filter((i) => !cleared.has(i));
    if (!todo.length) {
      console.log(`repair: nothing left after ${round - 1} rounds, ${cleared.size} frames checked twice`);
      settled = true;
      break;
    }
    const before = new Map(todo.map((i) => [i, digest(i)]));
    await renderList(todo, 6, `repair ${round}`);
    const changed = todo.filter((i) => digest(i) !== before.get(i));
    for (const i of todo) if (!changed.includes(i)) cleared.add(i);
    console.log(`repair ${round}: rendered ${todo.length} again, ${todo.length - changed.length} identical, ${changed.length} replaced`);
  }
  if (!settled) fail(`frames still change between two renders after ${rounds} rounds. Run the same command again with fewer --workers.`);

  // 3. Encode, then the sound.
  // The frames are sRGB. The video says which matrix it was converted with, so a player reads the colours back
  // as they were.
  console.log(`encode: ${total} frames`);
  const colour = ["-vf", "scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "tv"];
  run("ffmpeg", ["-loglevel", "error", "-y", "-framerate", String(fps), "-i", path.join(framesDir, "f%05d.png"), ...colour, "-c:v", "libx264", "-preset", "slow", "-crf", String(args.crf ?? 12), "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent]);
  let scored = false;
  if (!args.silent) {
    const { wav, lines } = await synth(paths.page, { timbre: args.timbre === true ? undefined : args.timbre, peak: args.peak ?? "-8" });
    for (const line of lines) console.log(line);
    if (wav) {
      mux(silent, wav, out);
      scored = true;
    }
  }
  if (!scored) fs.copyFileSync(silent, out);
  if (!args["keep-frames"]) fs.rmSync(framesDir, { recursive: true, force: true });
  console.log(run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames,duration", "-of", "compact=nk=0", out]).trim());
  console.log(`${out}  ${(fs.statSync(out).size / 2 ** 20).toFixed(1)} MB${scored ? "" : "  (no sound)"}`);
  console.log(`${silent}  the picture alone, kept for scripts/sound.mjs`);
};

await (args.worker ? worker() : main());
