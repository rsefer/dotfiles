# Action: check

Purpose: say whether a film, and a rendered video of it, are what the film says they are. Read-only: it writes nothing and changes no file.

## Inputs

- The film folder, with `index.html`.
- Optional: the rendered MP4.

## Steps

1. Run the check:

   ```bash
   node scripts/check.mjs --dir <film folder>                      # the film alone
   node scripts/check.mjs --dir <film folder> --video <file.mp4>   # the film and its video
   ```

2. Read the output line by line. It carries, in this order:

   | Line | What it proves |
   | --- | --- |
   | `film:` and one line per shot | The size, duration, frame rate, shots with their angle and zoom, as the engine reads them |
   | `film checks` | The rules of [references/doctrine.md](../references/doctrine.md#what-the-engine-checks): errors and warnings, each with its rule name |
   | `page errors` | No script error while the page loaded |
   | `size`, `frame rate`, `frames` | The video stream matches the film |
   | `frame scan` | No frame stands apart from the two around it, which is how a frame captured half drawn shows |
   | One line per cue | The cue starts in the decoded track at its time (between 5 ms early and 40 ms late), or raises the level when it falls in the tail of the cue before |
   | `track peak`, `sound track` | The loudest sample sits between -14 and -3 dBFS and the track is as long as the film |

3. For each failed line, name the cause from [references/troubleshooting.md](../references/troubleshooting.md) and the action that fixes it: `storyboard` for a film rule, `render` for a frame, `sound` for a cue or a level.
4. When the user asks whether the film follows the doctrine beyond what the engine checks, read a still sheet (`node scripts/stills.mjs --dir <film folder> --out <a temporary folder>` writes outside the film folder) and apply the reading list of [actions/storyboard.md](storyboard.md#reading-list-for-the-stills). Say which rows were read by eye.

## Stop conditions

- No `index.html` in the folder: the film was never built; name `storyboard`.
- The video was rendered from another version of the film (the frame count or the size differs): say so; the cue and frame lines mean nothing until it is rendered again.

## Completion criteria

- Every line of the output is reported as pass, fail or warning, with nothing summarised away.
- The verdict is the script's own last line: `all checks passed` or `<n> checks failed`.

## Output format

```text
Film: <title>, <width> x <height>, <duration> s, <fps> fps, <n> shots, <n> cues
Verdict: <all checks passed | n checks failed>

| Check | Result | Evidence |
| --- | --- | --- |

Fix with: <action and the line it fixes, one per failure>
Read by eye: <rows of the reading list, when asked>
```
