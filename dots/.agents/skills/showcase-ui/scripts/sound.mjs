// Renders the sound track of a film and adds it to a rendered video without touching the picture.
// Every cue of the film's cue table is synthesized offline by ruido at its own time, the cues are summed, and the
// track is scaled so that its loudest sample sits at --peak dBFS.
// usage: node sound.mjs --dir <film dir> --video <silent.mp4> --out <film.mp4> [--timbre glass|wood|synth] [--peak -8]
//    or: node sound.mjs --dir <film dir> --wav <track.wav>      (the track alone)
// A change of cue, timbre or level needs this script only: the video stream is copied, never rendered again.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fail, filmPaths, launch, openFilm, parseArgs, run } from "./lib.mjs";

const RATE = 48000;

// Runs in the page: the film's cues rendered by ruido and mixed into one 24-bit stereo WAV.
const mixdown = async ({ timbre, peak, rate }) => {
  const { cues, duration, themes } = window.__film;
  const total = Math.round(duration * rate);
  const mix = [new Float32Array(total), new Float32Array(total)];
  const report = [];
  for (const c of cues) {
    const emphasis = c.emphasis ?? "subtle";
    const options = { theme: themes[timbre], emphasis, sampleRate: rate };
    for (const key of ["pitch", "pan", "volume"]) if (c[key] !== undefined) options[key] = c[key];
    const buffer = await window.ruido.renderToBuffer(c.cue, options);
    const at = Math.round(c.t * rate);
    let loudest = 0;
    let first = -1;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
      for (let i = 0; i < data.length; i++) {
        const a = Math.abs(data[i]);
        if (a > loudest) loudest = a;
        if (a > 0.0005 && (first < 0 || i < first)) first = i;
        if (at + i < total) mix[ch][at + i] += data[i];
      }
    }
    report.push({ t: c.t, cue: c.cue, emphasis, seconds: buffer.length / rate, onsetMs: (first / rate) * 1000, peakDb: 20 * Math.log10(loudest || 1e-9) });
  }
  let top = 0;
  for (const ch of mix) for (let i = 0; i < total; i++) top = Math.max(top, Math.abs(ch[i]));
  const gain = peak === "raw" ? 1 : 10 ** (Number(peak) / 20) / (top || 1);
  const bytes = new Uint8Array(44 + total * 6);
  const view = new DataView(bytes.buffer);
  const ascii = (o, text) => [...text].forEach((ch, i) => view.setUint8(o + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + total * 6, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 6, true);
  view.setUint16(32, 6, true);
  view.setUint16(34, 24, true);
  ascii(36, "data");
  view.setUint32(40, total * 6, true);
  let o = 44;
  for (let i = 0; i < total; i++) {
    for (let ch = 0; ch < 2; ch++) {
      const v = Math.max(-8388608, Math.min(8388607, Math.round(mix[ch][i] * gain * 8388607)));
      view.setUint8(o++, v & 255);
      view.setUint8(o++, (v >> 8) & 255);
      view.setUint8(o++, (v >> 16) & 255);
    }
  }
  let b64 = "";
  for (let i = 0; i < bytes.length; i += 0x8000) b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { report, mixPeakDb: 20 * Math.log10(top || 1e-9), gainDb: 20 * Math.log10(gain), wav: btoa(b64) };
};

// Synthesizes the track of the film page at `pagePath`. Returns the WAV bytes and one report line per cue.
export const synth = async (pagePath, { timbre, peak = "-8" } = {}) => {
  const browser = await launch();
  const { page, film, errors } = await openFilm(browser, pagePath);
  const voice = timbre ?? film.timbre;
  if (!["glass", "wood", "synth"].includes(voice)) fail(`unknown timbre "${voice}". Timbres: glass, wood, synth.`);
  const result = film.cues.length ? await page.evaluate(mixdown, { timbre: voice, peak: String(peak), rate: RATE }) : null;
  await browser.close();
  if (errors.length) fail(`page errors while rendering the sound: ${errors.join(" | ")}`);
  if (!result) return { film, timbre: voice, wav: null, lines: ["the film has no cue: no sound track"] };
  const lines = result.report.map(
    (r) => `${r.t.toFixed(2).padStart(6)} s  ${r.cue.padEnd(9)} ${r.emphasis.padEnd(7)} ${r.seconds.toFixed(2)} s  onset +${r.onsetMs.toFixed(1)} ms  peak ${r.peakDb.toFixed(1)} dB`,
  );
  lines.push(`timbre ${voice}, ${film.cues.length} cues, mix peak ${result.mixPeakDb.toFixed(1)} dB, gain ${result.gainDb.toFixed(1)} dB, track peak ${peak} dBFS`);
  return { film, timbre: voice, wav: Buffer.from(result.wav, "base64"), lines };
};

// Copies the video stream of `video` and puts `wav` next to it as AAC.
export const mux = (video, wav, out) => {
  const tmp = path.join(os.tmpdir(), `showcase-${process.pid}.wav`);
  fs.writeFileSync(tmp, wav);
  try {
    run("ffmpeg", ["-loglevel", "error", "-y", "-i", video, "-i", tmp, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", String(RATE), "-movflags", "+faststart", out]);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs();
  const paths = filmPaths(args);
  if (!paths.page || (!args.wav && !(args.video && args.out))) fail("usage: node sound.mjs --dir <film dir> --video <silent.mp4> --out <film.mp4> [--timbre wood] [--peak -8]");
  const { wav, lines } = await synth(paths.page, { timbre: args.timbre === true ? undefined : args.timbre, peak: args.peak ?? "-8" });
  for (const line of lines) console.log(line);
  if (!wav) {
    // A film with no cue is a silent film: the output is the picture alone, never an earlier track.
    if (args.video && args.out && path.resolve(args.video) !== path.resolve(args.out)) {
      fs.copyFileSync(path.resolve(args.video), path.resolve(args.out));
      console.log(`${path.resolve(args.out)}  (no sound)`);
    }
    process.exit(0);
  }
  if (args.wav) {
    fs.writeFileSync(path.resolve(args.wav), wav);
    console.log(path.resolve(args.wav));
  }
  if (args.video && args.out) {
    if (path.resolve(args.video) === path.resolve(args.out)) fail("--out must differ from --video: the silent video is the source to keep");
    mux(path.resolve(args.video), wav, path.resolve(args.out));
    console.log(run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,duration,nb_frames", "-of", "compact=nk=0", path.resolve(args.out)]).trim());
  }
}
