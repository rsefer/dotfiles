---
name: try-local
description: Put work from a worktree or branch into the user's own checkout or Local WP site so they can run and test it. Use when the user says "move this to my local install", "check this out locally", "preview this on my working copy", "fast-forward main", "I can't run this code here", or "try-local".
---

# try-local: put this work where the user can run it

The work is usually in a worktree (often under `~/.t3/worktrees/`). The user runs code from the main checkout, which has their `.env`, containers or Local site.

## Steps

1. **Find the source**: the current worktree and branch, or the one the user named. Note its commits and any uncommitted or untracked files.
2. **Find the target**
   - The first entry of `git worktree list`. In a submodule that entry is inside `.git/modules`; the checkout is `git --git-dir="$(git rev-parse --git-common-dir)" config core.worktree`, relative to that directory.
   - WordPress: check that the running site loads that folder (under `~/local/<site>/app/…`, or the repo's own Docker setup). If the site loads a different clone, that clone is the target.
3. **Look before touching**: `git -C <target> status --short` and its current branch. Remember the branch and commit so you can say how to get back.
4. **Move the work**, using the first that fits:
   - The user asked for main/master, or to fast-forward: the target must be on that branch, then `git merge --ff-only <source branch>`. If it can't fast-forward, say why and ask.
   - Source is all committed: `git switch <branch>`. If the branch is checked out in the source worktree, git refuses; use `git switch --detach <branch>` and say the target is detached.
   - Source has uncommitted work: don't commit it just for this. Get the target to the source's base commit as above, then apply `git diff --binary HEAD` from the source with `git apply --3way`, and copy the untracked files that aren't ignored.
5. **Make it runnable**: only what the change needs, per the repo's AGENTS.md (dependencies, asset build, restart). Never copy `.env` files or databases over the target's. Ask before running a migration.
6. **Report**: where it is now, the URL or command to test it, what to look at, and the command to return to the previous branch.

## Never
- Stash, reset, clean, force or overwrite anything uncommitted in the target. If it gets in the way, list the files and ask.
- Push, open a PR or merge a PR.
- Open the app or a browser window unless asked.
