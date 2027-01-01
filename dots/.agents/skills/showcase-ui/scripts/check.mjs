// Checks a film, and a rendered video of it, against what the film says it is. Read-only.
// usage: node check.mjs --dir <film dir> [--video <film.mp4>]
// Without --video: the engine's checks of the film (shots, angle, drift, cues).
// With --video: also the stream facts, a scan for frames that broke, and each cue heard at its time.
// Exits 1 when a check fails. A warning does not fail the run.
import path from "node:path";
import { distance, fail, filmPaths, launch, openFilm, parseArgs, reportProblems, run, thumbnails } from "./lib.mjs";

const args = parseArgs();
const paths = filmPaths(args);
if (!paths.page) fail("usage: node check.mjs --dir <film dir> [--video <film.mp4>]");

const browser = await launch();
const { film, errors } = await openFilm(browser, paths.page);
await browser.close();
let failures = 0;
const verdict = (ok, text) => {
  if (!ok) failures++;
  console.log(`${ok ? "pass" : "FAIL"}  ${text}`);
};

console.log(`film: ${film.title}, ${film.W} x ${film.H}, ${film.duration} s at ${film.fps} fps, ${film.shots.length} shots, ${film.cues.length} cues`);
film.shots.forEach((q, i) => console.log(`  shot ${i + 1}: ${q.t0.toFixed(2)} to ${q.t1.toFixed(2)} s, pitch ${q.pitch}, yaw ${q.yaw}, zoom ${q.a.z.toFixed(2)} to ${q.b.z.toFixed(2)}`));
const broken = reportProblems(film);
verdict(broken === 0, `film checks: ${broken} errors, ${film.problems.length - broken} warnings`);
verdict(errors.length === 0, `page errors: ${errors.length ? errors.slice(0, 3).join(" | ") : "none"}`);

if (args.video) {
  const video = path.resolve(args.video);
  const probe = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,duration", "-of", "json", video]));
  const picture = probe.streams.find((st) => st.codec_type === "video");
  const track = probe.streams.find((st) => st.codec_type === "audio");
  const total = Math.round(film.duration * film.fps);
  const scale = picture.width / film.W;
  verdict(Number.isInteger(scale) && picture.height === film.H * scale, `size ${picture.width} x ${picture.height} (${scale}x the film's ${film.W} x ${film.H})`);
  const [num, den] = picture.r_frame_rate.split("/").map(Number);
  verdict(Math.abs(num / den - film.fps) < 0.01, `frame rate ${(num / den).toFixed(2)} fps`);
  verdict(Number(picture.nb_frames) === total, `frames ${picture.nb_frames} of ${total}`);

  // A frame that broke stands apart from both of its neighbours while they agree with each other. Motion and
  // cuts do not: across a cut one side differs and the other does not, and in motion the neighbours differ too.
  const pics = thumbnails(["-i", video]);
  const spikes = [];
  for (let i = 1; i + 1 < pics.length; i++) {
    const apart = Math.min(distance(pics[i - 1], pics[i]), distance(pics[i], pics[i + 1]));
    const around = distance(pics[i - 1], pics[i + 1]);
    if (apart > 1 && apart > 4 * (around + 0.05)) spikes.push(i);
  }
  verdict(spikes.length === 0, `frame scan: ${spikes.length ? `frames ${spikes.slice(0, 20).join(", ")} stand apart from their neighbours (at ${spikes.slice(0, 20).map((i) => (i / film.fps).toFixed(2)).join(", ")} s)` : `no broken frame in ${pics.length}`}`);

  if (!film.cues.length) {
    console.log("note  the film has no cue: no sound to check");
  } else if (!track) {
    verdict(false, "the film has cues and the video has no sound track");
  } else {
    const rate = 48000;
    // Both channels are read and the louder one kept per sample: a mono downmix sums them and reads 3 dB high.
    const raw = run("ffmpeg", ["-loglevel", "error", "-i", video, "-vn", "-ac", "2", "-ar", String(rate), "-f", "f32le", "-"], { binary: true });
    const both = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + Math.floor(raw.byteLength / 8) * 8));
    const pcm = new Float32Array(both.length / 2);
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.max(Math.abs(both[2 * i]), Math.abs(both[2 * i + 1]));
    const db = (v) => (v > 0 ? 20 * Math.log10(v) : -120);
    const loudest = (from, until) => {
      let top = 0;
      for (let i = Math.max(0, from); i < Math.min(pcm.length, until); i++) top = Math.max(top, Math.abs(pcm[i]));
      return top;
    };
    let heard = 0;
    for (const c of film.cues) {
      const at = Math.round(c.t * rate);
      const before = loudest(at - 0.03 * rate, at);
      const after = loudest(at, at + 0.08 * rate);
      const floor = Math.max(before * 4, 10 ** (-60 / 20));
      let onset = null;
      for (let i = Math.round(at - 0.03 * rate); i < at + 0.1 * rate && i < pcm.length; i++) {
        if (i >= 0 && Math.abs(pcm[i]) > floor) {
          onset = ((i - at) / rate) * 1000;
          break;
        }
      }
      // A cue that lands in the tail of the one before cannot show an onset of its own; it is heard when the
      // level rises at its time.
      const masked = db(before) > -50;
      const ok = onset !== null ? onset > -5 && onset < 40 : masked && after > before;
      if (ok) heard++;
      console.log(`  ${ok ? "pass" : "FAIL"}  ${c.t.toFixed(2).padStart(6)} s  ${c.cue.padEnd(9)} before ${db(before).toFixed(1)} dB  after ${db(after).toFixed(1)} dB  onset ${onset === null ? (masked ? "in the tail of the cue before" : "none") : `${onset >= 0 ? "+" : ""}${onset.toFixed(1)} ms`}`);
    }
    verdict(heard === film.cues.length, `cues heard at their time: ${heard} of ${film.cues.length}`);
    const peak = db(loudest(0, pcm.length));
    verdict(peak <= -3 && peak >= -14, `track peak ${peak.toFixed(1)} dBFS (between -14 and -3)`);
    verdict(Math.abs(pcm.length / rate - film.duration) < 0.1, `sound track ${(pcm.length / rate).toFixed(2)} s for a ${film.duration} s film`);
  }
}
console.log(failures ? `${failures} checks failed` : "all checks passed");
process.exit(failures ? 1 : 0);
