---
name: pm
description: Talk to pm, the cross-source task and client manager (GitHub, ClickUp, Linear, Jira), through the thin `pm` CLI or the sefer-pm MCP. Use when the user asks what's on their plate, to find, list or show tasks, clients or projects, to create/start/finish/drop/delete a task, set a due date or description, or quickly add or edit a client or project. Also use for pm task ids. Planning, calendars, sources and accounts are not in the CLI: point the user to the pm web or Apple app.
---

# pm: tasks, clients and projects

pm aggregates tasks from GitHub, ClickUp, Linear and Jira, grouped by client and project. The `pm` CLI is deliberately thin: it sees tasks, clients and projects and makes quick changes to them. Everything else (planning, calendars, connecting sources and accounts, notifications, usage and reports, starting an agent on a task) lives in the web and Apple apps. Don't look for CLI commands for those; tell the user to use the app.

Reach pm two ways:

1. **CLI (default):** `pm … --json` through Bash.
2. **MCP fallback:** `tools["sefer-pm"]` through Executor (`search`, then `call`/`execute`). Use it only when `pm` is missing from PATH or `pm status` fails. It covers reads, `create_task` and `start_task_thread` only; for anything else say the CLI is needed.

If both are unavailable or signed out, tell the user to run `pm login`. Never ask for credentials in chat.

Start with `pm status` when unsure about health. It shows the API, whether the agent is running, and task counts.

## Reading (no confirmation needed)
- `pm ls [--client C] [--project P] [--source github|clickup|linear|jira] [--state open|active|waiting|in_review|done|completed|not_planned|all] [--stale [DAYS]] [-q text] --json`
- `pm search <q>`: tasks, projects, clients.
- `pm show <id>`: one task with its details and branch. `pm url <id>`: the task's page in pm.
- `pm clients`, `pm projects [--client C] [--status active|paused|done|all] [-q text]`, `pm project show <p>`.
- `pm note ls [--task ID | --project P | --client C] [-q text]`, `pm note show <id>`, `pm note status`.

Present task lists compactly: `id  state  client/project  title  (due)`. Task ids are pm's own numeric ids, not the source's (ENG-123, #45).

## Writing (confirm first)
These change real data at the source (Linear, ClickUp, GitHub, Jira). Before running one, state exactly what will change (task, field, old → new) and wait for a yes. A direct, specific instruction like "mark 214 done" counts as the yes; show the result after.

| Intent | Command |
|---|---|
| Create | `pm new "<title>" -p client/project [-b body] [--due D] [--in <destination>] [--unassigned]`; list places with `pm new -p <p> --destinations` when the project follows several |
| Start | `pm start <id>` (assigns to you, moves to a working status) |
| In review | `pm in-review <id>` |
| Finish / reopen / drop | `pm done <id>`, `pm reopen <id>`, `pm drop <id>` (drop = not planned / cancelled) |
| Due date at source | `pm due <id> today\|tomorrow\|monday\|+N\|YYYY-MM-DD\|none` (GitHub has no due dates) |
| Description | `pm describe <id> "<markdown>"` or `--file`; replaces the old text, so show the old one first |
| Client | `pm client add <name> [--color #hex]`, `pm client edit <client> [--name] [--color] [--instructions] [--archive true\|false]` |
| Project | `pm project add <client> <name> [--repo <folder>] [--description] [--instructions]`, `pm project edit <p> [--name] [--status active\|paused\|done] [--repo] [--description] [--instructions]` |
| Note | `pm note new <title> [--task ID \| --project P \| --client C] [--content md]` |

Never run `pm delete`, `pm project rm`, `pm note rm` or `pm logout` unless the user asks for that by name, and confirm each time. `pm delete` is irreversible at the source.

## Not in the CLI
Planning a day or week, the agenda, calendars and booking events, today/upcoming views, weekly summaries and reviews, usage, notifications, connecting sources or accounts, webhooks, onboarding clients, launching an agent on a task, pull request checks, and project source settings (GitHub repositories, ClickUp lists, Linear and Jira links, accounts). If asked, say the CLI no longer does it and point to the pm web or Apple app. To actually work on a task in a thread, use the `/linear` or `/clickup` skills for those sources.

## Notes
- If a command's flags are unclear, run `pm <cmd> --help` rather than guessing.
- `--json` prints one object; use it for parsing, then summarize rather than dumping it.
