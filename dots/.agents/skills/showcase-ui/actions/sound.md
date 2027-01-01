# Action: sound

Purpose: change the sound of a rendered film without rendering the picture again. A change of cue, timbre or level takes seconds: the video stream is copied.

## Inputs

- The film folder, and the silent picture `render` left beside the film (`<file>.silent.mp4`).
- What to change: a cue (added, removed, renamed, moved), the timbre (`glass`, `wood`, `synth`), the level, a custom cue, the optional scroll sound.

## Steps

1. Load [references/sound.md](../references/sound.md). Restate the change as rows of the cue table: time, cue, the action it answers.
2. Hold the change to the rules of the cue table: one cue per visible action or answer, the same cue for the same kind of action, no cue within 0.1 s of a cut, 60 ms at least between two cues. A request that breaks a rule is answered with the rule and the nearest version that keeps it; apply the user's version when they confirm it, and quote the engine's warning in the report.
3. Edit the cues in `film.js`, in `timeline`. A cue that belongs to an interaction comes from its helper (`type().cues`, `glide().cues`, `press()`); keep it there so it moves with the action.
4. Rebuild the page and run the film checks:

   ```bash
   node scripts/build.mjs --dir <film folder>
   node scripts/check.mjs --dir <film folder>
   ```

   The picture of the film must not have changed: change cues only. A change of timing or of picture needs `render`.
5. Score the picture again:

   ```bash
   node scripts/sound.mjs --dir <film folder> --video <file>.silent.mp4 --out <file.mp4> --timbre wood --peak -8
   ```

   The script prints each cue with its length, its onset and its peak.
6. To compare timbres, write one file per timbre (`<name>-glass.mp4`, `<name>-wood.mp4`, `<name>-synth.mp4`) and let the user pick by ear.
7. Check the file and report:

   ```bash
   node scripts/check.mjs --dir <film folder> --video <file.mp4>
   ```

## Stop conditions

- No silent picture exists: run `render`.
- The change moves an action in time or adds one: that is a change of picture; say so and run `storyboard` then `render`.
- The user asks for music, a voice or an audio file: out of scope. The track is made of interaction cues only.

## Completion criteria

- `check.mjs --video` prints `cues heard at their time: n of n` with n the number of cues, and a track peak between -14 and -3 dBFS.
- The video stream of the new file is the stream of the silent picture (`sound.mjs` copies it).

## Output format

```text
File: <file.mp4>
Timbre: <name>, track peak <n> dBFS

| Time | Cue | For | Changed |
| --- | --- | --- | --- |

Checks: <the cue lines and the last lines of check.mjs --video>
Not verified: how the track sounds to an ear. The levels and the timing are measured.
```
