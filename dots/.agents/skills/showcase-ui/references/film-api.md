# Film API

Every name a `film.js` can use: the film definition, the stage object `s`, channels, and what the built page exposes to the scripts. Load it when writing or reading a film. Shots are detailed in [camera.md](camera.md), interaction helpers in [interactions.md](interactions.md), cues in [sound.md](sound.md).

## The film definition

A film file makes one call. The film is the single source of truth for its size, duration and frame rate: no script takes them as arguments.

```js
showcase.film({
  title: "Command menu",
  format: "square",
  ground: "white",
  color: "mono",
  timbre: "wood",
  setup(s) { return { /* geometry, kept as s.M */ }; },
  timeline(s) { return { duration, shots, cues, scenes }; },
  frame(t, s) { /* what the kit does not cover */ },
});
```

| Field | Value | Default |
| --- | --- | --- |
| `title` | Shown in the player, used as the storage key of the playhead | The captured page title |
| `format` | `square` (1080 x 1080), `wide` (1920 x 1080), `tall` (1080 x 1920), or `[width, height]` | `square` |
| `ground` | `white`, `black`, or a CSS colour in any notation (`#0b0b0d`, `oklch(0.2 0 0)`) | `white` |
| `color` | `mono` or `source` | `mono` |
| `fps` | 30 or 60 | 60 |
| `timbre` | `glass`, `wood` or `synth`: the timbre the render uses unless told otherwise | `wood` |
| `frameless` | `true` removes the contact shadow under the subject | `false` |
| `mount` | Name of the captured state mounted at the start | The first state of the capture |
| `glyphs` | A string of characters the film types that no captured state contains, so their font is loaded before the first frame | None |
| `cues(ruido)` | Returns the film's own cues by name, see [sound.md](sound.md#a-cue-of-the-films-own) | None |
| `setup(s)` | Runs once with the camera at rest. Returns the measures the film needs; they come back as `s.M`. May be async | `{}` |
| `timeline(s)` | Runs once after `setup`. Declares every interaction and returns the film | Required |
| `frame(t, s)` | Runs at every frame after the kit's own hooks | None |

## What `timeline` returns

