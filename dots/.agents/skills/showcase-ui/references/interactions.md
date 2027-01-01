# Interactions

The helpers of `s.kit`: one per kind of thing a user does or a component answers. Load it when writing the `timeline` of a `film.js`. Each helper writes its own channels and its own frame hook; call them in `timeline`, in the order of the story.

| The story says | Helper |
| --- | --- |
| The user types | `type` |
| The user presses a key | `press` |
| The user clicks or taps a control | `tap` |
| A selection moves from row to row | `glide` |
| A list filters, grows or reorders | `reflow` |
| An element changes state | `become`, `attr`, `swap` |
| One thing replaces another | `fadeThrough` |
| The content scrolls | `scroll` |

## Typing

```js
const typing = kit.type({ field: $("input"), text: "exp", at: [1.9, 2.3, 2.7] });
```

| Option | Value |
| --- | --- |
| `field` | An `input`, a `textarea` (typed on its first line: text that wraps is not followed), or any element whose text is the value |
| `text`, `at` | The characters, and one time per character. A different count is the `typing` error |
| `from`, `until` | When the caret appears and leaves. Default: there from the start |
| `caret` | `false` for no caret |
| `placeholder` | An element to hide while the field has text, when the placeholder is not the field's own |

Returns `{ cues, count(t), point(t) }`: one `type` cue per character with a pitch and a pan that walk a cycle of four, the number of characters at `t`, and the caret's world position for a focus that follows it.

Space the keys like a person: 0.3 to 0.45 s apart for a short word that the viewer reads letter by letter, 0.09 to 0.14 s for a longer text. The caret holds steady from 0.25 s before the first key to 0.55 s after the last, and blinks at rest.

## A key pressed

```js
const pressed = kit.press($('[data-key="enter"]'), T.enter, { tint: selected["background-color"] });
```

The element takes the tint in 0.08 s, holds it 0.22 s (`hold`) and lets it go in 0.45 s. Nothing moves. The tint is laid over what the element already paints, so a filled control keeps its fill under it. `el` is the key hint on screen, or the control the key triggers when there is no hint. Use the colour the component gives a highlighted row, read at capture with `read`; the default is 12% of the text colour. `at` takes one time or a list. Returns one `select` cue per press.

## A control under a pointer

```js
kit.tap($("button.next"), T.next);                  // 0.96 for a button
kit.tap(row, T.pick, { depth: 0.985 });             // a wide row moves less
```

The control sinks to `depth` in the 0.1 s before the time and comes back in 0.45 s. The time is the release: change the state at that time. `tap` composes with whatever else moves the element (a row of `reflow`, a `fadeThrough`). It returns the key the element is bound to and no cue; add the cue for the job the control does (`tap` for a button, `select` for a choice, `toggle` for a switch).

## A selection that moves

```js
const highlight = kit.glide({
  host: $(".list"),
  boxes: ["a", "b", "c"].map((key) => list.box(3, key)),   // or rows: [el, el, el]
  steps: [{ t: 5.3, to: 1 }, { t: 6.2, to: 2 }],
  tint: selected["background-color"],
  radius: selected["border-radius"],
  from: 4.4,
});
```

One surface slides under the rows' content from place to place in 0.25 s (`dur`) on a soft ease-out. `rows` are elements; `boxes` are world rects with their `host`, for rows that `reflow` owns. `start` is the first index, `from` and `until` bound when the highlight exists, `mark(index)` is called when the row under it changes, and with `-1` when the highlight is absent.

Returns `{ el, index(t), point(t), cues }`. `point(t)` is the centre of the highlight as the focus sees it: it leaves 0.1 s before the highlight and takes 0.7 s. `cues` holds one `select` per step.

The surface sits in a shadow root of the host, beside its rows: the host's own rules (`> * + *`, `:first-child`, `:last-child`) count the same children as on the page, and no row moves. A host that cannot have a shadow root (`ul`, `ol`) takes the surface as its last child.

The component's own selected style must not show under the highlight: remove the attribute that carries it from the rows (`prepare` in `reflow`, or `kit.attr`).

## Lists that change

```js
const rows = (name) => states[name].parts.rows;
const list = kit.reflow({
  host: $(".list"),
  steps: [
    { t: 0, rows: rows("rest") },
    { t: 1.9, rows: rows("e") },
    { t: 2.3, rows: rows("ex") },
  ],
  prepare: (el) => el.removeAttribute("aria-selected"),
});
```

`reflow` rebuilds a list from its captured states. Each step names the rows on screen from its time on; rows are matched across steps by their `key`.

| Row | Moves |
| --- | --- |
| Stays | Slides to its next place in 0.5 s, exponential ease-out |
| Arrives | Comes up 9 px out of a 5 px blur, 0.06 s after the step |
| Leaves | Fades out in 0.16 s into a 4 px blur |

