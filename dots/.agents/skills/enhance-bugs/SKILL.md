---
name: enhance-bugs
description: Hunt for real bugs in a project's existing code: logic errors, mishandled errors, unhandled edge cases, state and ordering problems, mismatched assumptions between modules, and environment assumptions that break elsewhere. Every finding needs a concrete failing scenario traced through the code. Use when the user asks to find bugs, for a correctness review of a whole codebase, or "what is likely broken". For a pending diff only, use the built-in code-review instead.
disable-model-invocation: true
---

# Enhance Bugs

Find bugs that are in this project's code today. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

Spend effort where a bug costs the most for this kind of project (see the profile): code that handles money, data, auth, files, or the main workflow, and code that changed recently or has broken before (`git log`). Do not skim the whole tree evenly.

## Questions to answer

1. **Logic errors:** Where is a condition inverted, an off-by-one, the wrong operator, a unit or type mismatch, bad date, time zone, or rounding math, or a branch that cannot be reached?
2. **Error handling:** Where are errors swallowed, return values or exit codes ignored, cleanup skipped, or a partial failure left as bad state? Where is a retry or re-run not safe? For work that spans several systems (database, queue, payment provider, email, cache, files), suppose the process dies between each step: what state is left, who notices, and how does it recover?
3. **Edge cases and input:** What happens with empty, missing, very large, duplicate, or oddly formatted input (unicode, spaces in paths, null, zero)? In shell, where do `set -e`, pipes, globbing, or unquoted variables behave differently from what the author expects?
4. **State, ordering, and concurrency:** Assume each request, webhook, and job runs twice, possibly at once: what gets duplicated, overwritten, or lost? Prefer a fix the system enforces (database constraint, idempotency key) over a check in app code. Where are there races, stale caches, shared mutable state, double submits, re-entrancy, initialization-order assumptions, or leaked resources?
5. **Implicit states and unwritten rules:** Where is one status spread across booleans, nullable fields, timestamps, or strings? What rules does the code assume but not enforce ("an order has one successful payment"), can it reach a state that breaks one, and what is the smallest change that makes that state impossible?
6. **Mismatched assumptions:** Where do two parts of the code, or the code and its data, disagree about shape, nullability, units, or an API contract? Look at boundaries: serialization, migrations, config, and callers of changed functions.
7. **Environment assumptions:** What breaks on another machine, OS, shell, locale, permission set, or tool version, or when a dependency is missing?

## Principles

- **Every finding needs a concrete failing scenario:** the input or state, the path through the code, and the wrong result. If you cannot state all three, do not report it.
- Trace each suspect to the end before reporting. Read the callers and look for guards, defaults, or validation that already prevent it. A bug that cannot happen is not a bug.
- Try to disprove the most serious findings before reporting them. If you can use subagents, give those to a fresh one whose only job is to show they cannot happen.
- Mark each finding **confirmed** (traced fully, or reproduced) or **likely** (traced, but one step depends on something you could not see). Drop anything weaker.
- Do not report style, naming, hypothetical future bugs, or defensive checks for states that cannot occur.
- Prefer reading to running. Run something only if it is local, read-only, and safe for this machine under the repo's own rules; say what you ran.
- Stay on bugs. Exploitable input handling goes to `enhance-security`; structure and cleanup to `enhance-code`; a missing test for a bug you found can be named in one line, with details left to `enhance-testing`.
- A review of only a pending diff is the built-in `code-review`'s job.

## Tags

`logic`, `errors`, `edge-case`, `state`, `contract`, `environment`
