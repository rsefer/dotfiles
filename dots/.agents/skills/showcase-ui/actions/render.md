# Action: render

Purpose: render a storyboarded film to an MP4 with its sound track, and prove the file is right. It writes the MP4, the silent picture beside it and a frame folder it removes at the end.

## Inputs

- The film folder, with `index.html` built by `storyboard`.
- Optional: the output path (default `<film folder>/film.mp4`), `--scale` (2 by default: a 1080 film renders at 2160, which is 4K for the square and wide formats), `--timbre`, `--peak`, `--frames <folder>` (where the frames are written while the render runs; an empty or a new folder, by default one beside the output).

## Steps

1. Run the film checks. An error stops the action; send the user back to `storyboard`.

   ```bash
   node scripts/check.mjs --dir <film folder>
   ```

2. Measure the machine and the disk: cores, free memory, free space in the output folder. One 4K browser holds about 0.75 GB; a 4K frame on a white ground is about 0.3 MB on disk, more on a busy picture. `render.mjs` picks its worker count from the cores and 85% of the free memory, 16 at most. Pass `--workers <n>` to use fewer when other jobs run on the machine.
3. Render in the background with a log, so a closed session does not stop it:

   ```bash
   nohup node scripts/render.mjs --dir <film folder> --out <file.mp4> > <film folder>/render.log 2>&1 &
   ```

   A render is minutes of work: an 18.6 s film at 60 fps is 1116 frames, about 9 minutes at `--scale 1` and 30 minutes at `--scale 2` on a 16-core machine. Use `--scale 1` when the user asks for a fast proof.
4. Read the log when the process ends. It names four stages: the frames, the repair rounds, the encode, the sound. The repair renders again every frame whose weight or picture stands out from its neighbours, until two renders of each agree.
5. On `frames still change between two renders`, run the same command with half the workers. The frames on disk are kept as long as the film page has not changed, so the run resumes.
6. Check the file against the film:

   ```bash
   node scripts/check.mjs --dir <film folder> --video <file.mp4>
   ```

7. Look at the file itself. Extract one frame per shot and the frame of each action, and read them:

   ```bash
   ffmpeg -loglevel error -y -i <file.mp4> -vf "select='eq(n,150)+eq(n,420)+eq(n,700)',scale=720:-1,tile=3x1" -frames:v 1 <film folder>/frames.png
   ```

8. Report in the format below.

## Stop conditions

- `check.mjs --dir` reports an error: stop, name it, do not pass `--force` unless the user asks for the render anyway.
- Less than 4 GB of free memory: lower `--workers` before starting; stop when one worker does not fit.
- The frame scan or a cue check fails on the final file after one more run with fewer workers: stop and report the failing frames or cues with the check's own lines. Deliver nothing as final.
- The film page changed after the storyboard was approved: say so and show the new still sheet before rendering.

## Completion criteria

- `<file.mp4>` exists with one video stream at the film's size times the scale, the film's frame rate and frame count, and one audio stream when the film has cues.
- `check.mjs --video` prints `all checks passed`.
- The extracted frames were read and show the shots of the storyboard.

## Output format

```text
File: <file.mp4> (<width> x <height>, <fps> fps, <duration> s, <size> MB)
Picture alone: <file>.silent.mp4 (the source for a new sound track)
Render: <n> frames, <n> workers, <n> repair rounds, <n> frames rendered again
Sound: timbre <name>, <n> cues, track peak <n> dBFS
Checks: <the last lines of check.mjs --video>
Not verified: <what no check covers, for example how the track sounds to an ear>
```
