#!/usr/bin/env bash
# ClickUp helper for the `clickup` skill. Needs: bash, curl, jq. Optional: 1Password CLI (op).
# Usage: clickup.sh task <id|url|CU-id> | list | check | branch <id|url>
set -euo pipefail

API="https://api.clickup.com/api/v2"
CONFIG="${CLICKUP_CONFIG:-$HOME/.config/clickup/env}"
# shellcheck disable=SC1090
[[ -f "$CONFIG" ]] && source "$CONFIG"

die() { echo "clickup: $*" >&2; exit 1; }

TOKEN=""
token() {
  if [[ -z "$TOKEN" ]]; then
    if [[ -n "${CLICKUP_API_TOKEN:-}" ]]; then TOKEN="$CLICKUP_API_TOKEN"
    elif [[ -n "${CLICKUP_OP_REF:-}" ]]; then TOKEN="$(op read ${CLICKUP_OP_ACCOUNT:+--account "$CLICKUP_OP_ACCOUNT"} "$CLICKUP_OP_REF")" || die "op read failed for CLICKUP_OP_REF (account: ${CLICKUP_OP_ACCOUNT:-default})"
    else die "no token. Set CLICKUP_API_TOKEN or CLICKUP_OP_REF in $CONFIG"; fi
  fi
  printf %s "$TOKEN"
}

# api /path [key=value ...]  -> JSON on stdout
api() {
  local path=$1; shift
  local args=() kv
  for kv in "$@"; do args+=(--data-urlencode "$kv"); done
  local t; t=$(token) || exit 1
  curl -fsS -G -H "Authorization: $t" "${args[@]+"${args[@]}"}" "$API$path" \
    || die "API call failed: $path (check token / task access)"
}

# URL, "CU-abc123" or "abc123" -> "abc123"
parse_ref() {
  local r=$1
  r=${r%%[?#]*}; r=${r%/}; r=${r##*/}
  r=${r#CU-}; r=${r#cu-}
  printf %s "$r"
}

slug() { printf %s "$1" | sed -E 's/[^A-Za-z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-50 | sed -E 's/-+$//'; }

team_id() {
  if [[ -n "${CLICKUP_TEAM_ID:-}" ]]; then printf %s "$CLICKUP_TEAM_ID"; return; fi
  local teams; teams=$(api /team)
  [[ $(jq '.teams|length' <<<"$teams") == 1 ]] \
    || die "multiple workspaces; set CLICKUP_TEAM_ID in $CONFIG: $(jq -r '[.teams[]|"\(.id)=\(.name)"]|join(", ")' <<<"$teams")"
  jq -r '.teams[0].id' <<<"$teams"
}

render_task() { # $1 branch, stdin: task JSON, $2 comments JSON
  jq -r --arg branch "$1" --argjson c "$2" '
    def d: if . then (tonumber/1000|strftime("%Y-%m-%d")) else "none" end;
    def dflt(x): if . == "" or . == null then x else . end;
    "# CU-\(.id): \(.name)", "",
    "Branch: \($branch)",
    "URL: \(.url)",
    "Status: \(.status.status) | Priority: \(.priority.priority // "none") | Due: \(.due_date|d)",
    "List: \(.list.name // "?") | Assignees: \([.assignees[].username]|join(", ")|dflt("none")) | Tags: \([.tags[].name]|join(", ")|dflt("none"))",
    "", "## Description", "", ((.markdown_description // .description // "")|dflt("(none)")),
    (if ((.subtasks//[])|length) > 0 then "", "## Subtasks", (.subtasks[]|"- [\(.status.status)] \(.name) (CU-\(.id))") else empty end),
    (if ((.checklists//[])|length) > 0 then "", "## Checklists", (.checklists[]|"### \(.name)", (.items[]|"- [\(if .resolved then "x" else " " end)] \(.name)")) else empty end),
    (if ((.attachments//[])|length) > 0 then "", "## Attachments", (.attachments[]|"- \(.title): \(.url)") else empty end),
    (if (($c.comments//[])|length) > 0 then "", "## Comments (oldest first)", ($c.comments|reverse|.[]|"**\(.user.username)** (\(.date|d)): \(.comment_text)") else empty end)
  '
}

cmd_task() {
  [[ $# -ge 1 ]] || die "usage: task <id|url>"
  local id; id=$(parse_ref "$1")
  local q=(include_subtasks=true include_markdown_description=true)
  [[ $id == *-* ]] && q+=(custom_task_ids=true "team_id=$(team_id)")   # custom IDs like ABC-123
  local task comments
  task=$(api "/task/$id" "${q[@]}")
  comments=$(api "/task/$id/comment" "${q[@]:2}")
  render_task "CU-$(jq -r .id <<<"$task")_$(slug "$(jq -r .name <<<"$task")")" "$comments" <<<"$task"
}

cmd_branch() {
  local task; task=$(api "/task/$(parse_ref "$1")")
  echo "CU-$(jq -r .id <<<"$task")_$(slug "$(jq -r .name <<<"$task")")"
}

cmd_list() { # open tasks assigned to me (all workspaces unless CLICKUP_TEAM_ID is set)
  local me team teams; me=$(api /user | jq -r .user.id)
  if [[ -n "${CLICKUP_TEAM_ID:-}" ]]; then teams=$CLICKUP_TEAM_ID; else teams=$(api /team | jq -r '.teams[].id'); fi
  for team in $teams; do
    api "/team/$team/task" "assignees[]=$me" include_closed=false subtasks=true order_by=updated \
      | jq -r --arg t "$team" '.tasks[]|[.id,.status.status,(.list.name//"?"),.name,"ws:"+$t]|@tsv'
  done | column -t -s $'\t'
}

cmd_check() {
  api /user | jq -r '"ok: \(.user.username) (\(.user.email))"'
  api /team | jq -r '.teams[]|"workspace: \(.id) \(.name)"'
}

main() {
  local c=${1:-}; shift || true
  case "$c" in
    task) cmd_task "$@" ;; branch) cmd_branch "$@" ;; list) cmd_list ;; check) cmd_check ;;
    *) die "usage: clickup.sh task <id|url> | branch <id|url> | list | check" ;;
  esac
}
if [[ "${BASH_SOURCE[0]:-$0}" == "$0" ]]; then main "$@"; fi
