# Capture

How `scripts/capture.mjs` copies a running component into a film folder, and how to write its plan. Load it when writing `capture.json` or when a state, a font or an image is missing from a film.

## What a capture is

The script opens the page in a headless browser, runs the story's real interactions, and at each state copies the subject: its markup with form values written back and images inlined, its place on the page, and the parts and values the plan asks for. At the end it copies every stylesheet of the page, the attributes of the root element, the chain of ancestors of the subject, and the fonts and images the page loaded. It writes `snapshot.json` and one `ref-<state>.png` per state, in the film folder, and nothing else. It never writes to the page or to the repository of the component.

```bash
node scripts/capture.mjs --plan <film folder>/capture.json            # writes beside the plan
node scripts/capture.mjs --plan <plan.json> --out <film folder>
```

## The plan

```json
{
  "about": "Capture plan of the command menu film.",
  "title": "Command menu",
  "url": "http://localhost:6006/iframe.html?id=command-menu--default",
  "subject": "[role=dialog]",
  "viewport": { "width": 1080, "height": 1080 },
  "parts": { "rows": { "selector": "[data-row]", "key": "data-row" } },
  "read": { "selected": { "selector": "[aria-selected=true]", "props": ["background-color", "border-radius"] } },
  "states": [
    { "name": "rest" },
    { "name": "typed", "do": [{ "type": "exp" }] },
    { "name": "down", "do": [{ "press": "ArrowDown" }] },
    { "name": "done", "do": [{ "press": "Enter" }], "wait": 1500 }
  ]
}
```

| Field | Value | Default |
| --- | --- | --- |
| `url` | An `http(s)` address, or a file path relative to the plan | Required |
| `subject` | A CSS selector that matches the component's root, once | Required |
| `viewport` | The size of the browser window. Use the stage size of the film's format | 1080 x 1080 |
| `scheme` | `light` or `dark`: the colour scheme the page is asked for | `light` |
| `ready` | A selector to wait for before anything else | The subject |
| `timeout` | Milliseconds to wait for `ready` | 60000 |
| `wait` | Milliseconds to wait after the page is ready | 600 |
| `settle` | Milliseconds to wait after the steps of a state | 400 |
| `parts` | Named lists of elements inside the subject, captured in every state | None |
| `extras` | Named single elements searched in the whole document: what the component renders outside itself, a popover in a portal | None |
| `read` | Named computed values: `{ selector, props }`, read in every state | None |
| `assets` | `"all"` inlines every font and image the stylesheets name, not only those the page loaded | Loaded only |
| `title` | The film's default title | The page title |
| `states` | The states in the order of the story | One state, `rest` |
| `about` | A line that says what the plan is for. Ignored by the script | None |

## States

A state is `{ name, do, wait, read }`. Steps are cumulative: each state starts from the one before, so the plan plays the story once from start to end.

| Step | Does |
| --- | --- |
| `{ "click": "<selector>" }` | Clicks the element |
| `{ "hover": "<selector>" }`, `{ "focus": "<selector>" }` | Hovers, focuses |
| `{ "leave": true }` | Moves the pointer off the component, to the corner of the page |
| `{ "fill": "<selector>", "value": "text" }` | Sets a field's value at once |
| `{ "type": "text" }` | Types on the keyboard, 40 ms per key (`delay`) |
| `{ "press": "ArrowDown" }` | Presses one key or a chord (`Meta+K`) |
| `{ "wait": 800 }` | Waits |
| `{ "scroll": "<selector>", "top": 240 }` | Sets a scroll position |
| `{ "eval": "<JavaScript>" }` | Runs a script in the page, for a state no input reaches |

- Capture one state per frame of the story where the component looks different: each character of a short search, each position of a selection that the film shows, each side of an action.
- Give a state a `wait` as long as the component takes to settle: the end of its transition, the end of a request.
- After a `click` or a `hover` the pointer is still over the element, and the state is captured with its hover look. Add `{ "leave": true }` unless that look is part of the story.
- Reach a state the way a user does. `eval` is for a state the page offers no input for; say so in the report.

## What a state holds

In `film.js`, `s.states[name]` is:

