---
name: enhance
description: Comprehensive review of a project for ways to make it better, beyond simplification. Looks for worthwhile major and minor features, organization and refactoring, missing tests, performance wins, and cost reduction. Cousin of simplicity-audit, which covers deletion and complexity in depth. Use when the user asks "how can we improve this", for an enhancement review, a roadmap of improvements, or a codebase-wide "what should we do next" pass.
disable-model-invocation: true
---

# Enhance

Do a comprehensive review of this project and look for ways to make it better. This is a read-only review: report findings, do not change code. Ask which ones to implement afterwards.

This covers features and code in one pass. To go deeper on one side, use `enhance-features` (what to build) or `enhance-code` (structure, tests, performance, cost).

Read the repo's README and AGENTS.md/CLAUDE.md first, so suggestions fit what the project is for and how it is run.

## Questions to answer

Work through each of these across the whole codebase:

1. **Major features:** What larger capabilities would clearly pay off, given what the project already does and who uses it? Look at the README, TODO/FIXME comments, open issues, and workflows that are still manual.
2. **Minor features:** What small additions or fixes would remove friction or fill an obvious gap (missing flags, defaults, error messages, docs, shortcuts)?
3. **Organization and refactoring:** Where do structure, naming, module boundaries, duplication, or configuration make the code harder to change than it should be?
4. **Testing:** Which risky or critical code has no tests? Which tests are flaky, slow, or assert nothing useful? Name the few tests that would buy the most confidence.
5. **Simplification:** What could be deleted or made simpler? Do a quick pass here and point to `simplicity-audit` for the thorough version rather than repeating it.
6. **Performance:** Where are the measurable bottlenecks (startup, build, queries, network, bundle size, hot loops)? Prefer evidence from the code or from a quick measurement over guesses.
7. **Cost reduction:** Where are we spending money, time, or tokens that we don't need to: paid services or plans, API calls that could be cached or batched, oversized infrastructure, slow CI, heavy or unused dependencies, wasteful LLM usage?

## Principles

- Ground every suggestion in the actual code and how the project is used. No generic best-practice lists.
- Prefer high impact for low effort. A small fix that removes real friction beats a large rewrite.
- **Question whether we need it before adding it.** Deletion beats refactoring; refactoring beats adding. A new feature must earn its ongoing maintenance cost.
- Don't suggest rewrites, new frameworks, or tooling swaps unless the current choice is demonstrably costing something.
- Respect the project's stated conventions and constraints (see AGENTS.md).

## Output

- Give concrete evidence for every finding (file paths and line numbers, plus the relevant snippet or measurement).
- For each finding, state: what it is, why it matters, the proposed change, and rough effort (S/M/L).
- Group by tier: **Quick wins** (high impact, small effort), **Worth planning** (high impact, larger effort), **Nice to have**. Within a tier, order by impact. Tag each finding with its category (feature, refactor, testing, performance, cost).
- Skip speculative or low-value nitpicks; if a category has no real findings, say so briefly.
- End by asking which findings to implement.
