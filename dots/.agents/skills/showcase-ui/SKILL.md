---
name: showcase-ui
description: Films a real UI component, pattern or screen as a short presentation video. Captures the running interface with its own markup, styles and fonts, stages it as held close shots joined by cuts under one tilted angle with depth of field, plays its interactions at product speed, scores each user action with an interaction sound, and renders a 4K MP4 that is checked frame by frame and cue by cue. Use when the user asks to showcase, present, film or demo a component or a screen, to make a product video, a launch clip, a motion teaser or a social video of an interface, to add interaction sounds to such a film, or to check or re-score a film made with this skill.
license: MIT
---

# Showcase UI

This skill turns one surface of a running interface into a film: a component, a pattern or a screen, with the interactions that tell one story. It storyboards, renders, scores and checks, one action per run. A journey across several pages is out of scope for this version: film one surface per run.

## The doctrine in ten lines

1. **The interface is real.** The film is built from a capture of the running component: its markup, its stylesheets, its fonts. Nothing is redrawn.
2. **One story.** One user goal, from the first action to the result on screen, in 12 to 25 seconds.
3. **Black, white and grey.** The stage is the ground colour and the film is monochrome. Keep the source colours only when a colour is the state the story is about.
4. **Held shots, hard cuts.** 4 to 6 shots of 2 to 9 seconds. A cut lands on the ground and the next shot comes up out of it in 0.45 s.
5. **One angle.** Every close shot shares one tilted view, drawn without perspective. The opening may sit flatter. The only wide shot is the last one: flat, pulling back to rest.
6. **The camera drifts.** A shot zooms by less than 1.25x and travels less than 30% of the frame. It never pans to the next subject: it cuts.
7. **Focus says where to look.** One focus point per shot, on what the user acts on. Everything else falls out of focus and into the ground.
8. **The interface moves at product speed.** Durations and curves come from the component's own tokens. A key pressed takes a tint. A control under a pointer sinks and comes back.
9. **One moment, one sound.** One cue per visible user action or per answer of the interface, the same cue for the same action, nothing on a cut, a camera move or a fade.
10. **A film is a function of time.** The player, the stills and the render read the same page at a time `t`. Read stills before rendering; never render to find out.

Each line has its numbers and its check in [references/doctrine.md](references/doctrine.md).

## Route the request

Read the first word of `$ARGUMENTS`. No argument means `storyboard`.

| Action | Invocation | Writes | Load |
| --- | --- | --- | --- |
| `storyboard` | `storyboard <component or URL>` | A film folder: capture, `film.js`, the playable page, the still sheet | [actions/storyboard.md](actions/storyboard.md) |
| `render` | `render <film folder>` | The MP4 with sound, and the silent picture beside it | [actions/render.md](actions/render.md) |
| `sound` | `sound <film folder>` | The MP4 again, with a new track on the same picture | [actions/sound.md](actions/sound.md) |
| `check` | `check <film folder>` | Nothing: a pass or fail report | [actions/check.md](actions/check.md) |

Load the action file before taking any step. Load a reference only when the action file names it. `render` on a folder with no storyboard runs `storyboard` first and stops for the user's yes.

## Hard rules

1. **Capture, never redraw.** The subject is the user's running component. A `film.css` may hide what does not belong in the shot (a debug badge, a scrollbar) and stop an animation the film draws itself; it never restyles the component.
2. **The capture is private until the user says otherwise.** `snapshot.json` and the built page hold the component's markup, styles, fonts and on-screen data. Write the film folder where the user names it, propose to ignore it in git, and commit or publish nothing from it without a yes.
3. **Ask for the story's content.** The text typed, the rows shown and the names on screen are the user's call. When the page shows personal or client data, ask what replaces it before capturing.
4. **Stills before render.** Build the page, render the still sheet, read it, fix the film, and only then render. A still sheet takes seconds, a 4K render minutes.
5. **The engine stays as shipped.** A film is `film.js` and an optional `film.css`. Edit nothing under `scripts/engine/`. What the kit lacks is written in the film's own `frame()` and named in the report as a gap.
6. **Every problem the engine reports is fixed or justified.** An error blocks the render. A warning that stays is quoted in the report with its reason.
7. **States come from the capture.** Every state the film shows was captured from the running component. A state the capture cannot reach is reported, never drawn by hand.
8. **Sound follows the cue table.** Cues are declared in `film.js` and rendered offline. Add no audio file, no music and no sound on a cut. Scrolling is silent unless the user asks for it.
9. **Credits travel with the code.** Keep [CREDITS.md](CREDITS.md) and `scripts/vendor/ruido/LICENSE` with any copy of the scripts. The built page carries the notice of the sound library.
10. **Done means checked.** A film is delivered with the output of `scripts/check.mjs` on the final MP4, all checks passing.

