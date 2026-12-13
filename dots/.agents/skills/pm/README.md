# pm skill: tasks, clients and projects from any thread

Lives in `~/.claude/skills/pm/`, so `/pm` works in every project. It drives the thin `pm` CLI (`~/.cargo/bin/pm`) and falls back to the `sefer-pm` MCP through Executor. Planning, calendars and sources are in the pm web and Apple apps, not the CLI.

## Setup
1. `pm status` should show the API and the agent. If not, run `pm login`.

## Usage
- `/pm`: open tasks.
- `/pm find the invoice task`, `/pm list acme's projects`
- `/pm new "Fix login redirect" in acme/web`
- `/pm done 214`, `/pm due 214 friday`

## Safety
Reads are free. Writes (create, start, done, drop, due, describe, client and project edits) are confirmed first. Delete and removing things are only run when you ask for them by name.