Rows start 16 ms apart down the list (`stagger`). A row whose content differs between two steps takes the captured content of each step. A step may start before the one before it has played out, as fast typing does: it takes over, and what had not started is dropped.

Returns `{ el(key), key(key), keys(step), box(step, key) }`: the live element of a row, the key that row is bound to (for `s.show`, `s.hide` and channels of the film's own; the row keeps its place on a key of its own), the keys of a step, the world rect of a row in a step.

- `reflow` owns the content of the host: what is in it at the start leaves, the rows of the steps take its place.
- A host sized by its rows follows them: its height moves with the rows in 0.5 s, between its empty height and its `max-height`. A host with a height of its own keeps it.
- Two rows with the same key in one step is the `reflow` error: give the part a `key` attribute.
- The rows of a table are not moved (the `reflow` error): a row out of its table loses its columns. Use `swap` on the table body.

Capture the rows as a `parts` entry with a `key` attribute that is stable across states: see [capture.md](capture.md#parts).

## An element that changes state

```js
kit.become(row, [{ t: T.pick, html: states.picked.parts.choices[1].html }]);
```

`become` gives an element the attributes and the content it has in a captured state, from a time on, while the element itself stays: what is bound to it (`tap`, `bind`) keeps working. Steps are `[{ t, html }]`, with `html` the captured markup of the same element. `{ children: false }` changes the attributes only, for a container whose children are driven one by one. Of the inline style, the properties a step declares are set and those an earlier step declared are removed; opacity, visibility, transforms and filter stay with the engine. What the engine itself wrote on the element (the place of a `reflow` row, the height of its host, the pin of the subject) stays, whatever the state declares for those properties.

`attr(el, name, [{ t, value }])` sets one attribute over time; a `null` value removes it. `swap(el, [{ t, html }])` replaces the content of an element. Both change in one frame. Call `become` or `swap` on the smallest element that changes: replacing the content of a container replaces the elements inside it, and a helper bound to one of them stops showing.

A state changes in one frame unless the film plays the component's transition. To play it, capture the two values with `read`, write one channel over the component's duration, and mix in `frame`:

```js
// timeline
init("pick", 0);
to("pick", T.pick, s.seconds("--duration-fast", 150), 1, E.inOut);
// frame
const k = s.val("pick", t);
row.style.backgroundColor = k > 0 && k < 1 ? `color-mix(in oklab, ${into} ${(k * 100).toFixed(1)}%, ${from})` : "";
```

## Hover and focus

A state captured while the pointer was over an element, or the focus in it, carries that look: the capture writes it into the markup as `data-sc-hover`, `data-sc-focus`, `data-sc-focus-visible`, `data-sc-focus-within`, `data-sc-active` or `data-sc-indeterminate`, and the captured styles read those attributes. `become` applies them with the rest of the state. To give or take one by hand:

```js
kit.attr(button, "data-sc-hover", [{ t: 3.2, value: "" }, { t: 4.0, value: null }]);
```

## Animations of the component

A CSS animation of the component is held where it ends: an entrance that finished shows its last frame, a loop shows one fixed frame. Transitions are off. An element the film binds (`tap`, `press`, `s.show`, `s.hide`, `fadeThrough`, `reflow`) leaves its animation and keeps the look that animation ended on, so its channels show. To draw what an animation draws (a progress ring, a spinner), stop that animation in `film.css` with a selector that starts with `#sc-mount`, then drive the property from a channel in `frame`:

```css
#sc-mount .ring .arc {
  animation: none !important;
}
```

## One thing replaces another

```js
kit.fadeThrough(oldPanel, newPanel, T.switch);
```

What is on screen leaves in 0.08 s, what replaces it arrives in 0.15 s, with no slide and no blur. Use it only where the component fades between two contents. Where the component switches in one frame, use `attr` or `become`, or put a cut on the switch.

## Scrolling

```js
const pane = kit.scroll($(".preview"), { t: 14.6, dur: 1.4 }, { fade: 28 });
```

`moves` is one `{ t, dur, to, ease }` or a list; `to` defaults to the end of the content, `dur` to 1.25 s, on an ease-in-out. `fade` dissolves, over that many pixels, the edge where there is more to scroll to. Returns `{ max, y(t), ticks }`. Scrolling is silent; `detents` and `ticks` serve the opt-in of [sound.md](sound.md#the-optional-scroll-sound). An element the film scrolls keeps the film's position when a state is applied around it; every other element takes the scroll position of the state.

## What the kit does not cover

Write it in the film's `frame()` from channels, and name it in the report as a gap. The usual cases: a progress ring that fills (`stroke-dashoffset` from a channel), a counter that counts, an icon that morphs between two drawings of the component's own. Reproduce the component's own motion from its source; add none.
