# Doctrine

The grammar of a showcase film, with the number behind each rule and how it is verified. Load it before planning a story or a shot list. The engine checks the rules that can be measured; the others are read on the still sheet.

## The interface is real

The film shows the component the user ships. `scripts/capture.mjs` copies its markup in each state, every stylesheet of its page and the fonts and images that page loaded; the film mounts that copy. A redrawn interface drifts from the product on the first release and shows a product that does not exist.

- The subject keeps its own size, in CSS pixels. The camera does the zooming.
- A `film.css` may remove what does not belong in a shot (a debug badge, a scrollbar, a focus ring left by the capture) and stop an animation of the component that the film draws itself from a channel. It never changes a colour, a spacing or a type size of the component. A component that does not look right is fixed in the product, then captured again.
- Every state on screen was captured. See [capture.md](capture.md).

## One story

A film follows one user goal from the first action to the result: search and run a command, answer two questions, pick a date. 12 to 25 seconds, 3 to 8 user actions. The story fixes everything else: each beat gets one shot, each action one cue.

Write the story as a table of marks, in seconds, at the top of `film.js`. Every shot, move and sound is placed from that table, so moving one beat moves what depends on it.

## Black, white and grey

| Setting | Value | Use |
| --- | --- | --- |
| `ground` | `white` (`#ffffff`), `black` (`#060607`), or a CSS colour | The colour of the stage and of everything out of focus. Match the component's theme: a dark component on the black ground |
| `color` | `mono`: `grayscale(1)` on the stage | The default |
| `color` | `source` | Only when a colour is the state the story is about: a status that turns, a validation error |

The subject stands on the ground with a faint contact shadow and no frame around it. `frameless: true` removes the shadow for a subject that carries its own.

## Held shots, hard cuts

| Rule | Number | Check |
| --- | --- | --- |
| Shots in a film | 4 to 6 | Read the shot list |
| Length of a shot | 2 to 9 s, most between 3 and 5 | `held-shot` warning |
| Join | A cut. The shot before ends on its last frame; the next comes up out of the ground in 0.45 s (`fadeIn`) | Built in |
| First shot | Comes up in 1.5 s | `fadeIn: 1.5` |
| Last shot | Comes up in 0.7 s, leaves into the ground in 0.9 s | `fadeIn: 0.7`, `fadeOut: 0.9` |
| Shots end to end | Each starts where the one before ends; the last ends at the duration | `shots-contiguous` error |

No dissolve between two shots, no whip, no camera move that carries the eye from one subject to the next. To go somewhere else, cut. A cut placed 0.2 to 0.4 s after an action lets the action's result open the next shot.

## One angle

| View | Pitch | Yaw | Use |
| --- | --- | --- | --- |
| The tilted view, `s.ISO` | 46 | -21 | Every close shot between the first and the last |
| The opening view | 36 | -8 | The first shot, when it reads a line of text |
| Flat | 0 | 0 | The last shot, wide |

The plane is turned and tipped, then drawn without perspective: parallel edges stay parallel and a close shot keeps its edge. A tilted view sits between 30 and 60 degrees of pitch (`angle` warning). The shots between the first and the last share one angle (`one-angle` warning). A film may choose another tilted view than `s.ISO`; it then uses that one everywhere.

## The camera drifts

Inside a shot the camera only drifts: a slow, constant move from `a` to `b` over the whole shot.

| Rule | Number | Check |
| --- | --- | --- |
| Zoom over a shot | A ratio of about 1.08, under 1.25 | `drift` warning |
| Travel over a shot | A few pixels of the subject; under 30% of the frame width on screen | `drift` warning |
| Close shots | Zoom 3.5 to 5.5: the subject of the shot fills a third to a half of the frame | Read the stills |
| The wide shot | From 1.17 times the rest zoom down to the rest zoom (`s.fitZ()`), eased out | Template |

## Focus says where to look

A tilted shot has a lens. One point is in focus; a band of 110 to 150 pixels around it stays sharp (`d0`); beyond it the picture blurs with distance and sinks into the ground. A tilted shot with a lens and no focus point is an error (`focus`).