## Requirements

Node 18 or later, Playwright with its Chromium, `ffmpeg` and `ffprobe` on the path. Verify before the first step:

```bash
node --version; ffmpeg -version | head -1; ffprobe -version | head -1
node -e 'require.resolve("playwright"); console.log("playwright found")'
```

The scripts find Playwright in the current project, or in the folder named by `SHOWCASE_PLAYWRIGHT`. When a tool is missing, name it with its install command (`npm i -D playwright`, then `npx playwright install chromium`) and install nothing without a yes.

## Scripts

Run from the root of the user's project, where Playwright is installed, and address the scripts by their path. In Claude Code the skill's directory is `${CLAUDE_SKILL_DIR}`; every `scripts/<name>.mjs` below and in the action files stands for `${CLAUDE_SKILL_DIR}/scripts/<name>.mjs`.

```bash
node scripts/capture.mjs --plan <film folder>/capture.json   # the component in each state: snapshot.json, ref-<state>.png
node scripts/build.mjs   --dir <film folder>                 # index.html: the film, playable in a browser
node scripts/stills.mjs  --dir <film folder>                 # stills/sheet.png: three stills per shot; --flat, --times
node scripts/render.mjs  --dir <film folder> --out <file.mp4>  # frames, repair, encode, sound; --scale 1 for a fast proof
node scripts/sound.mjs   --dir <film folder> --video <silent.mp4> --out <file.mp4>   # a new track on the same picture
node scripts/check.mjs   --dir <film folder> --video <file.mp4>  # film rules, streams, broken frames, each cue at its time
```

`capture.mjs` reads the running page and writes only into the film folder. `check.mjs` writes nothing. Every script prints plain text and exits 1 on a failure it names.

## Reference map

| File | Load when |
| --- | --- |
| [doctrine.md](references/doctrine.md) | Planning the story and the shots; answering any "why" about the grammar |
| [capture.md](references/capture.md) | Writing `capture.json`; a state or a font is missing from the capture |
| [film-api.md](references/film-api.md) | Writing `film.js`: the film definition, the stage object, channels |
| [camera.md](references/camera.md) | Placing shots: angle, zoom, drift, focus, cuts, the last wide shot |
| [interactions.md](references/interactions.md) | Typing, key presses, taps, a moving highlight, lists that change, scrolling, state changes |
| [sound.md](references/sound.md) | Choosing cues, timbre and level; custom cues; the optional scroll sound |
| [troubleshooting.md](references/troubleshooting.md) | A script fails, the subject is misplaced, frames break, a cue is not heard |

[templates/film.js](templates/film.js) and [templates/capture.json](templates/capture.json) are starting points. [examples/command-menu/](examples/command-menu/) is a complete film to read and to run.

## Before you finish

| Check | Pass condition |
| --- | --- |
| Story | One user goal, stated in one sentence in the report, 12 to 25 s |
| Stills read | The report names the still sheet and what was fixed after reading it |
| Engine problems | `check.mjs` prints `0 errors`; each warning left is quoted with its reason |
| Video | `check.mjs --video` prints `all checks passed` on the delivered MP4 |
| Privacy | Nothing from the film folder was committed or published without a yes |
| Engine | `git status` shows no change under `scripts/engine/` |
