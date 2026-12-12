# clickup skill: work on ClickUp tasks from T3 Code

Repo-agnostic. Lives in `~/.claude/skills/clickup/`, so `/clickup` works in every T3 project.

## One-time setup
1. In ClickUp: avatar → Settings → Apps → API Token → generate a personal token (`pk_...`).
2. Store it in 1Password (e.g. item "ClickUp API", field `credential`).
3. Create `~/.config/clickup/env` (chmod 600):
   ```sh
   CLICKUP_OP_REF="op://<vault>/<item>/<field>"   # preferred; read via `op read` at run time
   CLICKUP_OP_ACCOUNT="<account>.1password.com"   # pins the op account (see `op account list`); omit to use op's default
   # CLICKUP_API_TOKEN="pk_..."                    # alternative: plain token
   # CLICKUP_TEAM_ID="1234567"                     # only if you belong to several workspaces
   ```
4. Verify: `~/.claude/skills/clickup/clickup.sh check`

## Usage (inside any T3 thread)
- `/clickup 86bd8kfy4`: fetch the task, switch this thread's checkout to branch `CU-86bd8kfy4_<Slug>`, and do the work here.
- `/clickup --plan 86bd8kfy4`: same, but plan first and wait for approval.
- `/clickup --new 86bd8kfy4`: launch a separate thread (own worktree) instead of working in the current one.
- `/clickup https://app.clickup.com/t/86bd8kfy4 CU-86bcfaqj8`: several tasks launch one thread each.
- `/clickup --project <name> <id>`: launch into another T3 project (implies `--new`).
- `/clickup`: list your open tasks and pick.

## Notes
- The agent commits locally but never pushes or opens a PR on its own; ask for it when you're ready.
- Read-only against ClickUp. Custom task IDs (`ABC-123`) work via `CLICKUP_TEAM_ID`.
- To use another repo, nothing to configure: the thread launches in whichever T3 project you invoke it from.
