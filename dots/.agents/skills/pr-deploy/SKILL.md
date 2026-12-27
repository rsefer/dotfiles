---
name: pr-deploy
description: Take the current branch all the way to merged. Sets up the pull request (pushing, resolving conflicts), waits for checks to pass, then merges it automatically and updates the local checkout. Add "release" to also cut a release, or "install" to also reinstall the app. Use when the user asks to "ship it", "merge this", "open a PR and merge when green", or "pr-deploy". To stop after the PR is open, use pr-wait.
disable-model-invocation: true
---

# pr-deploy: open the PR, wait for green, merge

Arguments, in any order: `release`, `install`. The same words in the request ("merge and release", "then reinstall") count. Without them, do neither.

Do everything `pr-wait` does, then wait for checks and merge. Invoking this skill is the user's go-ahead to merge, so don't ask again once checks pass. Everything else that looks risky is still a stop-and-ask.

Use `gh` for everything below. In T3 Code, if `pull_request_*`, `ci_logs` and `watch_pull_request` tools are listed, use those for the PR, the checks and the wait (no polling loops or `--watch`), and merge with `pull_request_merge`.

## Steps

1. **Set up the PR.** Follow steps 1–5 of the `pr-wait` skill (its `SKILL.md` sits next to this one): preflight, repo checks, resolve conflicts with the base, push, open or update the PR.
2. **Wait for checks.** `gh pr checks --watch --fail-fast` (or the T3 equivalent).
   - No checks configured: say so and continue. The repo's own pre-commit hook and `make check`-style gate from step 1 are then the only gate.
   - A check fails: read its log (`gh run view <id> --log-failed`). If the cause is in this branch and the fix is small and clearly in scope, fix it, run the repo checks, push, and wait again. If it is a flaky or infrastructure failure, rerun it once. Stop and report instead if the fix is unclear, out of scope, or this is the third attempt.
   - The base moved and the PR now conflicts or is behind: repeat step 3 of `pr-wait`, push, and wait again.
3. **Check it can merge.** `gh pr view --json mergeable,mergeStateStatus,reviewDecision`. If it is blocked by required reviews, branch protection, or anything else not about checks, stop and report what is needed. Never bypass it (no `--admin`, no disabling protections, no dismissing reviews).
4. **Merge.**
   - Method: the one the user named; otherwise squash if the repo allows it, else merge commit, else rebase (`gh repo view --json squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed`).
   - `gh pr merge <pr> --squash` (or `--merge` / `--rebase`). Use the PR title and body for the commit message so the issue ID is preserved.
   - Don't pass `--delete-branch`: it tries to check out the default branch locally, which fails in a worktree. Mention that the branch is left in place.
5. **Update the local checkout**, so the user's own copy has what was just merged.
   - Find it: the first entry of `git worktree list`. In a submodule that entry is inside `.git/modules`; the checkout is `git --git-dir="$(git rev-parse --git-common-dir)" config core.worktree`, relative to that directory.
   - `git -C <checkout> fetch origin`, then only if it is on the PR's base branch: `git -C <checkout> merge --ff-only origin/<base>`.
   - On another branch, diverged, or the fast-forward would touch uncommitted changes: leave it as it is and say why. Never stash, reset or switch branches for this.
6. **Release** (only if asked). Follow the repo's own release instructions (AGENTS.md, `docs/`, `RELEASING.md`, a release script or workflow), from the merged base branch. Ask which version bump if neither the user nor the repo says. No documented way to release: stop and ask, don't invent a tag. If the user named a project that consumes this package, update it afterward, and stop at a PR for that one unless told to merge it too.
7. **Install** (only if asked). Run the repo's documented install commands (AGENTS.md, `t3.json` scripts, Makefile), e.g. `make install`, from the checkout updated in step 5, after any release. If that checkout could not be updated, don't install an older build: say so. If the repo has both Mac and iPhone installs and the user didn't say which, run the ones for the platforms the change touches.
8. **Report.** Merge commit or PR URL, the method used, what was fixed or resolved along the way, whether the local checkout was updated, and the release and install results if asked for. If anything stopped, say exactly what and what the user needs to do.

## Never
- Merge with a failing or still-pending required check.
- Force-push, bypass hooks, use `--admin`, or merge into a branch other than the one the PR targets.
- Merge past a conflict resolution you were unsure about. Stop and ask.
