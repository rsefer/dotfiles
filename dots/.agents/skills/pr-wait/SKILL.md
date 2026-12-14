---
name: pr-wait
description: Get the current branch ready as a pull request and stop there. Pushes the branch, opens (or updates) the PR against the default branch, and resolves any merge conflicts with it. Does not wait for checks and does not merge. Use when the user asks to "open a PR", "set up a PR", or "pr-wait". For the full flow through merge, use pr-deploy.
disable-model-invocation: true
---

# pr-wait: open the PR, then stop

Set up a pull request for the current branch with no conflicts, and hand it back. **Do not wait for checks. Do not merge.** `pr-deploy` is the version that goes all the way.

Use `gh` for everything below. In T3 Code, if `pull_request_*` tools are listed, use those instead and link the PR to the thread.

## Steps

1. **Preflight**
   - `git status --porcelain`: if the tree is dirty, stop and ask (commit them? leave them out?). Never sweep unrelated changes into the branch.
   - Get the current branch. If it is the default branch, stop and ask for a branch name.
   - Get the default branch with `gh repo view --json defaultBranchRef -q .defaultBranchRef.name`, then `git fetch origin`.
   - If the branch has no commits beyond `origin/<default>`, say so and stop.
   - Respect any base branch the user names instead of the default.
2. **Run the repo's checks** if AGENTS.md/CLAUDE.md names them (e.g. `make check`), and fix or report failures before opening the PR. Never bypass hooks with `--no-verify`.
3. **Resolve conflicts with the base**
   - `git merge origin/<base>`. Merge rather than rebase, so a pushed branch never needs a force-push. Rebase only if the repo's docs ask for linear history and the branch has not been pushed.
   - On conflict, read both sides and keep the intent of both. Never resolve with a blanket `--ours`/`--theirs`, and never drop the other side's change to make it go away.
   - If the right resolution is not clear from the code, stop and ask, showing the conflicting hunks.
   - After resolving, rerun the checks from step 2 and commit the merge.
4. **Push**: `git push -u origin HEAD`. Plain push only; never force-push without being asked. If it is rejected as non-fast-forward, stop and ask.
5. **Open or update the PR**
   - `gh pr view --json url,state` first. If an open PR exists for the branch, reuse it and update its title/body if they are stale.
   - Otherwise `gh pr create --base <base> --title ... --body ...`. Title: a short imperative sentence, like the commit messages. Body: what changed and why, how it was checked, and anything to look at closely.
   - Include any issue ID from the branch name or commits (e.g. `SDC-123`) in the title and body, as the task or the user's instructions require. Keep the attribution line the session asks for at the end of the body.
6. **Report and stop.** Give the PR URL, whether it is mergeable, the state of any checks right now (don't wait on them), and any conflict resolutions worth a second look. Don't merge, enable auto-merge, or request reviewers unless asked.

## Notes
- Pushing and opening a PR publish work, so this skill only runs when the user invokes it (or asks for a PR directly).
- Draft or ready: open as ready unless the user says draft, or the work is plainly unfinished.
