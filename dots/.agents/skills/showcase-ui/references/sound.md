# Sound

How a film sounds: which cue answers which action, at what level, in which timbre, and how to add a cue of the film's own. Load it when writing the `cues` of a `film.js` or running the `sound` action. The sounds are synthesized by ruido, vendored in `scripts/vendor/ruido/` and credited in [CREDITS.md](../CREDITS.md). No audio file is used.

## The cue table

A cue names the job of the moment, not the control that triggered it.

| Cue | Use it for | In a film |
| --- | --- | --- |
| `type` | One character entering a field | From `kit.type`, one per key |
| `select` | A choice made or a selection moved: an arrow key, Enter on a row, a radio, an option picked | From `kit.glide` and `kit.press` |
| `tap` | A button pressed with a pointer | Written by hand at the time of `kit.tap` |
| `toggle` | A switch or a checkbox changing side | Written by hand |
| `open`, `close` | A surface that opens or closes because the user asked: a menu, a dialog, a panel | Written by hand |
| `success` | A task that finishes well: saved, sent, exported | At the time the result shows |
| `warning`, `error` | A result that needs attention; a failure | At the time the message shows |
| `notify` | Something arriving that the user did not ask for | At the time it shows |
| `loading` | A wait the user watches | Rarely: a wait in a film is cut short |

```js
const cues = [
  ...typing.cues,
  ...highlight.cues,
  ...pressed,
  { t: T.done, cue: "success", emphasis: "subtle", volume: 0.6 },
];
```

| Field | Value | Default |
| --- | --- | --- |
| `t` | Seconds | Required |
| `cue` | One of the eleven, or a cue the film defines | Required |
| `emphasis` | `subtle`, `normal`, `strong`. Emphasis rearranges the cue: `subtle` drops its ornaments | `subtle` |
| `pitch` | Semitones up or down | 0 |
| `pan` | -1 left to 1 right | 0 |
| `volume` | A gain on this cue | 1 |

## Rules

1. One cue per visible event: an action of the user, or the interface's answer to it. A change the viewer does not see gets no sound.
2. The same kind of action gets the same cue, everywhere in the film. Moving a selection with an arrow and confirming it with Enter are the same job: both `select`.
3. Every cue is `subtle`. Give `normal` to one cue at most, the result of the story.
4. Nothing on a cut, on a camera move, on a fade, on the first or the last frame. The engine warns within 0.1 s of a cut.
5. Two cues stand 60 ms apart at least. A burst of typing is the one place where cues follow each other closely; the pitch and pan cycle of `kit.type` keeps two keys from sounding alike.
6. Hover, focus and scrolling are silent.
7. Sound never carries a fact alone: what a cue says is also on screen at that time.
8. The answer of the interface is quieter than the action that asked for it when both sit in one shot: `volume: 0.6` on a `success` that follows a `select`.

## Timbre and level

| Timbre | Character | Fits |
| --- | --- | --- |
| `wood` | Marimba and wood blocks, a warm damped room | The default: calm, close |
| `glass` | Glass bars, small knocks, air | A lighter, brighter product |
| `synth` | FM bells and sweeps, an echo on outcomes | A technical or playful product |

The film names its timbre (`timbre`); `--timbre` overrides it for one run. The three timbres are matched in loudness, so a film can be compared across them: render one file per timbre and let the user pick by ear.

The track is 48 kHz stereo. `scripts/sound.mjs` renders each cue offline at its own time, sums them, and scales the track so that its loudest sample sits at -8 dBFS (`--peak`). Keep -8: it leaves room for the platform's own loudness processing. `check.mjs --video` accepts -14 to -3.

## What is measured, and what is not

`scripts/sound.mjs` prints, for each cue, its length, its onset and its peak. `scripts/check.mjs --video` decodes the final file and finds each cue at its time. Neither hears: whether the track is pleasant, and whether a level is right for the user's taste, is theirs to judge. Say so in the report.

## A cue of the film's own

When no cue of the eleven names the job, define one in the film. It is added to each timbre, so it rings in that timbre's room.

```js
showcase.film({
  cues: (ruido) => ({
    detent: {
      gain: 1.8,
      minInterval: 0.02,
      vary: { pitch: 0.05, level: 0.18 },
      layers: [ruido.tick(1500, { q: 2.4, decay: 0.006, peak: 0.1 }), ruido.knock(170, { decay: 0.014, peak: 0.07 })],
    },
  }),
  // ...
});
```

`ruido` exposes the layer builders `tone`, `fm`, `noise`, `struck`, `materials`, `knock`, `tick`, `click`, `air` and `thud`. A cue is `{ layers, gain, minInterval, vary, effects }`. Keep a custom cue shorter and quieter than `tap`. A cue name that is neither one of the eleven nor defined here is the `cue-name` error.

## The optional scroll sound

Scrolling is silent by default, and the sound library leaves it silent too. Add it only when the user asks for it, and say that it is an addition.

```js
const pane = kit.scroll($(".preview"), { t: 14.6, dur: 1.4 }, { fade: 28, detents: 5 });
const cues = [...others, ...pane.ticks.map((t) => ({ t, cue: "detent", emphasis: "subtle", volume: 0.5 }))];
```

`detents` asks for that many cue times spread evenly over the distance of the first move, so they follow the speed of the scroll. One detent per row of content that passes, 3 to 6 in all, each at half the level of a `select`, with the `detent` cue defined above.
