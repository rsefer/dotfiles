# Enhance protocol

Shared rules for `enhance` and every `enhance-*` lens it runs. A lens adds its own questions, tags, and scope; everything below applies to all of them.

## Before you start

- This is a **read-only review**: report findings, do not change code.
- Read the repo's README and AGENTS.md/CLAUDE.md first, so suggestions fit what the project is for, who uses it, how it is run, and how it is checked (lint, tests, hooks).
- If the user named a focus area, stay inside it.
- Profile the project (next section) before you work through the lens's questions.

## Fit the review to the project

Projects differ, and so does what a good review of them looks like. A WordPress site, a command-line tool, and a multi-client SaaS product have different users, risks, and standards. Review each for what it is. Do not run one generic checklist against everything.

**1. Profile the project.** Before any findings, work out from the README, AGENTS.md, manifests (`composer.json`, `style.css`/`theme.json`, `package.json`, `Cargo.toml`), and the layout of the code:

- **Type:** what it is (WordPress theme, plugin, or site; CLI or developer tool; library; multi-client SaaS; internal app; personal scripts or config; static site; and so on).
- **Users:** who depends on it and how many (just the owner, a team, a client, many customers).
- **Stakes:** what a failure costs (an annoyance, lost data, lost money, a breach of other people's data).
- **How it runs:** where it is deployed, and how it is changed and released.

State this as one or two lines at the top of your output. If you are unsure, state your best reading as an assumption and continue; ask only if a wrong guess would change most of the findings. If one repository holds several kinds of project (a monorepo, a theme plus a plugin), profile each part and apply the matching standard to each.

**2. Let the profile decide what to look at.**

- **Weigh heavily** what this kind of project depends on, and hold it to the standard its stakes call for.
- **Skip** what does not apply to this kind of project, and what it would not miss. Do not report on a skipped area, and do not write "n/a" items to show coverage. One line naming what you skipped and why is enough.
- **Use the project's own ecosystem and conventions** as the measure. In WordPress that means core blocks, `theme.json`, hooks, and the plugin and theme APIs before custom code. In a CLI it means the platform's conventions for flags, streams, and exit codes. Do not recommend another ecosystem's practices.
- **Match the bar to the stakes.** Something that guards other people's data or money needs a high bar. A personal script needs a low one, and heavy process there is itself a finding.

The table is a guide to the reasoning, not a lookup. For a type that is not listed, ask the same questions: who relies on this, what would hurt them, and what would they never miss.

| Type | Weigh heavily | Usually skip |
| --- | --- | --- |
| WordPress site, theme, or plugin | Using core features before custom code, editor and front-end parity, plugin conflicts and updates, caching and page speed, escaping and capability and nonce checks, backups, and (for public sites) accessibility and SEO | Multi-tenant architecture, API versioning, deploy pipelines and observability beyond what the host provides, build tooling the site does not use |
| CLI or developer tool | Flags, defaults, `--help`, output and exit codes, error messages, installation and portability, safe re-runs, what it does to the user's files | Responsive layout, SEO, accessibility of a graphical interface, uptime and monitoring |
| Multi-client SaaS | Tenant isolation, authorization on every path, data privacy and retention, migrations, onboarding, billing paths, observability, reliability under load, cost per customer, tests on money and access code | Optimizing code that runs rarely, polish on internal admin screens ahead of customer-facing flows |
| Library or package | Public API clarity and stability, semver and changelog, docs and examples for users, tests of the contract, minimal dependencies | Deployment, product features, UI polish |
| Personal scripts or config | Safety (nothing destructive without a look), idempotent re-runs, working on a new machine, clear failure messages | Scale, monitoring, formal process, extensive tests or docs beyond what protects the owner from mistakes |

## Principles

- Ground every suggestion in the actual code and how the project is used. No generic best-practice lists.
- **Question whether we need it before changing or adding it.** Deletion beats refactoring; refactoring beats adding. A new feature or abstraction must earn its ongoing maintenance cost; if something existing already covers 80% of it, say so and suggest the smaller change.
- Prefer high impact for low effort. A small fix that removes real friction beats a large rewrite.
- Don't suggest rewrites, new frameworks, or tooling swaps unless the current choice is demonstrably costing something.
- Fit the project's scope and type. Don't propose turning a small personal tool into a platform, and don't hold a high-stakes product to a hobby project's standard.
- Before each finding, ask: would the people who use or run this project miss it if it never happened? If not, drop it.
- Respect the project's stated conventions and constraints (see AGENTS.md).
- Stay in your lens. If you spot something that belongs to another lens, mention it in one line and name the lens, unless it blocks your own findings.

## Output

- Open with the project profile (type, users, stakes, how it runs) and any areas skipped, each in one line.
- Give concrete evidence for every finding: file paths and line numbers, plus the relevant snippet, measurement, TODO, issue, or manual step.
- For each finding, state: what it is, why it matters (who benefits, or what it costs), the proposed change (a sentence or two; "delete it" counts), and rough effort (S/M/L).
- Group by tier: **Quick wins** (high impact, small effort), **Worth planning** (high impact, larger effort), **Nice to have**. Within a tier, order by impact. Tag each finding with one of the lens's tags. A lens may define its own grouping in an **Output** section (as `enhance-features` does, by size); when run on its own, use that. When run by `enhance`, the merged tiers apply.
- Skip speculative or low-value nitpicks; if a question has no real findings, say so briefly.
- End by asking which findings to implement.
