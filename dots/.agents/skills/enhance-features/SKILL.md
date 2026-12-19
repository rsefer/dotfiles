---
name: enhance-features
description: Review a project for features worth adding or fixing, major and minor. Looks at what the project does, who uses it, TODO/FIXME comments, open issues, manual workflows, and rough edges in UX, flags, defaults, error messages, and docs. Use when the user asks "what features should we add", "what should we build next", for a feature roadmap, or a product-minded "what's missing" pass. For code quality, structure, tests, performance, and cost, use enhance-code instead.
disable-model-invocation: true
---

# Enhance Features

Review this project for features worth adding, finishing, or fixing. This is a read-only review: report findings, do not change code. Ask which ones to implement afterwards.

Read the repo's README and AGENTS.md/CLAUDE.md first, so suggestions fit what the project is for, who uses it, and how it is run. If the user named a focus area, stay inside it.

## Questions to answer

Work through each of these across the whole project:

1. **Major features:** What larger capabilities would clearly pay off, given what the project already does and who uses it? Look at the README, TODO/FIXME/HACK comments, open issues and PRs (`gh issue list` if available), and workflows that are still manual or repeated by hand.
2. **Minor features:** What small additions would remove friction or fill an obvious gap? Missing flags, sensible defaults, shortcuts, aliases, config options, or output formats.
3. **Unfinished work:** What is half-built, stubbed, disabled, behind a flag nobody sets, or documented but not implemented?
4. **User-facing rough edges:** Where do error messages, empty states, loading states, help text, confirmations, or docs leave the user guessing? What fails silently?
5. **Robustness as a feature:** Which common situations (first run, missing config, offline, re-running, bad input, a second machine) behave badly or unsafely and deserve proper handling?
6. **Integration and automation:** What does the user do around this project by hand (copying, renaming, syncing, remembering) that the project could do itself?

## Principles

- Ground every suggestion in the actual code and how the project is used. No generic feature wish lists.
- **Question whether we need it before adding it.** A new feature must earn its ongoing maintenance cost. If something existing already covers 80% of it, say so and suggest the smaller change.
- Prefer high impact for low effort. A small fix that removes real friction beats a large new capability.
- Fit the project's scope. Don't propose turning a small personal tool into a platform.
- Respect the project's stated conventions and constraints (see AGENTS.md).
- Stay on features. Refactoring, tests, performance, and cost belong to `enhance-code`; mention one only when it blocks a feature.

## Output

- Give concrete evidence for every finding: file paths and line numbers, the relevant snippet, the TODO or issue it comes from, or the manual step it would replace.
- For each finding, state: what it is, who benefits and why it matters, the proposed change (how it would work, in a sentence or two), and rough effort (S/M/L).
- Group by tier: **Quick wins** (high impact, small effort), **Worth planning** (high impact, larger effort), **Nice to have**. Within a tier, order by impact. Tag each finding as `major`, `minor`, `unfinished`, `polish`, or `robustness`.
- Skip speculative or low-value ideas; if a question has no real findings, say so briefly.
- End by asking which findings to implement.
