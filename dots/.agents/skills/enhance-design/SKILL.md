---
name: enhance-design
description: Audit all of a project's design elements for consistency, especially margins, padding and borders, and strengthen its design system, guided by The Design of Everyday Things and Don't Make Me Think. Consults the user on typography and icon changes that would alter the system. Use when the user asks for a design, visual consistency or design system audit. For states, flows and responsive behavior, use enhance-ux; for accessibility, enhance-a11y.
disable-model-invocation: true
---

# Enhance Design

Audit this project's design elements for consistency and find ways to strengthen its design system. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format. If the project has no visual interface, say so and stop.

## Find the design system first

Read the tokens, theme, shared components and style guidelines the project follows, including any it takes from a shared package (Sefer Design Co. apps: `~/sites/sdc/brand/tokens/tokens.json` and `guidelines/`). That is the measure. If there is none, infer it from the most common values and say so.

## Questions to answer

1. **Spacing:** Where do margins, padding, gaps and alignment use literals, off-scale values, or differ between things that play the same role?
2. **Borders and shape:** Where do border width, color and style, dividers, radius and shadows drift or double up? Which borders could go, with spacing doing the job?
3. **Everything else:** Where do type, color, icons, control sizes and component variants (including hover, focus, disabled, light and dark) drift?
4. **Gaps in the system:** Which values or patterns repeat without a token or shared component? Which tokens or variants are unused or near duplicates?
5. **Self-evidence:** Where must a user stop and think? Is it obvious what can be clicked, what a control will do, what just happened, and what matters most on the screen?

## Principles

- **The Design of Everyday Things:** visible affordances and signifiers, natural mapping, immediate feedback, constraints that prevent errors.
- **Don't Make Me Think:** self-evident screens, clear hierarchy, familiar conventions, fewer words and choices.
- Fix the token or shared component, not each instance. Extend the existing system before inventing one.
- Audit every screen and component, not a sample. Say what you did not cover.
- Verify in the markup and styles. Screenshot off screen where possible; mark visual claims you could not confirm as unverified.
- States, flows and responsive behavior belong to `enhance-ux`; accessibility to `enhance-a11y`.

## Consult on typography and icons

Do not decide changes to typefaces, the type scale, weights, the icon set or icon style. Present each as a question: what it is now, two or three options with tradeoffs, what it would affect, and your recommendation. Nothing changes until the user picks. Using the existing type and icons consistently is an ordinary finding.

## Output

The protocol's format, then a **Decisions for you** section with the typography and icon questions. Note which findings change a shared design system outside this project.

## Tags

`spacing`, `borders`, `components`, `tokens`, `clarity`, `type-icons`
