---
name: enhance-a11y
description: Review a project's user interface for accessibility against WCAG 2.2 AA: semantic structure, accessible names and text alternatives, keyboard and focus handling, color contrast and zoom, motion, ARIA use, and forms and error messages. Covers web UIs and native apps. Opt-in only; the enhance skill does not run it unless asked. Use when the user asks for an accessibility or a11y review, or whether a site or app works with a keyboard and screen reader.
disable-model-invocation: true
---

# Enhance Accessibility

Review this project's interface for accessibility barriers. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format. If the project has no graphical or web interface, say so and stop.

## Questions to answer

1. **Structure and semantics:** Do pages use landmarks, a logical heading order, real lists and tables, a page title, and a `lang` attribute? Are native elements (`button`, `a`, `input`) used instead of clickable `div`s and `span`s?
2. **Names and alternatives:** Does every control, icon button, link, and image have an accessible name or text alternative that makes sense out of context? Do audio and video have captions or transcripts? Is information carried by color or position alone?
3. **Keyboard and focus:** Can everything be operated by keyboard, in a sensible order, with a visible focus indicator? Do dialogs, menus, and route changes manage focus and return it? Are there keyboard traps, or shortcuts that conflict with assistive technology?
4. **Visual design:** Does text and UI contrast meet AA? Does the layout survive 200% zoom and text resizing without loss? Are touch targets large enough? Are animation and autoplay controllable, and is `prefers-reduced-motion` respected?
5. **Dynamic content and ARIA:** Are status messages and live updates announced? Are ARIA roles, states, and properties correct and necessary, and do custom widgets follow the standard patterns for their role?
6. **Forms and errors:** Do fields have associated labels, instructions, and autocomplete hints? Are errors identified in text, tied to their field, and announced? Are timeouts and destructive actions handled?
7. **Native apps (if any):** Are VoiceOver or TalkBack labels, traits, and order set? Does text honor Dynamic Type or font scaling?

## Principles

- Map each finding to the WCAG 2.2 success criterion it fails (for example, 2.4.7 Focus Visible) and the level (A, AA).
- Prefer native HTML over ARIA. No ARIA is better than wrong ARIA; recommend removing it where a native element does the job.
- Fix the shared component or token rather than each instance.
- Separate what the code shows for certain (missing `alt`, a `div` with a click handler, a contrast ratio you can compute) from what needs a screen reader or a browser to confirm. Mark the latter as unverified.
- Weight by how many users and tasks are blocked: something that makes a main flow impossible outranks a cosmetic miss.
- Stay on accessibility. Visual consistency belongs to `enhance-design`; other polish (states, flow) to `enhance-ux`.

## Tags

`semantics`, `names`, `keyboard`, `visual`, `aria`, `forms`, `native`