| Field | Value |
| --- | --- |
| `html` | The subject's markup in that state |
| `rect` | `{ x, y, w, h }` of the subject on its page |
| `parts[name]` | `[{ key, html, x, y, w, h }]`: each element of the list with its place relative to the subject |
| `extras[name]` | `{ html, x, y, w, h }` or `null` when absent in that state |
| `styles[name]` | `{ prop: value }` for a `read` entry, or `null` when its selector matched nothing |

## Parts

A part list feeds `kit.reflow`, `kit.become` and `kit.glide`.

```json
"parts": {
  "rows": { "selector": "[data-row]", "key": "data-row" },
  "choices": "[role=radio]"
}
```

`key` names an attribute whose value identifies a row across states. Without it the key is the row's text, which changes when the text does. When the component gives its rows no stable attribute, add one in the page under capture (a `data-row` on each row of a preview), never in the film.

An element that is hidden in a state is captured with a place of 0 by 0. Read its place from the state where it shows.

## What the film inherits from the page

- **Stylesheets**: all of them, in cascade order and from their source text, each import in its place under its conditions (media, layer, support test), with addresses made absolute. A sheet the page cannot read itself (another origin, a local file) is read by the script, which asks for it as CSS and falls back to the rules the browser holds when the answer is not CSS. A disabled sheet stays out; a sheet for another medium keeps its medium; the order of the layers is kept. Rules that exist only in memory (a constructed sheet, rules a script added to a `style` element) are serialised, in their place before or after the text of the element. Rules a script added to a linked stylesheet are not carried.
- **Colour scheme**: the film is in the scheme of the capture (`scheme`). `prefers-color-scheme` queries and `color-scheme: light dark` are resolved at capture, so the film does not follow the machine that plays it. The film page starts from the scheme the page used: the one its root or its `color-scheme` meta names, light when it names none, the plan's `scheme` when it names both. A rule or a class of the page (`.dark` with `color-scheme: dark`) still decides for what it covers.
- **Root attributes**: the theme class, `data-theme`, `lang`, `dir` of the page's root element come back on the film page.
- **Ancestors**: every ancestor of the subject comes back as a `div` wrapper with its attributes (event handlers aside) and no box, so a selector such as `.dark .menu` or an inherited font still applies and no layout of the page does.
- **Fonts and images**: those the page requested during the capture are inlined. A font declared and never used on the page is left out: pass `"assets": "all"`, or name the characters with `glyphs` in the film.

## What a state carries beyond its markup

| Carried | How |
| --- | --- |
| Values of fields, checked boxes and radios, selected options | Written back into the markup |
| Hover, focus, focus-visible, focus-within, active, indeterminate | Written as `data-sc-<state>` attributes; the captured styles are rewritten to read them. The ring the browser itself draws on a focused element comes back unless the component removes it |
| Scroll positions | Written as `data-sc-scroll` on every element that scrolls, given back when the markup is mounted or a state is applied |
| Images, and images named in inline styles | Inlined; the `source` elements of a `picture` are dropped for the image that was showing |
| A `canvas` | Carried as an image of the same box |

| Not carried | What the script prints |
| --- | --- |
| Content in a shadow root, in an `iframe`, a frame of a `video` | One `warn` line each, with the count |
| A native popover, the backdrop of a modal dialog (the browser's top layer) | One `warn` line. Capture from a page that shows the content in the document flow |
| A stylesheet or an image nobody could read | One `warn` line with the address |
| A `canvas` that is blank or cannot be read (WebGL without `preserveDrawingBuffer`, pixels of another origin) | One `warn` line with the count |

## Check a capture

1. The script prints one line per state with the subject's size and the count of each part, then one `warn` line for each thing it could not carry. A size that jumps, a count of 0 and every `warn` line are the first things to read.
2. Open each `ref-<state>.png`: it is the subject on its page at that state, with 24 px around it.
3. After the build, `node scripts/stills.mjs --dir <film folder> --flat --times 0` shows the mounted subject with no camera. It matches `ref-<first state>.png` pixel for pixel in layout: same wrapping, same sizes, same font.

A subject that needs a sign-in, live data or a feature flag is the user's to prepare: capture from a preview or a story that renders the component with fixed data. A capture holds what the page shows; treat it as private until the user says otherwise.