- The focus sits on what the user acts on: the caret, the highlighted row, the key, the control.
- When the subject moves, the focus follows it: `focus: (t) => point`.
- When the story moves the eye once inside a shot, the focus racks once: `f`, `f2`, `rack: [delay, duration]`.
- The flat wide shot has no lens.

## The interface moves at product speed

The film plays the component's own motion: its durations and curves, read from its tokens with `s.seconds()` and `s.curve()`, or from its source when it has no token. It adds no entrance, no bounce and no stagger the product does not have.

| Event | In the film | Why |
| --- | --- | --- |
| A key pressed | The key hint, or the control the key triggers, takes a tint for the length of the press (`kit.press`) | A key is not a button under a finger: nothing sinks |
| A control clicked or tapped | It sinks to 0.96 of its size in 0.1 s and comes back in 0.45 s (`kit.tap`); 0.98 to 0.985 for a wide row | A pointer presses a surface |
| A selection that moves | One highlight slides from row to row in 0.25 s (`kit.glide`) | The eye follows one surface |
| A state that changes | It changes at the action's time, with the transition the component has | No motion is invented |

There is no pointer on screen: a click shows as the pressed state of the control.

## One moment, one sound

Sound confirms what the viewer sees the user do. [sound.md](sound.md) holds the cue table and the levels.

| Rule | Number | Check |
| --- | --- | --- |
| A cue answers a visible user action, or the interface's answer to it | One cue per event | Read the cue table |
| The same kind of action gets the same cue | Arrow keys and Enter both `select`, every button `tap` | Read the cue table |
| Two cues apart | 60 ms at least | `one-moment-one-sound` warning |
| A cue and a cut apart | 0.1 s at least; nothing on a camera move or a fade | `no-sound-on-a-cut` warning |
| Scrolling, hover, focus | Silent | Opt-in only, see [sound.md](sound.md#the-optional-scroll-sound) |
| Track peak | -8 dBFS | `check.mjs --video` |

## A film is a function of time

`frame(t)` draws the whole picture from the time alone: no state carried from the frame before, no clock of the browser. This is what lets the stills, the player and sixteen parallel render workers agree on every frame. Inside the stage the transitions of the subject are off and its animations are held where they end, for that reason; the film drives every change through channels.

Consequences to apply:

- Never read `Date`, `performance.now()` or `requestAnimationFrame` in a film.
- Write channels in time order (`channel-order` error).
- Read geometry in `setup` and `timeline`, never in `frame` (`rect()` throws there).

## What the engine checks

`scripts/check.mjs`, `scripts/stills.mjs` and `scripts/render.mjs` print these. An error blocks the render; a warning is fixed or justified in the report.

| Rule | Level | Fires when |
| --- | --- | --- |
| `film` | error | The film threw while starting; the message is the exception |
| `duration` | error | `timeline()` returns no duration |
| `shots` | error | `timeline()` returns no shot |
| `shots-contiguous` | error | A shot does not start where the one before ends, or the last does not end at the duration |
| `focus` | error | A tilted shot with a lens has no `f` and no `focus` |
| `cue-name` | error | A cue is neither one of the eleven cues of the sound library nor a cue the film defines |
| `cue-time` | error | A cue sits outside the film |
| `channel-order` | error | A channel is written at a time earlier than its last write |
| `typing` | error | `kit.type` got a different number of characters and times |
| `reflow` | error | Two rows of one step share a key, or the host is a table |
| `glide` | error | A step of `kit.glide` names no row: `to` is missing or outside the rows |
| `ground` | error | `ground` is not a colour the browser reads |
| `held-shot` | warn | A shot lasts under 2 s or over 9 s |
| `drift` | warn | A shot zooms by more than 1.25x or travels more than 30% of the frame width |
| `angle` | warn | A tilted shot is pitched under 30 or over 60 degrees |
| `one-angle` | warn | The shots between the first and the last use more than one angle |
| `one-moment-one-sound` | warn | Two cues are less than 60 ms apart |
| `no-sound-on-a-cut` | warn | A cue sits within 0.1 s of a cut |
| `fps` | warn | The frame rate is neither 30 nor 60 |
| `mount` | warn | The subject does not sit at its captured size after mounting |
