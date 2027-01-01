# Troubleshooting

What a failing script or a wrong picture means, and the fix. Load it when a script exits 1, a still does not match the page, frames break in a render, or a cue is not found. Each row names the symptom as it is printed or seen.

## Setup

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Playwright is not installed where this runs` | The scripts look for Playwright in the current project, then beside themselves | Run from the project that has it, or set `SHOWCASE_PLAYWRIGHT` to a folder whose `node_modules` holds `playwright` |
| The browser does not start; the message names a missing executable | Chromium was never downloaded for this Playwright version | `npx playwright install chromium`; or set `SHOWCASE_CHROMIUM` to a Chromium executable |
| The browser stops at launch with a sandbox message | A container or a root user without a sandbox | The scripts drop the sandbox for root. Elsewhere set `SHOWCASE_NO_SANDBOX=1` |
| `ffmpeg` or `ffprobe` not found | Not on the path | Install FFmpeg with the system's package manager |
| The page never becomes ready on a dev server | The server keeps sockets open, or renders its first page late | The capture waits for the subject, not for the network. Raise `timeout`, and load the page once before capturing so the server is warm |

## Capture

| Symptom | Cause | Fix |
| --- | --- | --- |
| `"<selector>" did not appear at <url>` | The selector is wrong, or the component renders after an action | Open the URL and check the selector in the console. For a component that an action opens, set `ready` to an element present at load, open the component in the steps of the first state, and choose a subject that exists from then on |
| `state "<name>", step <n> ...: Timeout` | The selector of the step matches nothing, or the page was not interactive yet (a dev server that had just started) | Check the selector; load the page once before capturing; raise `wait` |
| `state "<name>": "<subject>" is not in the page any more` | A step closed or replaced the subject | Pick a subject that lives through the story, or end the story before that step |
| A part count of 0 in a state | The list is rendered outside the subject (a portal) | Capture it with `extras`, or choose the portal's content as the subject |
| The film shows a fallback font | The font was declared and not loaded during the capture, or is served to the page only | `"assets": "all"` in the plan; `glyphs` in the film for characters no state contains |
| `warn  stylesheet not read: <address>` | The address answered neither the page nor the script | Serve the stylesheet from the page's own origin, or as a local file |
| `assets inlined <a> of <b>` with `a` lower than `b` | A font or an image refused the script | Serve the asset locally |
| `warn  ... render in a shadow root`, `iframe`, `video`, `top layer` | The capture copies the document's own markup | [capture.md](capture.md#what-a-state-carries-beyond-its-markup) lists what is carried. Capture from a page that renders the content in the document |
| An image is an empty box | It was loaded lazily after the capture | Add a `wait` to the state, or scroll it into view in a step |
| The captured state holds a hover look or a focus ring nobody wants | The pointer or the focus was left on an element | End the state's steps with `{ "leave": true }` for the pointer; for the focus, `{ "eval": "document.activeElement.blur()" }` |

## Mount and layout

| Symptom | Cause | Fix |
| --- | --- | --- |
| Warning `mount`: the subject does not sit at its captured size | The subject took its size from the page: a percentage of a parent, a container query, a viewport unit | Capture at a viewport as wide as the stage; when it persists, set the size in `film.css` on the subject selector, with the captured numbers |
| The flat still differs from `ref-<state>.png` in wrapping | A media or container query answers differently on the stage | Same fix: the capture viewport equals the stage size |
| Styles of a theme are missing | A rule selects the `body` tag by name (`body.dark .menu`). The ancestors of the subject, `body` included, come back as `div` wrappers with their attributes: `.dark .menu` matches, `body.dark .menu` does not | Capture a page that sets the theme on the root element, whose attributes are restored on the film's root |
| A dark component on a white ground | The ground does not follow the component | `ground: "black"` in the film, and `"scheme": "dark"` in the plan |
| A square outline or a shadow around a round surface | The subject is a wrapper that does not fill its box with one child | Choose the visible surface as the subject, or `frameless: true` |

## Film

| Symptom | Cause | Fix |
| --- | --- | --- |
| `film` error with an exception | `setup` or `timeline` threw | Read the message: a selector that matched nothing is the usual cause. `s.$` returns `null` when nothing matches |
| `rect() reads the picture at rest` | `s.rect` called in `frame` | Read the rect in `setup`, keep it in `s.M` |
| `channel "<name>" is written out of time order` | Two `to` calls on one channel, the second earlier | Write the moves of a channel in the order of the story |
| A property the film sets in `frame` does not show | The component animates that property: an animation wins over an inline style | Stop the animation in `film.css`: [interactions.md](interactions.md#animations-of-the-component). An element bound through the kit or `s.bind` needs nothing |
| An element ignores its tap or its fade after a state change | `swap` or `become` replaced it: the bound element is gone | Call `become` on the element itself, or on the smallest element that changes |
| A row keeps the component's selected colour under the highlight | The captured rows carry the selected attribute | `prepare: (el) => el.removeAttribute("aria-selected")` in `reflow` |
| The first letter of a line leaves the frame during a shot | The drift goes the wrong way for a line that starts at the left | Drift toward the start of the line, or lower the zoom |
| A hard edge between sharp and soft | `d0` too small for the zoom, or a large flat area | Raise `d0` to 130 to 150; leave `k` at its default |
| Everything is soft | The focus point is off the subject | Check `f` in world pixels against `s.rect` of the subject of the shot |
| The page plays no sound | A browser plays nothing before a first click on the page | Click the page once; check the `Sound` box |

## Render

| Symptom | Cause | Fix |
| --- | --- | --- |
| `the film has errors` | The film checks fail | Fix them with `storyboard`; `--force` renders anyway and is for a diagnosis only |
| Repair rounds replace frames | A browser under load captures a frame before it finished drawing; the repair renders it again until two captures agree | Nothing: it is the design. The log says how many |
| `frames still change between two renders after 6 rounds` | Too many browsers for the machine | The same command with half the `--workers`; the frames on disk are kept |
| The render starts over from frame 0 | The film page changed, or the scale did | Build once, then render. The frames are stamped with the page and the scale |
| `<folder> is not empty and is not a folder of frames` | `--frames` names a folder that holds something else | Pass an empty or a new folder, or leave the option out |
| `the video needs an even width and height` | A custom `format` or a `--scale` gives an odd size | Change the format or the scale |
| The machine runs out of memory | More workers than memory | One 4K browser holds about 0.75 GB: pass `--workers` under free memory divided by 0.75 |
| `frame scan` fails in `check.mjs` | A frame stands apart from its two neighbours: a half-drawn frame that the repair missed, or a real one-frame flash in the film | Read the frame number, extract it with `ffmpeg`, compare with a still at that time. A flash in the film is fixed in `film.js`; a broken frame by rendering again |

## Sound

| Symptom | Cause | Fix |
| --- | --- | --- |
| `the film has cues and the video has no sound track` | The video is the silent picture, or was rendered with `--silent` | `sound.mjs --video <silent.mp4> --out <file.mp4>` |
| A cue line says `FAIL ... onset none` | The cue is not in the track: the file was scored from another version of the film | Build, then run `sound.mjs` again |
| `track peak` outside -14 to -3 dBFS | `--peak` was changed, or the file was encoded again elsewhere | Score again with `--peak -8` |
| A cue is reported `in the tail of the cue before` | Two cues close together: the second starts while the first still rings | A pass when the level rises at its time. Under 60 ms apart, move one |
| `cue "<name>" is not a ruido cue or a cue of this film` | A typo, or a custom cue not returned by `cues(ruido)` | Use one of the eleven names of [sound.md](sound.md#the-cue-table), or define it |
