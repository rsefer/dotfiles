---
name: enhance-code
description: Review a project's code for ways to make it better, excluding new features. Looks at organization and refactoring, naming and module boundaries, duplication, missing or weak tests, performance bottlenecks, cost reduction (dependencies, CI, API and LLM usage, infrastructure), and a quick simplification pass. Use when the user asks to improve code quality, structure, maintainability, speed, or running costs. For new or missing features, use enhance-features instead. For deletion and complexity in depth, use simplicity-audit.
disable-model-invocation: true
---

# Enhance Code

Review this project's code for ways to make it better, without adding features. This is a read-only review: report findings, do not change code. Ask which ones to implement afterwards.

Read the repo's README and AGENTS.md/CLAUDE.md first, so suggestions fit what the project is for and how it is checked (lint, tests, hooks). If the user named a focus area, stay inside it.

## Questions to answer

Work through each of these across the whole codebase:

1. **Organization and refactoring:** Where do structure, naming, module boundaries, duplication, dead configuration, or tangled responsibilities make the code harder to change than it should be?
2. **Correctness and robustness:** Where are error handling, edge cases, unquoted or unchecked inputs, races, or silent failures likely to bite? Only report ones you can point to in the code.
3. **Testing:** Which risky or critical code has no tests? Which tests are flaky, slow, or assert nothing useful? Name the few tests that would buy the most confidence.
4. **Simplification:** What could be deleted or made simpler? Do a quick pass and point to `simplicity-audit` for the thorough version rather than repeating it.
5. **Performance:** Where are the measurable bottlenecks (startup time, build, queries, network, bundle size, hot loops)? Prefer evidence from the code or a quick measurement (`time`, profiler output, bundle analyzer) over guesses.
6. **Cost reduction:** Where are we spending money, time, or tokens we don't need to? Paid services or plans, API calls that could be cached or batched, oversized infrastructure, slow CI, heavy or unused dependencies, wasteful LLM usage.
7. **Tooling and maintainability:** Are lint, formatting, type checks, hooks, and docs doing their job? What drift (stale docs, outdated or duplicated dependencies, inconsistent conventions) will cost time later?

## Principles

- Ground every suggestion in the actual code. No generic best-practice lists.
- Prefer high impact for low effort. A small fix that removes real friction beats a large rewrite.
- **Question whether we need it before changing it.** Deletion beats refactoring; refactoring beats adding.
- Don't suggest rewrites, new frameworks, or tooling swaps unless the current choice is demonstrably costing something.
- Refactors must preserve behavior. Flag anything that would change behavior as a separate item.
- Respect the project's stated conventions and constraints (see AGENTS.md).
- Stay on code. New capabilities belong to `enhance-features`.

## Output

- Give concrete evidence for every finding: file paths and line numbers, plus the relevant snippet or measurement.
- For each finding, state: what it is, why it matters, the proposed change, and rough effort (S/M/L).
- Group by tier: **Quick wins** (high impact, small effort), **Worth planning** (high impact, larger effort), **Nice to have**. Within a tier, order by impact. Tag each finding with its category: `refactor`, `robustness`, `testing`, `simplification`, `performance`, `cost`, or `tooling`.
- Skip speculative or low-value nitpicks; if a category has no real findings, say so briefly.
- End by asking which findings to implement.
