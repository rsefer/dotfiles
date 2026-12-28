---
name: enhance-ux
description: Review a project's user experience and interface quality: responsive behavior, design consistency, empty/loading/error/success states, error messages and help text, perceived performance, and clarity of the main flows. Applies to web UIs, apps, and CLIs. Use when the user asks for a UX, UI polish, or "what feels rough" review. For new capabilities, use enhance-features; for accessibility in depth, use enhance-a11y.
disable-model-invocation: true
---

# Enhance UX

Review this project's user experience for rough edges, without adding features. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format. If the project has no user interface (no pages, screens, prompts, or CLI output a person reads), say so and stop.

## Questions to answer

1. **Responsive and cross-device:** Where do layouts, touch targets, overflow, or dark mode break at other screen sizes and settings?
2. **Consistency:** Where do wording and behavior drift from the project's own patterns? What is duplicated that should be shared?
3. **States and feedback:** Which screens or commands lack a good empty, loading, error, or success state? Where do errors, validation, confirmations, destructive actions, or help text leave the user guessing? What fails silently?
4. **Perceived performance:** Where could immediate feedback, optimistic updates, skeletons, or preventing layout shift make it feel faster?
5. **Flow and clarity:** Where does a main task take more steps, clicks, or reading than it should? Where are labels, navigation, or copy unclear? For CLIs: help text, output readability, color and `NO_COLOR`, exit codes.

## Principles

- Judge by the main tasks the project's users actually do. Weight findings by how often a user hits them.
- Prefer fixing the pattern or shared component over each instance.
- Stay on how existing things behave and feel. New capabilities belong to `enhance-features`; slow back-end or build performance belongs to `enhance-code`.
- Visual consistency (spacing, borders, type, color, components) and the design system belong to `enhance-design`.
- Accessibility belongs to `enhance-a11y`, which is opt-in. If you notice an obvious barrier (a clickable `div`, an unlabeled field), note it in one line and name that lens instead of analyzing it.
- Verify claims by reading the markup, styles, and strings; if a visual claim needs a browser or screenshot to confirm, say it is unverified.

## Tags

`responsive`, `consistency`, `states`, `perceived-perf`, `flow`
