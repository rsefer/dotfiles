# Camera

How to plan and place the shots of a film: the shot list, the fields of a shot, framing, focus, cuts and the last wide shot. Load it when writing the `shots` of a `film.js`. The rules and their checks are in [doctrine.md](doctrine.md).

## Plan the shots

Write the shot list from the story, before any coordinate.

| Position | Shot | View |
| --- | --- | --- |
| First | Where the story starts: the field before the first key, the question before the first answer. It comes up out of the ground in 1.5 s | The opening view (pitch 36, yaw -8) or `s.ISO` |
| Middle, one per beat | The thing the user acts on, close: the list while the highlight moves, the key that is pressed, the control that changes state | `s.ISO`, every one |
| Last | The whole subject at rest, the only wide shot | Flat |

- A beat is one user action and its visible result. Two actions on the same element share a shot; an action somewhere else gets a cut.
- Give a shot 0.8 to 1.2 s before its action and 1 s at least after the result, so the eye arrives, sees the action and reads the result.
- A shot that only waits is cut. A shot that needs more than 9 s holds two beats: split it.

## A shot

```js
{
  t0: 4.4, t1: 8.0,                       // seconds; t0 is the t1 of the shot before
  ...s.ISO,                               // pitch: 46, yaw: -21
  a: { x: 318, y: 402, z: 3.7 },          // the world point at the centre of the frame, and the zoom, at t0
  b: { x: 328, y: 428, z: 4.0 },          // the same at t1
  focus: (t) => ({ x: 314, y: highlight.point(t).y }),
  d0: 110,
}
```

| Field | Value | Default |
| --- | --- | --- |
| `t0`, `t1` | Start and end in seconds | Required |
| `pitch`, `yaw` | The view in degrees. Both 0 is flat | 0, 0 |
| `a`, `b` | `{ x, y, z }`: the world point shown at the centre of the frame, and the zoom, at the start and at the end | Required |
| `ease` | Maps the shot's progress 0 to 1 to the progress of the drift | A constant drift |
| `f` | `{ x, y }`: the focus point, in world pixels | Required on a tilted shot |
| `f2`, `rack` | A second focus point, and `[delay, duration]` in seconds from `t0`: the focus moves from `f` to `f2` once | No rack |
| `focus` | `(t) => ({ x, y })`: a focus that follows something. Wins over `f` | None |
| `d0` | Half height, in screen pixels, of the band that stays sharp around the focus | 150 |
| `k` | Blur gained per screen pixel beyond the band. 0 turns the lens off | 0.05 tilted, 0 flat |
| `near` | Share of `k` applied to what is nearer than the focus, 0.05 at least | 0.85 |
| `fa` | Direction of depth on screen, in degrees. 0 puts the far side up the frame | 0 |
| `haze` | `{ far: [start, end, strength], near: [start, end, strength] }`: where the picture sinks into the ground, in screen pixels from the focus | `far: [220, 760, 0.82]`, `near: [330, 900, 0.6]` |
| `fadeIn` | Seconds to come up out of the ground | 0.45 |
| `fadeOut` | Seconds to leave into the ground at the end | None |

## Place a shot from the component

Read rects in `setup` and derive every coordinate from them, so a new capture moves the shots with the component.

```js
setup(s) {
  return { field: s.rect(s.$("input")), menu: s.rect(s.subject) };
},
```

- At zoom `z` the frame shows `s.W / z` world pixels across: 270 at zoom 4 on a square film, 216 at zoom 5.
- Put what the shot is about left of centre on a yaw of -21: the plane rises to the right, so text runs up and away from its start. An offset of 100 to 130 world pixels right of the text's left edge keeps the start of a line in the frame at zoom 4 to 5.
- Check the first still of the shot: a line the shot starts on keeps its first letter in the frame for the whole shot. When `b` crops it, drift the other way.
- A row captured in a state that is not on screen at rest has no rect. Use its captured place: `{ x: subject.x + part.x, y: subject.y + part.y }`, or `reflow().box(step, key)` from [interactions.md](interactions.md#lists-that-change).

## Drift

`a` and `b` differ by a zoom ratio of about 1.08 and by 5 to 30 world pixels, in the direction the action goes: down a list while the highlight walks down, toward the control that is about to change. The drift is constant over the shot; it starts before the cut shows it and ends after the next cut hides it, so it never starts or stops on screen.

## Focus

| Subject of the shot | Focus |
| --- | --- |
| A field being typed in | `f` on the first letters, or `focus: (t) => typing.point(t)` to follow the caret |
| A highlight that moves | `focus: (t) => ({ x: fixed, y: highlight.point(t).y })`: it leaves a little before the highlight and settles a little after |
| A key or a button | `f` at its centre |
| A status that changes | `f` on the status |
| Two things in one shot, in order | `f` on the first, `f2` on the second, `rack: [delay, 1.0]`, so the focus arrives 0.2 to 0.4 s before the action |

`d0` between 110 and 150 keeps about one row and its neighbours sharp at zoom 4. Lower it for a tighter subject. Leave `k`, `near` and `haze` at their defaults unless a still shows a hard edge between sharp and soft.

## Cuts

- A cut needs no code: the next shot starts at `t0` and comes up in `fadeIn`.
- Cut on the action when the result lives elsewhere: place the cut 0.2 to 0.4 s after the action, and let the next shot open on the result. Change the state at the cut's time; the cut hides the change of layout the product would do in one frame.
- Keep every cue 0.1 s at least from a cut.
- Never cut twice to the same framing. A return to an element comes back closer, or on its other end.

## The last wide shot

```js
{
  t0: T.wide, t1: T.end,
  a: { x: s.W / 2, y: s.H / 2, z: s.fitZ() * 1.17 },
  b: { x: s.W / 2, y: s.H / 2, z: s.fitZ() },
  ease: (u) => s.E.out(s.clamp(u / 0.82)),
  fadeIn: 0.7,
  fadeOut: 0.9,
}
```

Flat, centred, 3.5 to 4.5 s. It pulls back from 1.17 times the rest zoom, settles at 82% of the shot and holds, then leaves into the ground. The subject shows the story's result. No action and no cue here.

## Formats

| Format | Stage | Notes |
| --- | --- | --- |
| `square` | 1080 x 1080 | The default. Renders at 2160 x 2160 |
| `wide` | 1920 x 1080 | Renders at 3840 x 2160. Close shots show more of a row: lower the zoom by a fifth or move the centre further right |
| `tall` | 1080 x 1920 | For a subject taller than wide. Depth runs up the frame: keep the focus in the middle third |

Capture at a viewport as wide as the stage, so the component's media queries agree between its page and the film.
