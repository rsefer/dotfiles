#!/usr/bin/env bash
# Linear helper for the `linear` skill. Needs: bash, curl, jq. Optional: 1Password CLI (op).
# Usage: linear.sh task <ENG-123|url> | list | check | branch <ENG-123|url>
set -euo pipefail

API="https://api.linear.app/graphql"
CONFIG="${LINEAR_CONFIG:-$HOME/.config/linear/env}"
# shellcheck disable=SC1090
[[ -f "$CONFIG" ]] && source "$CONFIG"

die() { echo "linear: $*" >&2; exit 1; }

TOKEN=""
token() {
  if [[ -z "$TOKEN" ]]; then
    if [[ -n "${LINEAR_API_KEY:-}" ]]; then TOKEN="$LINEAR_API_KEY"
    elif [[ -n "${LINEAR_OP_REF:-}" ]]; then TOKEN="$(op read ${LINEAR_OP_ACCOUNT:+--account "$LINEAR_OP_ACCOUNT"} "$LINEAR_OP_REF")" || die "op read failed for LINEAR_OP_REF (account: ${LINEAR_OP_ACCOUNT:-default})"
    else die "no token. Set LINEAR_API_KEY or LINEAR_OP_REF in $CONFIG"; fi
  fi
  printf %s "$TOKEN"
}

# gql '<query>' [key=value ...] -> .data JSON on stdout. Variables are sent as strings.
gql() {
  local query=$1; shift
  local vars='{}' kv
  for kv in "$@"; do vars=$(jq -c --arg k "${kv%%=*}" --arg v "${kv#*=}" '.[$k]=$v' <<<"$vars"); done
  local t body resp
  t=$(token) || exit 1
  body=$(jq -n --arg q "$query" --argjson v "$vars" '{query:$q,variables:$v}')
  # No -f: GraphQL errors come back as HTTP 4xx with a JSON body we want to show.
  resp=$(curl -sS -H "Authorization: $t" -H "Content-Type: application/json" --data "$body" "$API") \
    || die "request failed (network?)"
  if jq -e '.errors' >/dev/null 2>&1 <<<"$resp"; then
    die "API error: $(jq -r '[.errors[].message]|join("; ")' <<<"$resp")"
  fi
  jq -c '.data' <<<"$resp"
}

# URL, "ENG-123" or "eng-123" -> "ENG-123"
parse_ref() {
  local r=$1
  r=${r%%[?#]*}
  [[ $r =~ /issue/([A-Za-z][A-Za-z0-9]*-[0-9]+) ]] && r=${BASH_REMATCH[1]}   # URL: ignore workspace slug like "acme-2"
  if [[ $r =~ ^([A-Za-z][A-Za-z0-9]*-[0-9]+)$ ]]; then
    printf %s "${BASH_REMATCH[1]}" | tr '[:lower:]' '[:upper:]'
  elif [[ $r =~ ^[0-9]+$ && -n "${LINEAR_DEFAULT_TEAM:-}" ]]; then
    printf %s "${LINEAR_DEFAULT_TEAM}-$r"
  else
    die "can't parse issue ref '$r' (expected ENG-123 or a linear.app URL)"
  fi
}

ISSUE_QUERY='query($id:String!){issue(id:$id){
  identifier title description url branchName priorityLabel dueDate
  state{name} team{key name} project{name} assignee{name} parent{identifier title}
  labels{nodes{name}}
  children{nodes{identifier title state{name}}}
  attachments{nodes{title url}}
  comments(first:50){nodes{body createdAt user{name}}}
}}'

render_issue() { # stdin: .data JSON
  jq -r '
    .issue as $i
    | def dflt(x): if . == "" or . == null then x else . end;
    "# \($i.identifier): \($i.title)", "",
    "Branch: \($i.branchName)",
    "URL: \($i.url)",
    "Status: \($i.state.name) | Priority: \($i.priorityLabel) | Due: \($i.dueDate|dflt("none"))",
    "Team: \($i.team.name) | Project: \($i.project.name // "none") | Assignee: \($i.assignee.name // "none") | Labels: \([$i.labels.nodes[].name]|join(", ")|dflt("none"))",
    (if $i.parent then "Parent: \($i.parent.identifier) \($i.parent.title)" else empty end),
    "", "## Description", "", ($i.description|dflt("(none)")),
    (if ($i.children.nodes|length) > 0 then "", "## Sub-issues", ($i.children.nodes[]|"- [\(.state.name)] \(.title) (\(.identifier))") else empty end),
    (if ($i.attachments.nodes|length) > 0 then "", "## Attachments", ($i.attachments.nodes[]|"- \(.title): \(.url)") else empty end),
    (if ($i.comments.nodes|length) > 0 then "", "## Comments (oldest first)", ($i.comments.nodes|sort_by(.createdAt)|.[]|"**\(.user.name // "unknown")** (\(.createdAt[:10])): \(.body)") else empty end)
  '
}

cmd_task() {
  [[ $# -ge 1 ]] || die "usage: task <ENG-123|url>"
  gql "$ISSUE_QUERY" "id=$(parse_ref "$1")" | render_issue
}

cmd_branch() {
  [[ $# -ge 1 ]] || die "usage: branch <ENG-123|url>"
  gql 'query($id:String!){issue(id:$id){branchName}}' "id=$(parse_ref "$1")" | jq -r '.issue.branchName'
}

cmd_list() { # open issues assigned to me, most recently updated first
  gql '{viewer{assignedIssues(first:50,orderBy:updatedAt,filter:{state:{type:{nin:["completed","canceled"]}}}){nodes{identifier title state{name} team{name}}}}}' \
    | jq -r '.viewer.assignedIssues.nodes[]|[.identifier,.state.name,.team.name,.title]|@tsv' | column -t -s $'\t'
}

cmd_check() {
  gql '{viewer{name email} organization{name urlKey} teams{nodes{key name}}}' \
    | jq -r '"ok: \(.viewer.name) (\(.viewer.email))", "workspace: \(.organization.name) (\(.organization.urlKey))", (.teams.nodes[]|"team: \(.key) \(.name)")'
}

main() {
  local c=${1:-}; shift || true
  case "$c" in
    task) cmd_task "$@" ;; branch) cmd_branch "$@" ;; list) cmd_list ;; check) cmd_check ;;
    *) die "usage: linear.sh task <ENG-123|url> | branch <ENG-123|url> | list | check" ;;
  esac
}
if [[ "${BASH_SOURCE[0]:-$0}" == "$0" ]]; then main "$@"; fi
