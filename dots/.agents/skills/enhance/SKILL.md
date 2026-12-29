---
name: enhance
description: Comprehensive review of a project for ways to make it better, by running every default enhance lens in one pass and merging the results into one ranked list. Lenses cover features, code, bugs, testing, simplicity, platform, security, UX, design, ops, and docs; accessibility, SEO, and energy are available but only run when asked. Say "quick" for a fast, cheap pass of the top few findings. Use when the user asks "how can we improve this", for an enhancement review, a roadmap of improvements, or a codebase-wide "what should we do next" pass. To go deep on one lens, invoke it directly.
disable-model-invocation: true
---

# Enhance

Run a full improvement review of this project: apply each lens below, then merge everything into a single ranked list.

Read `protocol.md` in this skill's directory first. It holds the rules shared by every lens (read-only, principles, evidence, tiers, output format), and they apply here unchanged.

## Profile first, then choose

Do the project profile from `protocol.md` before anything else, once, for the whole run. The lenses share it; do not redo it per lens. The profile decides which lenses and questions are worth running:

- A lens belongs in the run only if this kind of project would benefit from it. A command-line tool has no use for the UX responsive questions or SEO; a personal dotfiles repo gets little from ops beyond setup and recovery; a multi-client SaaS needs security, ops, and testing at full depth.
- Within a lens that runs, weight the questions the profile makes important and skip the rest.
- Do less when less is right. A small, low-stakes project should come back with a short list. Padding every lens to look thorough is the failure to avoid.

## Lenses

Each lens is its own skill with its own questions and tags. To run one, read that skill's `SKILL.md` and work through its **Questions to answer** and **Principles**. Ignore its Output section; the merged output below replaces it, except that Design's **Decisions for you** questions are kept, after the tiers.

| Lens | Skill file | Default | Covers |
| --- | --- | --- | --- |
| Features | `../enhance-features/SKILL.md` | yes | User-facing features, tent-pole first, then medium, then small |
| Code | `../enhance-code/SKILL.md` | yes | Structure, robustness, performance, cost, tooling |
| Bugs | `../enhance-bugs/SKILL.md` | yes | Real bugs with a traced failing scenario; the costliest lens to run |
| Testing | `../enhance-testing/SKILL.md` | yes | The few necessary tests; weak or flaky ones. Empty is a valid result |
| Simplicity | `../enhance-simplicity/SKILL.md` | yes | What to delete, replace with built-ins, or stop over-engineering |
| Platform | `../enhance-platform/SKILL.md` | yes | Native browser and OS APIs in place of custom or framework code, and unused platform features |
| Security | `../enhance-security/SKILL.md` | yes | Secrets, injection, access, supply chain, exposure |
| UX | `../enhance-ux/SKILL.md` | yes | Responsive behavior, consistency, states, flows, perceived speed |
| Design | `../enhance-design/SKILL.md` | yes | Visual consistency (spacing, borders, components), the design system, self-evident screens; consults on type and icons |
| Ops | `../enhance-ops/SKILL.md` | yes | CI, deploy, observability, jobs, backups, maintenance, setup |
| Docs | `../enhance-docs/SKILL.md` | yes | Accurate, concise, general docs; cuts as much as it adds |
| Accessibility | `../enhance-a11y/SKILL.md` | **no** | WCAG 2.2 AA barriers in a web or native UI |
| SEO | `../enhance-seo/SKILL.md` | **no** | Search visibility of a website |
| Energy | `../enhance-energy/SKILL.md` | **no** | Battery, power, and network use, including idle server costs |

- Run the **default** lenses that fit the profile, unless the user names specific ones, in which case run only those.
- Run a non-default lens only when the user asks for it by name (for example "enhance, including a11y and seo"). If the profile shows a public website or app and you did not run them, end the output with one line offering `enhance-a11y` and `enhance-seo`. Offer `enhance-energy` the same way for an app or service that runs continuously.
- Skip a lens when it cannot apply or the project would not benefit (no user interface for UX, design or accessibility, no website for SEO), and skip individual questions that do not fit (for example, the CSS and React questions in a shell-script repo). Say which lenses you skipped and why, in one line.

## Quick mode

If the user says "quick" (or asks for a fast or cheap pass), trade depth for speed:

- Profile the project, then run only the **Features** and **Code** lenses, unless the user named others.
- Read lightly: the README, AGENTS.md, the entry points, and the files that change most (`git log`). Do not sweep the whole tree.
- Report at most **five findings** in total, best first, from Quick wins and Worth planning only. No Nice to have tier.
- Do not delegate to subagents.
- End with one line naming the lenses you did not run, and offer to run them in full.

## Delegating to cheaper models

Optional, and only for a full run on a large project. Skip it for quick mode, for small projects, and when your environment has no subagents or no way to choose a model. In those cases run every lens yourself.

Each subagent starts with an empty context and reads the project itself, so delegating raises total tokens and wall-clock parallelism, and only lowers cost if the cheaper model's price advantage outweighs the repeated reading. Use it when a project is large enough that the lenses can run in parallel.

- **Fine on a cheaper, faster model** (pattern-finding, mechanical checks): Docs, Simplicity, Platform, UX, Ops, Accessibility, SEO, Energy.
- **Keep at your own tier** (judgment, and where a missed or invented finding is costly): Bugs, Security, Testing, Features, Code, Design.

When you delegate a lens, give the subagent the project profile, the paths to `protocol.md` and the lens file, and any focus area, and ask for findings in the protocol's format with evidence. Before merging, check the evidence for the top findings yourself, since a cheaper model is more likely to report something that is not real. Use whatever subagent mechanism and model names your environment provides; do not assume particular model names.

## Merging

- A finding raised by more than one lens (the same file or the same root cause) becomes one finding, tagged with each relevant lens tag.
- Rank across lenses, not within them: one list of tiers, ordered by impact. Keep the features lens's size tag (`tent-pole`, `medium`, `small`) on its findings; a tent-pole feature belongs in **Worth planning**.
- A lens that finds nothing (testing and docs often should) contributes nothing. Do not add findings to fill a tier.
- Where a lens suggests adding something and another suggests deleting it, say so and recommend one.
- Security findings with a plausible exploit path, and confirmed bugs on a main path, go in the top tier regardless of effort.

## Adding a lens

Create `../enhance-<name>/SKILL.md` with a description, **Questions to answer**, lens-specific **Principles**, and a **Tags** line, then add a row to the table above (set Default to `no` if it should be opt-in). Point it at `../enhance/protocol.md` rather than restating the shared rules, and name the neighboring lenses in Principles where scopes touch.
