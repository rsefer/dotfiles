---
name: enhance-code
description: Review a project's code for ways to make it better, excluding new features. Looks at organization and refactoring, naming and module boundaries, duplication, performance bottlenecks, cost reduction (dependencies, API and LLM usage, infrastructure), and lint/type tooling. Use when the user asks to improve code quality, structure, maintainability, speed, or running costs. For new features, use enhance-features; for deletion and complexity, enhance-simplicity.
disable-model-invocation: true
---

# Enhance Code

Review this project's code for ways to make it better, without adding features. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

## Questions to answer

1. **Organization and refactoring:** Where do structure, naming, module boundaries, duplication, dead configuration, or tangled responsibilities make the code harder to change than it should be?
2. **Performance:** Where are the measurable bottlenecks (startup time, build, queries, network, bundle size, hot loops)? Prefer evidence from the code or a quick measurement (`time`, profiler output, bundle analyzer) over guesses.
3. **Cost reduction:** Where are we spending money, time, or tokens we don't need to? Paid services or plans, API calls that could be cached or batched, oversized infrastructure, heavy or unused dependencies, wasteful LLM usage.
4. **Tooling:** Are lint, formatting, type checks, and hooks doing their job? What inconsistent conventions or duplicated dependencies will cost time later?

## Principles

- Refactors must preserve behavior. Flag anything that would change behavior as a separate item.
- Stay on code. New capabilities belong to `enhance-features`. Deleting things and replacing hand-rolled code with built-ins belongs to `enhance-simplicity`; note such a find in one line instead of analyzing it.
- Neighboring lenses: bugs and edge-case failures go to `enhance-bugs`; exploitable input handling and secrets go to `enhance-security`; slow or flaky CI, deploys, and outdated dependencies go to `enhance-ops`; stale docs go to `enhance-docs`; missing, weak, or flaky tests go to `enhance-testing`.

## Tags

`refactor`, `performance`, `cost`, `tooling`
