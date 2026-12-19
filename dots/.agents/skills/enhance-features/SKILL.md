---
name: enhance-features
description: Review a project for user-facing features worth adding, finishing, or fixing, starting with tent-pole capabilities, then medium-sized features, then small ones. Looks at what the project does, who uses it, TODO/FIXME comments, open issues, manual workflows, and situations that fail badly for the user. Use when the user asks "what features should we add", "what should we build next", for a feature roadmap, or a product-minded "what's missing" pass. For code quality, use enhance-code; for polish of existing screens and messages, use enhance-ux.
disable-model-invocation: true
---

# Enhance Features

Review this project for user-facing features worth adding, finishing, or fixing. Follow `../enhance/protocol.md` for the read-only rule, principles, and evidence, but use the grouping under **Output** below.

"User-facing" means something the people who use the project can see, do, or rely on: capabilities, workflows, commands, screens, output, and how it behaves in common situations. Internal changes with no visible effect (refactors, tooling, tests, performance for its own sake) are out of scope.

Start by working out who the users are and what they come to the project to do. Judge every idea against that.

## Questions to answer

Go from largest to smallest, and spend most of your effort at the top.

1. **Tent-pole features:** What few larger capabilities would change what the project is worth to its users, given what it already does? Look at the README, open issues and PRs (`gh issue list` if available), recurring TODO/FIXME/HACK themes, and workflows the user still does by hand end to end. Expect only a handful, and fewer is fine.
2. **Medium features:** What mid-sized additions would make a main workflow noticeably better? This includes work that was started and not finished (stubbed, disabled, behind a flag nobody sets, documented but not implemented) and things the project could automate that the user currently copies, renames, syncs, or remembers by hand.
3. **Small features:** What small additions would remove friction or fill an obvious gap? Missing flags, sensible defaults, shortcuts, aliases, config options, or output formats.
4. **Situations that go wrong for the user:** Which common situations (first run, missing config, offline, re-running, bad input, a second machine) behave badly or unsafely and deserve proper handling? What fails silently? Report these only where the user would notice or lose something, and size each one with the groups above.

## Principles

- Stay on user-facing things. Refactoring, performance, and cost belong to `enhance-code`; tests to `enhance-testing`; error messages, empty states, and help text to `enhance-ux`; accessibility to `enhance-a11y`; docs to `enhance-docs`. Mention one only when it blocks a feature.
- Fit the project's scope. A small personal tool needs a few good additions, not a roadmap.
- Fewer, better ideas beat a long list. Do not pad a group to fill it.

## Output

Group findings by size instead of by effort tier, in this order: **Tent-pole**, **Medium**, **Small**. Within a group, order by how much it matters to users. Each finding states what it is, who benefits and why, how it would work in a sentence or two, and rough effort (S/M/L). Evidence is the TODO, issue, manual step, or code that shows the need. Tag each with `tent-pole`, `medium`, `small`, and add `unfinished` or `robustness` where it applies. End by asking which to implement.

## Tags

`tent-pole`, `medium`, `small`, `unfinished`, `robustness`
