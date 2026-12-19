---
name: enhance-simplicity
description: Comprehensive audit of a project for things to simplify or delete. Looks for hand-rolled code that native browser APIs, modern CSS, or existing dependencies already handle, unnecessary state/effects/refs/memoization, needless complexity, framework fights, and dead weight. Use when the user asks for a simplicity audit, a simplification audit, a "what can we delete" review, or a codebase-wide complexity review.
disable-model-invocation: true
---

# Enhance Simplicity

Audit this project for things we could simplify or delete. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

## Questions to answer

1. **Hand-rolled vs. built-in:** What are we unnecessarily hand-rolling that could be handled by the language's standard library, native browser APIs, modern CSS, or dependencies we already use?
2. **JS that should be CSS:** What are we solving with JavaScript that could be solved entirely with CSS?
3. **Unnecessary React-style machinery:** Where do we have unnecessary state, effects, refs, or memoization?
4. **Front-end runtime cost:** Where can we avoid expensive computations, unnecessary re-renders, or layout thrashing?
5. **Over-engineering:** Which components, abstractions, and utilities are more complex than they need to be?
6. **Fighting the framework:** Where are we working against the framework instead of using its built-in features?
7. **Dead weight:** What code, config, or dependencies could we delete entirely without changing behavior?

## Principles

- Prioritize simplicity, readability, maintainability, and performance.
- Avoid premature optimization and unnecessary abstractions.
- Prefer explicit, readable code over clever solutions.
- The proposed change for each finding is the simpler alternative, or "delete it".
- Back-end, build, and infrastructure performance belongs to `enhance-code`; user-perceived speed (feedback, layout shifts) belongs to `enhance-ux`.

## Tags

`delete`, `built-in`, `css`, `state`, `runtime`, `over-engineered`, `framework`
