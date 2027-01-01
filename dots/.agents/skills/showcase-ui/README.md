# showcase-ui

Films a real UI component, pattern or screen as a short presentation video, with interaction sounds, from your own running interface.

`showcase-ui` captures the component as it runs (its markup, its styles, its fonts), stages it as a film, and renders a 4K MP4. Nothing is redrawn: what the film shows is what you ship.

```text
/showcase-ui storyboard <component>   capture it, write the film, read it as stills and in a browser
/showcase-ui render <film folder>     render the 4K MP4 with its sound track, then check it
/showcase-ui sound <film folder>      change cues, timbre or level on the same picture, in seconds
/showcase-ui check <film folder>      verify a film and its video: rules, frames, each sound at its time
```

## What a film looks like

- Held close shots joined by cuts, 12 to 25 seconds in all.
- One tilted angle for every close shot, drawn without perspective, with a depth of field that puts the focus on what the user acts on.
- Black, white and grey, on a white or a black ground.
- The interface moving at product speed: typing, key presses, taps, a highlight that slides, lists that filter, states that change, with the component's own durations and curves.
- One short sound per user action, synthesized, in one of three timbres.
- A last wide shot: the whole component, flat, at rest.

The grammar is written as rules with numbers in [references/doctrine.md](references/doctrine.md), and the engine checks the ones that can be measured.

## What it covers, and what it does not

One surface per film: a component, a pattern or a screen, with the interactions of one story. A journey across several pages is not covered by this version. There is no pointer on screen: a click shows as the pressed state of the control. The track is made of interaction sounds only: no music, no voice.

## How it works

| Step | Script | Result |
| --- | --- | --- |
| Capture | `scripts/capture.mjs` | `snapshot.json`: the component in each state of the story, with its styles and fonts |
| Write | `film.js` | The story as times, shots, interactions and cues |
| Build | `scripts/build.mjs` | `index.html`: the film, playable in a browser, with sound |
| Read | `scripts/stills.mjs` | A still sheet, three stills per shot |
| Render | `scripts/render.mjs` | The MP4: parallel frame capture, a repair pass, the encode, the sound track |
| Check | `scripts/check.mjs` | The film's rules, the video's streams, a scan for broken frames, each cue found at its time |

A film is a pure function of time: the stills and every render worker draw the same frame, and the page plays it in any browser.

## Requirements

Node 18 or later, [Playwright](https://playwright.dev) with its Chromium, and `ffmpeg` with `ffprobe`. The skill installs nothing by itself.

## Try the example

[examples/command-menu/](examples/command-menu/) is a complete film of a small command menu: a page to capture, its capture plan, its film and the film's stylesheet.

```bash
# From a project where Playwright is installed. S is the path of this skill.
S=skills/showcase-ui
node $S/scripts/capture.mjs --plan $S/examples/command-menu/capture.json --out showcase/command-menu
node $S/scripts/build.mjs --snapshot showcase/command-menu/snapshot.json --film $S/examples/command-menu/film.js --css $S/examples/command-menu/film.css --page showcase/command-menu/index.html
node $S/scripts/stills.mjs --page showcase/command-menu/index.html     # showcase/command-menu/stills/sheet.png
node $S/scripts/render.mjs --page showcase/command-menu/index.html --out showcase/command-menu/command-menu.mp4
node $S/scripts/check.mjs  --page showcase/command-menu/index.html --video showcase/command-menu/command-menu.mp4
```

Open `showcase/command-menu/index.html` in a browser to play the film before rendering it.

## Install

The whole collection installs at once, see the [collection README](../../README.md#install). This skill alone:

```bash
npx skills add noemuch/skills --skill showcase-ui
```

Plugin users invoke it with the plugin prefix: `/grounded:showcase-ui`.

## Credits

The interaction sounds are synthesized by [ruido](https://github.com/AnaArsonist/ruido), vendored under its MIT license. [CREDITS.md](CREDITS.md) names its authors and the projects it builds on, and the license of the font the example ships.
