---
name: pm
description: Talk to pm, the cross-source task and client manager (GitHub, ClickUp, Linear, Jira), through the `pm` CLI or the sefer-pm MCP. Use when the user asks what's on their plate, today/upcoming tasks, what changed, a client's weekly summary, to find/create/start/finish/drop a task, set a plan or due date, or to plan their day or week from their calendars ("plan my day", "agenda", "book it", "move lunch"). Also use for pm task ids and pm settings (working hours, calendars).
---

# pm: tasks, clients and calendar planning

pm aggregates tasks from GitHub, ClickUp, Linear and Jira, grouped by client and project, and plans days against Google calendars. Reach it two ways:

1. **CLI (default):** `pm … --json` through Bash. Covers everything.
2. **MCP fallback:** `tools["sefer-pm"]` through Executor (`search`, then `call`/`execute`). Use it only when `pm` is missing from PATH or `pm status` fails. It covers reads, `create_task` and `start_task_thread` only; for anything else say the CLI is needed.

If both are unavailable or signed out, tell the user to run `pm login`. Never ask for credentials in chat.

Start with `pm status` when unsure about health. It shows each source's sync state and the agent.

## Reading (no confirmation needed)
- `pm today`: overdue, planned or due today/tomorrow. `pm upcoming`: grouped by day.
- `pm ls [--client C] [--project P] [--source github|clickup|linear|jira] [--state open|active|done|all] [--focus] [-q text] --json`
- `pm search <q>`: tasks, projects, clients, notes.
- `pm show <id>`: one task with branch and prompt. `pm prompt <id>`: the task as an agent prompt. `pm url <id>`.
- `pm pr <id>`: pull request checks and review state.
- `pm changes --keep`: what changed at the sources. **Always pass `--keep`** so a peek doesn't mark items seen. Only run it without `--keep` if the user asks to mark them seen.
- `pm summary <client> [--days N]`: the client's week as text for an update (don't use `--copy` unless asked).
- `pm clients`, `pm projects`, `pm client <slug>`, `pm project <p>`.

Present task lists compactly: `id  state  client/project  title  (due/planned)`. Task ids are pm's own numeric ids, not the source's (ENG-123, #45).

## Writing (confirm first)
These change real data at the source (Linear, ClickUp, GitHub, Jira). Before running one, state exactly what will change (task, field, old → new) and wait for a yes. A direct, specific instruction like "mark 214 done" counts as the yes; show the result after.

| Intent | Command |
|---|---|
| Create | `pm new "<title>" -p client/project [-b body] [--due D] [--in <destination>] [--unassigned]`; list places with `pm new -p <p> --destinations` when the project follows several |
| Start | `pm start <id>` (assigns to you, moves to a working status) |
| Finish / reopen / drop | `pm done <id>`, `pm reopen <id>`, `pm drop <id>` (drop = not planned / cancelled) |
| Due date at source | `pm due <id> today\|tomorrow\|monday\|+N\|YYYY-MM-DD\|none` (GitHub has no due dates) |
| Plan day (pm only, nothing changes at source) | `pm plan <id> <when>` |
| Description | `pm describe <id> "<markdown>"` or `--file`; replaces the old text, so show the old one first |
| Move Linear task | `pm move <id> client/project` |
| Star | `pm focus <id> [--off]` |
| Launch an agent | `pm launch <id> [--app t3\|claude\|codex] [--new] [--fix-ci] [--address-review]` |
| Re-run failed checks | `pm pr <id> --rerun` |

Never run `pm delete`, `pm onboard*`, `pm new-repo`, `pm client`/`pm project` edits, `pm connect`, `pm accounts`, `pm webhooks` or `pm logout` unless the user asks for that by name, and confirm each time. `pm delete` is irreversible at the source.

To actually work on a task in a thread, prefer the `/linear` or `/clickup` skills for those sources, or `pm launch` to start a separate agent. Don't duplicate their branch workflow here.

## Agenda and calendar planning
`pm agenda [day|week] [DATE]` builds a plan from Google calendars plus tasks. Without a date it means today, or tomorrow after 2pm.

Flow:
1. **Propose:** `pm agenda day [DATE] --json` (add `week` for a week; `--by project|task`; `--no-ai` for the rule-based plan). This makes a plan with an id but **does not touch the calendar**. Show it as a time-ordered list.
2. **Adjust:** `pm agenda --id <ID> -i "<change in plain words>"`, or ignore noisy events with `--id <ID> --ignore "<title text>"` then `--rerun`. `--unignore "<text>"|all` reverses it. Repeat until the user is happy.
3. **Book (confirm first):** `pm agenda --id <ID> --book` puts events on their real calendar. Summarize what will be added and where before running it.
4. **Undo:** `--unbook` removes the booked events; `--discard` deletes the plan and its events. Confirm `--discard`.
5. **Review:** `pm agenda day [DATE] --show` shows the newest plan.

Settings:
- `pm planning --json` shows working hours, workdays, breaks, lunch, buffer, block and task lengths, AI on/off, preferences, timezone. Changing any of them (`--work-start`, `--work-end`, `--workdays`, `--break`, `--lunch`, `--buffer`, `--max-day`, `--by`, `--ai`, `--preferences`, `--timezone`…) is a write: confirm first.
- `pm calendars --json` lists calendars. `pm calendars use|ignore <ids>` picks which are read when planning; `pm calendars target [id]` picks where planned events land (with no id: each account's main calendar); `pm calendars sync` rereads the list. Confirm `target` changes, since events get written there.
- AI planning needs `pm agent` running (check `pm status`). If it isn't, use `--no-ai`.
- Planning a task for a day (`pm plan`) is separate from booking: it only tells pm to include the task.

## Notes
- Meetings and notes: `pm meeting`, `pm note`, `pm notes` exist. They are out of scope here unless the user asks; check `pm <cmd> --help` first.
- If a command's flags are unclear, run `pm <cmd> --help` rather than guessing.
- `--json` prints one object; use it for parsing, then summarize rather than dumping it.