| Field | Value |
| --- | --- |
| `duration` | Seconds. The last shot ends here |
| `shots` | The shots in order, end to end: see [camera.md](camera.md#a-shot) |
| `cues` | `[{ t, cue, emphasis, pitch, pan, volume }]`: see [sound.md](sound.md#the-cue-table) |
| `scenes` | `[[name, time]]`: the jump buttons of the player. No effect on the render |

## The stage object

`s` is passed to `setup`, `timeline` and `frame`.

| Name | What it is |
| --- | --- |
| `s.W`, `s.H`, `s.fps` | The film's size in pixels and its frame rate |
| `s.subject` | The mounted component: the element the capture's `subject` selector matched |
| `s.$(selector, root = subject)` | First match inside the subject; the subject itself when it matches |
| `s.$$(selector, root = subject)` | Every match, as an array |
| `s.states` | The capture: `s.states[name]` has `html`, `rect`, `parts`, `extras`, `styles`. See [capture.md](capture.md#what-a-state-holds) |
| `s.html(markup)` | Builds an element from captured markup |
| `s.settle(el)` | Gives the elements under `el` the scroll position they were captured at. The kit calls it; call it after inserting captured markup by hand |
| `s.rect(el)` | `{ x, y, w, h, cx, cy }` of an element in world pixels. `setup` and `timeline` only: it throws in `frame` |
| `s.token(name, fallback)` | A custom property of the subject, as text |
| `s.seconds(name, fallbackMs)` | A duration token in seconds, read from `150ms` or `0.15s` |
| `s.curve(name, [x1, y1, x2, y2])` | An easing function from a `cubic-bezier()` token, or from the fallback |
| `s.init`, `s.to`, `s.val`, `s.cut`, `s.has` | Channels, below |
| `s.bind`, `s.show`, `s.hide` | Elements driven by channels, below |
| `s.onFrame(fn)` | Adds `fn(t)` to the frame hooks. The state helpers (`become`, `attr`, `swap`) run before every other hook of a frame |
| `s.E`, `s.bezier(x1, y1, x2, y2)`, `s.clamp(v, min = 0, max = 1)` | Easings and helpers |
| `s.ISO` | `{ pitch: 46, yaw: -21 }`: the tilted view, spread into a shot |
| `s.fitZ(margin = 0.085)` | The zoom at which the whole subject sits in the frame with that share of the frame free on each side |
| `s.kit` | The interaction helpers: [interactions.md](interactions.md) |
| `s.M` | What `setup` returned; a place for the film's own handles |
| `s.fx` | A layer over the subject, in world pixels, for what the film adds (the caret lives there) |
| `s.mount`, `s.world` | The box that holds the subject, and the layer the camera moves |
| `s.ruido` | The sound library, for custom cues |
| `s.problem(level, rule, text)` | Reports a problem the way the engine does; `level` is `error` or `warn` |

World pixels are the pixels of the stage at zoom 1, origin at its top left. The subject is centred on the stage at the size it had on its page.

## Channels

A channel is a named value over time. A film writes channels in `timeline` and reads them in `frame`; the kit does both for its helpers.

```js
s.init("ring", 0);                          // the value before any move
s.to("ring", 9.3, 1.2, 0.84, s.E.sine);     // from 9.3 s, over 1.2 s, to 0.84
s.to("ring", 10.5, 0.3, 1);                 // starts from the value the channel has at 10.5 s
const k = s.val("ring", t);                 // in frame
```

- `s.to(name, start, duration, target, ease = E.out)`. A move starts from the value the channel has at its start, so two moves that overlap stay continuous. A duration of 0 is a step.
- Write a channel in time order. An earlier write after a later one is the `channel-order` error.
- `s.cut(name, t)` forgets the moves of a channel that start after `t`, for a move that takes over from one not yet started.
- A channel never initialised rests at 0, except names ending in `.o` and `.s`, which rest at 1.

## Elements driven by channels

`s.bind(el)` returns the key of the element, the same one at every call. `s.bind(el, "name")` gives it one more key, of your choice. From then on the element follows five channels of each of its keys at every frame:

| Channel | Drives | Rest |
| --- | --- | --- |
| `<key>.o` | Opacity; the element is hidden at 0 | 1 |
| `<key>.x`, `<key>.y` | Translation in pixels | 0 |
| `<key>.s` | Scale | 1 |
| `<key>.b` | Blur in pixels | 0 |

```js
const badge = s.bind(s.$(".badge"));
s.init(`${badge}.o`, 0);
s.show(badge, 6.2);                 // arrives over 0.7 s: up 8 px out of a 6 px blur
s.hide(badge, 9.0);                 // leaves in 0.25 s into a 5 px blur
s.to(`${badge}.s`, 7.0, 0.3, 1.04); // any channel can also be written directly
```

`s.show(key, t, { d = 0.7, y = 8, x = 0, b = 6, s = 1 })` and `s.hide(key, t, d = 0.25, blur = 5)`. Use them only for what the component itself brings in or out; the film adds no entrance of its own.

An element with several keys combines them: opacities and scales multiply, offsets and blurs add. Two helpers on one element (`tap` and `fadeThrough`, `reflow` and `tap`) therefore compose, in any order. The channels compose with what the element's own styles give it (an opacity of 0.5, a `translate`, a `transform`, a `filter`), and what it carried inline comes back whenever its channels are at rest. `s.has(name)` says whether a channel exists, and `s.cut(name, t)` drops its moves that start after `t`.

## Easings

`s.E.lin`, `out` (cubic), `outQ` (quartic), `outX` (exponential), `inOut` (cubic), `inOutQ` (quintic), `sine`. `s.bezier(x1, y1, x2, y2)` builds any CSS curve. Prefer `s.curve("--token", fallback)` so the film follows the component.

## Inside `frame`

`frame(t, s)` sets styles from `t` and nothing else. Keep it for what the kit has no helper for: a ring that fills, a colour that fades between two captured values, a morph of the component's own.

```js
frame(t, s) {
  const ring = s.M.status.querySelector(".arc");
  ring.style.strokeDashoffset = (1 - s.val("ring", t)).toFixed(4);
}
```

Read no clock, keep no variable from one frame to the next, and call no `rect()`. Query elements from handles kept in `s.M`.

## The built page

`scripts/build.mjs` writes one self-contained `index.html`. Opened in a browser it plays the film with its sound.

| Control | Does |
| --- | --- |
| Space, the play button | Play, pause |
| Left and right arrows | Step 0.5 s; with Shift, one frame |
| `0` | Back to the start |
| The scene buttons | Jump to a scene |
| `0.5x`, `Sound`, the timbre list | Half speed, mute, compare timbres |
| The badge `n to fix` | The engine's problems; hover it to read them |

| Query | Shows |
| --- | --- |
| `?bare` | The stage alone at its own size: what the render captures |
| `?bare&flat` | The same with the camera, the lens and the fades off: the component's state at a time |

A captured style that depends on the window (a media query, a viewport unit) reads the browser window in the player. The stills and the render open the page at the film's own size and in the colour scheme of the capture: they are the reference.

The scripts drive the page through `window.__film`: `ready`, `failed`, `title`, `W`, `H`, `fps`, `duration`, `seek(t)`, `frame(t)`, `cues`, `cuts`, `shots`, `scenes`, `timbre`, `themes`, `problems`, `val(name, t)`, `M`. A film never reads it.
