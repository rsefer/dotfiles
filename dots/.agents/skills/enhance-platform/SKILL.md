---
name: enhance-platform
description: Review a project for better use of the platforms it runs on (web browsers, iOS, iPadOS, macOS, Android, other host OSes). Finds custom, framework, or library functionality that a native API can replace, and browser, OS, and device features the project could use but does not. Use when the user asks to "use native APIs", "what platform features are we missing", "make this feel native", or for a web platform or OS integration review.
disable-model-invocation: true
---

# Enhance Platform

Review how well this project uses the platforms it runs on. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

Start by listing the platforms the project ships to and the oldest versions it supports (browserslist, deployment target, `minSdk`, runtime version). For a cross-platform app, review each platform.

## Questions to answer

### Replace with native

1. **Custom code:** What do we build ourselves that the browser or OS already provides? For example: dialogs, popovers, menus, pickers, form validation, scrolling and animation, formatting of dates, numbers, and lists, storage, clipboard, file handling, networking, and background work.
2. **Framework and library functionality:** Where do we use a framework feature, component, wrapper, or dependency where a native API now does the job?

### Unused capabilities

3. **Browser:** What would help our users that we don't use? For example: view transitions, container queries, installability and offline, push notifications, Web Share, passkeys, autofill, and user preferences such as color scheme and reduced motion.
4. **Apple and Android:** For example: Shortcuts and App Intents, widgets, Live Activities, share sheet and extensions, deep links, Spotlight or app search, drag and drop, keyboard shortcuts and menus, haptics, biometrics, and secure storage.
5. **Host OS (CLIs, scripts, services):** For example: the system scheduler, keychain, notifications, logging, and file watching.

## Principles

- **Verify support.** Check each API against official docs, not memory, and against the versions the project supports. State the minimum version, and the fallback if one is needed. If you could not check, say it is unverified.
- **A replacement must be a net win.** Name what we would delete and any behavior, styling, or accessibility we would lose. If the native version can't do what we need, drop the finding.
- **A new capability must serve a task users actually do.** Don't list an API just because it exists.
- This lens covers what the platform provides. Language standard library swaps, dead code, and over-engineering belong to `enhance-simplicity`; features the product builds itself to `enhance-features`; polish of existing screens to `enhance-ux`.

## Tags

`replace`, `capability`, `web`, `apple`, `android`, `os`
