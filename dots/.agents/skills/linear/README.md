# linear skill: work on Linear issues from T3 Code

Repo-agnostic. Lives in `~/.claude/skills/linear/`, so `/linear` works in every T3 project.

## One-time setup
1. In Linear: avatar → Settings → Security & access → Personal API keys → create a key (`lin_api_...`). Read-only scope is enough.
2. Store it in 1Password (e.g. item "Linear API", field `credential`).
3. Create `~/.config/linear/env` (chmod 600):
   ```sh
   LINEAR_OP_REF="op://<vault>/<item>/<field>"   # preferred; read via `op read` at run time
   LINEAR_OP_ACCOUNT="<account>.1password.com"   # pins the op account (see `op account list`); omit to use op's default
   # LINEAR_API_KEY="lin_api_..."                 # alternative: plain key
   # LINEAR_DEFAULT_TEAM="ENG"                    # lets you pass a bare number: `/linear 123` → ENG-123
   ```
4. Verify: `~/.claude/skills/linear/linear.sh check`

## Usage (inside any T3 thread)
- `/linear ENG-123`: fetch the issue, switch this thread's checkout to Linear's branch, and do the work here.
- `/linear --plan ENG-123`: same, but plan first and wait for approval.
- `/linear --new ENG-123`: launch a separate thread (own worktree) instead of working in the current one.
- `/linear ENG-123 ENG-124` or `https://linear.app/acme/issue/ENG-123/...`: several issues launch one thread each.
- `/linear --project <name> ENG-123`: launch into another T3 project (implies `--new`).
- `/linear`: list your open issues and pick.

## Notes
- The agent commits locally but never pushes or opens a PR on its own; ask for it when you're ready.
- Read-only against Linear.
- Branch names follow your Linear git-branch-format setting (Settings → Account → Preferences), so they stay consistent with Linear's GitHub integration.
- To use another repo, nothing to configure: the thread launches in whichever T3 project you invoke it from.
