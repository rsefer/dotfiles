---
name: simplicity-audit
description: Comprehensive audit of a project for things to simplify, delete, or make more efficient. Looks for hand-rolled code that native browser APIs, modern CSS, or existing dependencies already handle, unnecessary state/effects/refs/memoization, needless complexity, framework fights, and missed perceived-performance wins. Use when the user asks for a simplification audit, a "what can we delete" review, or a codebase-wide efficiency and complexity review.
disable-model-invocation: true
---

# Simplicity Audit

Do a comprehensive audit of this project and look for things we could simplify, improve, or make more efficient. This is a read-only review: report findings, do not change code.

## Questions to answer

Work through each of these across the whole codebase:

1. **Hand-rolled vs. built-in:** What are we unnecessarily hand-rolling that could be handled by native browser APIs, modern CSS, or dependencies we already use?
2. **JS that should be CSS:** What are we solving with JavaScript that could be solved entirely with CSS?
3. **Unnecessary React-style machinery:** Where do we have unnecessary state, effects, refs, or memoization?
4. **Runtime cost:** Where can we avoid expensive computations, unnecessary re-renders, or layout thrashing?
5. **Over-engineering:** Which components, abstractions, and utilities are more complex than they need to be?
6. **Fighting the framework:** Where are we working against the framework instead of using its built-in features?
7. **Perceived performance:** Where could we improve it through immediate feedback, optimistic updates, or preventing layout shifts?
8. **Dead weight:** What code could we delete entirely without changing the user experience?

## Principles

- Prioritize simplicity, readability, maintainability, and performance.
- Avoid premature optimization and unnecessary abstractions.
- Prefer explicit, readable code over clever solutions.
- **Before suggesting how to improve something, question whether we even need it in the first place.** Deletion beats refactoring; refactoring beats adding.

## Output

- Give concrete examples from the codebase for every finding (file paths and line numbers, plus the relevant snippet).
- For each finding, state: what it is, why it's unnecessary or costly, and the simpler alternative (or "delete it").
- Prioritize findings by impact (highest first). Group by impact tier rather than by question number.
- Skip speculative or low-value nitpicks; if a category has no real findings, say so briefly.
