# pm skill: tasks, clients and calendar planning from any thread

Lives in `~/.claude/skills/pm/`, so `/pm` works in every project. It drives the `pm` CLI (`~/.cargo/bin/pm`) and falls back to the `sefer-pm` MCP through Executor.

## Setup
1. `pm status` should show the API and your sources. If not, run `pm login`.
2. For AI day planning, keep `pm agent` running. Without it, planning uses `--no-ai`.
3. For calendars, `pm connect google`, then `pm calendars`.

## Usage
- `/pm`: what's on today, and what changed.
- `/pm what's due this week`, `/pm find the invoice task`
- `/pm new "Fix login redirect" in acme/web`
- `/pm done 214`, `/pm due 214 friday`
- `/pm summary acme`: the client's weekly update text.
- `/pm plan my day`, `/pm plan next week`: proposes a plan; nothing is booked until you say so.

## Safety
Reads are free. Writes (create, start, done, drop, due, describe, move, launch, booking calendar events, changing planning settings) are confirmed first. Delete, onboarding, connecting accounts and similar are only run when you ask for them by name.
