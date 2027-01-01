# Action: storyboard

Purpose: turn one component and one story into a film that plays in a browser, with a still sheet to read, before any render. This is the default action. It reads the running page and writes only into the film folder.

## Inputs

- The subject: a component, a pattern or a screen, and the page where it runs alone (a preview page, a story, a route of the dev server).
- The story: one user goal in one sentence, and the content on screen (text typed, rows, names).
- The film folder. Ask where it goes; propose `showcase/<name>/` at the repository root and an entry for it in `.gitignore`.
- Optional: `format` (`square` by default, `wide`, `tall`), `ground` (`white` by default, `black`), `color` (`mono` by default, `source`).

## Steps

1. Verify the requirements with the commands of [SKILL.md](../SKILL.md#requirements). Name what is missing with its install command and wait.
2. Load [references/doctrine.md](../references/doctrine.md). Settle the story with the user in three lines: the goal, the 3 to 8 actions the user performs in order, the result on screen at the end. Ask for the content the film shows; propose none that names a real person or client.
3. Find the page. Search the repository for a preview, a story or a route that renders the subject alone, and the command that serves it. Ask the user to start the server when it is not running; start nothing that writes outside the film folder.
4. Read the component's source and list what it animates by itself: transitions, keyframes, duration and easing tokens, the attributes that carry its states. This list is the film's motion budget: the film plays these and adds none.
5. Load [references/capture.md](../references/capture.md). Copy [templates/capture.json](../templates/capture.json) to the film folder and write the plan: the subject selector, one state per step of the story reached with the story's real actions, a `parts` entry for every list whose rows change, a `read` entry for every value the film will animate between two states.
6. Capture, then open each `ref-<state>.png`:

   ```bash
   node scripts/capture.mjs --plan <film folder>/capture.json
   ```

   Every state shows what its step says. Fix the plan and capture again until it does.
7. Write the shot list as a table before any code: shot number, seconds, what the viewer looks at, the action and its time, the focus point. Apply [references/camera.md](../references/camera.md#plan-the-shots): the first shot sits where the story starts, each beat of the story gets one shot, the last shot is the wide one.
8. Copy [templates/film.js](../templates/film.js) to the film folder and write the film with [references/film-api.md](../references/film-api.md), [references/interactions.md](../references/interactions.md) and [references/sound.md](../references/sound.md): the marks of the story in one table of times, the geometry in `setup`, the interactions, shots and cues in `timeline`, and in `frame` only what the kit does not cover.
9. Build and read the film:

   ```bash
   node scripts/build.mjs  --dir <film folder>
   node scripts/stills.mjs --dir <film folder>                      # three stills per shot
   node scripts/stills.mjs --dir <film folder> --times 5.28,5.4 --out <film folder>/look   # the frames around one action
   node scripts/stills.mjs --dir <film folder> --flat --times 5.4   # the component alone at a time, no camera
   ```

   Open `stills/sheet.png`, then the full-size stills of each action. Apply the reading list below.
10. Fix `film.js`, rebuild, read again. Repeat until the reading list passes and neither the stills nor `check.mjs --dir <film folder>` print an error.
11. Run the film checks and keep the output for the report:

    ```bash
    node scripts/check.mjs --dir <film folder>
    ```

12. Report in the format below and ask for a yes before `render`.

## Reading list for the stills

| Look at | Pass condition |
| --- | --- |
| Each shot's first still | The subject of the shot is inside the frame, with no text cut by an edge it starts on |
| Each shot's middle still | What the user acts on is sharp; what is sharp is what the shot is about |
| The still at each action time | The action is visible in the frame: the tint, the sunk control, the moved highlight, the new state |
| The still 0.1 s after each state change | The state matches the `ref-<state>.png` of the capture |
| The last shot | The whole subject sits in the frame with an even margin, flat, on the ground colour |
| Any still | No element of the page that is not the subject, no fallback font, no empty box where an image was |

## Stop conditions

- No page shows the subject alone and the user names none: stop and ask for one.
- The page asks for a sign-in: stop. Ask the user for a page that needs none, or to sign in themselves in a session the capture can reach. Type no credential.
- The page shows personal or client data and the user has not said what replaces it: stop and ask.
- A state of the story cannot be reached with capture steps: report the state and the step that fails. Draw nothing by hand.
- The film needs a change under `scripts/engine/`: stop, report the gap with the smallest example, and offer the version written in the film's `frame()`.

## Completion criteria

- The film folder holds `capture.json`, `snapshot.json`, one `ref-<state>.png` per state, `film.js`, `index.html` and `stills/sheet.png`.
- `check.mjs --dir` prints `0 errors`; each warning left is quoted with its reason.
- Every row of the reading list passes.

## Output format

```text
Story: <one sentence>
Format: <square|wide|tall>, <ground>, <mono|source>, <duration> s, <n> shots, <n> cues

| Shot | Seconds | The viewer sees | Action at | Focus |
| --- | --- | --- | --- | --- |

| Time | Cue | For |
| --- | --- | --- |

Film page: <film folder>/index.html (open in a browser: space plays, the arrows step)
Still sheet: <film folder>/stills/sheet.png
Checks: <the last lines of check.mjs>
Left open: <warnings kept with their reason, gaps, questions>
Next: render <film folder>, on your yes
```
