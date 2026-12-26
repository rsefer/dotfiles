---
name: new-app
description: Start a new Sefer Design Co. app. Check it is worth building, design it for approval, then scaffold it with the brand, shared packages and the standard app features. Use when asked to start or make a new app.
disable-model-invocation: true
---

# New app

Take an idea to an installable first version. The arguments are the idea; ask for one if there are none.

## Sources

Read what applies before writing anything. Copy their current patterns rather than working from memory, and link to the guidelines instead of restating them.

| Need | Source |
| --- | --- |
| Look, behavior, wording | `~/sites/sdc/brand/guidelines/` |
| Everything the brand ships | `~/sites/sdc/brand/README.md` and `docs/` |
| Everything app-utils ships | `~/sites/sdc/app-utils/README.md` and `docs/` |
| iPhone installs over Tailscale | `~/sites/sdc/tailflight` |
| Full stack: API, web, CLI, Mac and iOS, AWS | `~/sites/sdc/pm` (and `dispatch`, which was built from it) |
| Small Mac-only app (Swift package, no Xcode project) | `~/sites/sdc/spotify` |

## Brand and app-utils: use all of it

Assume every app takes everything both repos offer that its platforms can use. Don't ask, and don't build an app's own version of something they ship. Their READMEs and docs are the current list; the below may lag behind.

- **Apple:** `SeferBrand` and `SeferUI` (`brand adopt <name> --ui`), with every shared control that has a use: sidebar, status line, toasts, pickers, menus, filter bar, search, list keys, motion.
- **Web:** `@seferdesign/brand` and `@seferdesign/ui`, including the shell CSS, basic components, sidebar, command palette, sign-in page and theme switch.
- **Enforcement:** the ESLint block, jsx-a11y block, Stylelint config and `brand literals`, wired into lint and CI with a zero baseline.
- **Brand assets:** app icon, test-build icon, accent color, Lucide catalog, and the Doop tokens and style guide in designs.
- **app-utils:** every package, including `SDCUpdate` with `UpdateStatusLine`, release tags and the `install-mac` target it needs.

A Swift package app gets the same, added by hand where `brand adopt` can't. If something is missing or doesn't fit, add it to brand or app-utils instead of the app, and say so.

## 1. Scope

Ask in one round, only what the idea doesn't already answer:

- The two or three things it must do. Everything else waits.
- Platforms: Mac, iPhone, iPad, Apple TV, web, CLI, MCP.
- Where data lives: on the device, iCloud, or a server. Default to no server.
- Accounts and APIs it connects to.
- Who it is for: only the owner, or also public later.

Then say plainly whether it is worth building: what existing app already does this, what the APIs, entitlements or App Review will not allow, and what it would cost to run. Stop if the answer is doubtful.

## 2. Design, then stop

- Make a new Doop document, using the brand's Doop tokens and style guide (`brand/docs/design-tools.md`), with the key screens on the main platform, in light and dark.
- Choose an accent color and two-letter icon symbol (`guidelines/brand.md`, "A new app").
- Send the link and wait for approval. No app code before it.
- After approval, do the other platforms. iPhone designs include iPhone Duo, closed and open.

## 3. Scaffold

The app goes in `~/sites/sdc/<name>` (a home-only app in `~/sites/home/<name>`).

- Latest OS and Swift only.
- Brand: add the app to the brand repo (tokens, icons including the test icon, `projects.json`), then `brand adopt <name> --ui`. Releasing brand is a separate step: ask first.
- Root `Makefile` with the same target names as the source app.
- `t3.json` and `scripts/worktree-setup.sh`.
- Signing team, client IDs and anything else personal in git-ignored local files. Copy the team ID from an existing app's `LocalSigning.xcconfig`. Secrets come from 1Password.
- `AGENTS.md`: keep clients in step, brand section, how to test off screen, never replace installed apps unasked. Short `README.md`.
- Demo data that needs no real account, and off-screen snapshot tests in light and dark.

## 4. Standard features

Include what fits the platforms; say what you left out.

- Settings window with tabs, as pm has, including Appearance (theme and app icon).
- Mac: menu bar item; choice of Dock, menu bar or both; open at login; closing the window doesn't quit; Dock badge or live icon where there is something to count.
- Keyboard: ⌘1… for the main items, ⌘K to search.
- Sign-ins that say when they have expired, with a way to reconnect. A Google OAuth app left in "Testing" signs out every 7 days.
- Installs anything it depends on from Settings, or says what is missing.

## 5. Finish

- Run the tests, build every platform, and check that the built app has the right icon.
- Show screenshots of each main screen, taken off screen.
- List what needs the owner (accounts, keys, entitlements, devices), and offer to install.

## Only when asked

- Git commit, a GitHub repo (private unless told otherwise), releases.
- Cloud deploys. Before creating anything that costs money, give the monthly estimate and the command that tears it down. Prefer the cheapest AWS setup that works.
