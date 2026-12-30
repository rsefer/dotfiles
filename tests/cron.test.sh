#!/usr/bin/env bash
# Every cron/*.sh script, run the way launchd runs it: an empty environment with only a
# bare system PATH (no DOTFILES_ROOT, no Homebrew). brew is a stub, so nothing is upgraded.

source "$(dirname "$0")/helpers.sh"

STUBS="$TMP/stubs"
mkdir -p "$STUBS"
cat > "$STUBS/brew" <<STUB
#!/bin/sh
echo "\$*" >> "$TMP/brew-calls"
echo "==> stub brew \$*"
[ "\${STUB_BREW_FAIL:-}" = "1" ] && exit 1
exit 0
STUB
chmod +x "$STUBS/brew"
cat > "$STUBS/sweep" <<STUB
#!/bin/sh
echo "\$*" >> "$TMP/sweep-calls"
echo "stub sweep \$*"
[ "\${STUB_SWEEP_FAIL:-}" = "1" ] && exit 1
exit 0
STUB
chmod +x "$STUBS/sweep"
# osascript would post a real notification, so record the call instead
cat > "$STUBS/osascript" <<STUB
#!/bin/sh
echo "\$*" >> "$TMP/notify-calls"
STUB
chmod +x "$STUBS/osascript"

# run_cron SCRIPT [VAR=value ...]: prints the script's output and returns its exit status
run_cron () {
	local script=$1
	shift
	env -i HOME="$TMP/home" PATH="$STUBS:/usr/bin:/bin:/usr/sbin:/sbin" "$@" /bin/bash "$script" 2>&1 | strip
	return "${PIPESTATUS[0]}"
}

echo "cron/brew-upgrade.sh"

OUT=$(run_cron "$REPO_ROOT/cron/brew-upgrade.sh")
STATUS=$?
assert_eq "succeeds in a bare environment" "0" "$STATUS"
assert_not_contains "has no 'command not found' errors" "$OUT" "command not found"
assert_contains "reports the upgrade completed" "$OUT" "Upgrade Completed"
assert_eq "upgrades formulae, then casks" "upgrade
upgrade --cask" "$(cat "$TMP/brew-calls")"
assert_true "does not notify when the upgrade succeeds" test ! -e "$TMP/notify-calls"

OUT=$(run_cron "$REPO_ROOT/cron/brew-upgrade.sh" STUB_BREW_FAIL=1)
STATUS=$?
assert_eq "exits non-zero when brew fails" "1" "$STATUS"
assert_contains "says so" "$OUT" "failed"
assert_contains "notifies when the upgrade fails" "$(cat "$TMP/notify-calls")" "display notification"

echo
echo "cron/sweep.sh"

rm -f "$TMP/notify-calls"
OUT=$(run_cron "$REPO_ROOT/cron/sweep.sh")
STATUS=$?
assert_eq "succeeds in a bare environment" "0" "$STATUS"
assert_not_contains "has no 'command not found' errors" "$OUT" "command not found"
assert_contains "reports it completed" "$OUT" "Sweep Completed"
assert_eq "cleans build folders, DerivedData and finished worktrees, without asking" "clean --yes --only artifacts --only derived-data --only worktrees" "$(cat "$TMP/sweep-calls")"
assert_true "does not notify when it succeeds" test ! -e "$TMP/notify-calls"

OUT=$(run_cron "$REPO_ROOT/cron/sweep.sh" STUB_SWEEP_FAIL=1)
STATUS=$?
assert_eq "exits non-zero when sweep fails" "1" "$STATUS"
assert_contains "says so" "$OUT" "finished with errors"
assert_contains "notifies when it fails" "$(cat "$TMP/notify-calls")" "display notification"

# a copy of the repo layout with no tools/target/release, so there is no sweep to find
rm -f "$TMP/notify-calls"
mkdir -p "$TMP/fake/cron" "$TMP/fake/setup"
cp "$REPO_ROOT/cron/sweep.sh" "$TMP/fake/cron/"
cp "$REPO_ROOT/setup/functions.sh" "$TMP/fake/setup/"
# only osascript is stubbed here (so nothing is notified for real), and there is no sweep stub
mkdir -p "$TMP/notify-only"
cp "$STUBS/osascript" "$TMP/notify-only/"
OUT=$(env -i HOME="$TMP/home" PATH="$TMP/notify-only:/usr/bin:/bin:/usr/sbin:/sbin" /bin/bash "$TMP/fake/cron/sweep.sh" 2>&1 | strip; exit "${PIPESTATUS[0]}")
STATUS=$?
assert_eq "exits non-zero when sweep is not built" "1" "$STATUS"
assert_contains "says how to build it" "$OUT" "cargo build --release -p sweep"
assert_contains "notifies that it could not run" "$(cat "$TMP/notify-calls")" "display notification"

echo
echo "every cron script"

# launchd gives scripts no DOTFILES_ROOT, so each must work it out before using it. Only
# brew-upgrade.sh is run above; this guards scripts added later, which can't be run safely here.
for script in "$REPO_ROOT"/cron/*.sh
do
	name=$(basename "$script")
	[ "$name" = "manage.sh" ] && continue
	grep -q '^#[[:space:]]*cron:' "$script" || continue
	assert_true "$name sets DOTFILES_ROOT itself" grep -q '^DOTFILES_ROOT=' "$script"
done


echo
echo "cron/brain-pull.sh"

git init -q --bare -b main "$TMP/origin.git"
git clone -q "$TMP/origin.git" "$TMP/writer" 2>/dev/null
commit () { git -C "$1" -c user.name=t -c user.email=t@t commit -q --allow-empty -m "$2"; }
commit "$TMP/writer" one
git -C "$TMP/writer" push -q origin HEAD:main
mkdir -p "$TMP/home"
git clone -q "$TMP/origin.git" "$TMP/home/brain"
commit "$TMP/writer" two
git -C "$TMP/writer" push -q origin HEAD:main

OUT=$(run_cron "$REPO_ROOT/cron/brain-pull.sh")
STATUS=$?
assert_eq "succeeds, skipping folders that are not cloned" "0" "$STATUS"
assert_eq "fast-forwards" "two" "$(git -C "$TMP/home/brain" log -1 --format=%s)"

commit "$TMP/home/brain" local
commit "$TMP/writer" three
git -C "$TMP/writer" push -q origin HEAD:main

OUT=$(run_cron "$REPO_ROOT/cron/brain-pull.sh")
STATUS=$?
assert_eq "exits non-zero when histories differ" "1" "$STATUS"
assert_contains "names the repo" "$OUT" "could not pull $TMP/home/brain"
assert_eq "leaves the local commit" "local" "$(git -C "$TMP/home/brain" log -1 --format=%s)"

echo
echo "cron/brain-reminders.sh"

# a brain of three repos, each with its own origin
RHOME="$TMP/reminders-home"
for dir in brain brain/brain-sefer-design brain/brain-personal
do
	origin="$TMP/reminders-origin/$dir.git"
	git init -q --bare -b main "$origin"
	git clone -q "$origin" "$RHOME/$dir" 2>/dev/null
	git -C "$RHOME/$dir" config user.name t
	git -C "$RHOME/$dir" config user.email t@t
	[ "$dir" = brain ] && printf '/brain-sefer-design/\n/brain-personal/\n' > "$RHOME/brain/.gitignore"
	[ "$dir" = brain ] && echo "reminders: 2000-01-01" > "$RHOME/brain/last-run.md"
	git -C "$RHOME/$dir" add -A
	git -C "$RHOME/$dir" commit -q --allow-empty -m one
	git -C "$RHOME/$dir" push -q origin HEAD:main
	git -C "$RHOME/$dir" branch -q --set-upstream-to=origin/main
done

mkdir -p "$TMP/reminder-stubs"
cat > "$TMP/reminder-stubs/osascript" <<STUB
#!/bin/sh
[ "\$1" = "-l" ] || { echo "\$*" >> "$TMP/notify-calls"; exit 0; }
cat >/dev/null
echo "- [To-Do] Call the roofer"
STUB
cat > "$TMP/reminder-stubs/claude" <<STUB
#!/bin/sh
echo "\$*" > "$TMP/claude-args"
cat > "$TMP/claude-input"
[ "\${STUB_CLAUDE_FAIL:-}" = "1" ] && exit 1
echo "- roof" >> brain-personal/life.md
echo "\${STUB_REPLY:-Nothing needed.}"
STUB
chmod +x "$TMP/reminder-stubs/"*

run_reminders () {
	env -i HOME="$RHOME" PATH="$TMP/reminder-stubs:/usr/bin:/bin:/usr/sbin:/sbin" "$@" /bin/bash "$REPO_ROOT/cron/brain-reminders.sh" 2>&1 | strip
	return "${PIPESTATUS[0]}"
}

rm -f "$TMP/notify-calls"
OUT=$(run_reminders)
STATUS=$?
assert_eq "succeeds" "0" "$STATUS"
assert_contains "gives Claude the reminders" "$(cat "$TMP/claude-input")" "Call the roofer"
assert_contains "runs Claude without a shell or connectors" "$(cat "$TMP/claude-args")" "--restricted --strict-mcp-config"
assert_eq "pushes the edit" "Update: reminders" "$(git -C "$TMP/reminders-origin/brain/brain-personal.git" log -1 --format=%s)"
assert_contains "sets the reminders date" "$(git -C "$TMP/reminders-origin/brain.git" show HEAD:last-run.md)" "reminders: $(TZ=America/Chicago date +%F)"
assert_true "does not notify when nothing is needed" test ! -e "$TMP/notify-calls"

OUT=$(run_reminders STUB_REPLY="Which roof?")
assert_contains "notifies when Claude says more" "$(cat "$TMP/notify-calls")" "something for you"

rm -f "$TMP/notify-calls"
OUT=$(run_reminders STUB_CLAUDE_FAIL=1)
STATUS=$?
assert_eq "exits non-zero when Claude fails" "1" "$STATUS"
assert_contains "notifies the failure" "$(cat "$TMP/notify-calls")" "failed"

echo draft > "$RHOME/brain/draft.md"
rm -f "$TMP/claude-input"
OUT=$(run_reminders)
STATUS=$?
assert_eq "stops on unfinished edits" "1" "$STATUS"
assert_true "and does not start Claude" test ! -e "$TMP/claude-input"

finish

echo
echo "cron/manage.sh schedules"

# The schedule functions only, run in a folder full of files: a bare * must stay a wildcard, not become file names
mkdir -p "$TMP/glob"
touch "$TMP/glob/AGENTS.md" "$TMP/glob/tools" "$TMP/glob/zsh"
OUT=$(cd "$TMP/glob" && eval "$(sed -n '/^expand_field()/,/^# plist_body/p' "$REPO_ROOT/cron/manage.sh")" && schedule_xml "0 9 * * 0")
assert_eq "weekly: one schedule entry" "1" "$(grep -c '<dict>' <<< "$OUT")"
assert_contains "weekly: Sunday at 9:00" "$OUT" "<key>Weekday</key><integer>0</integer>"
assert_not_contains "weekly: no file names in the schedule" "$OUT" "AGENTS.md"
assert_not_contains "weekly: no Day or Month set" "$OUT" "<key>Day</key>"
OUT=$(cd "$TMP/glob" && eval "$(sed -n '/^expand_field()/,/^# plist_body/p' "$REPO_ROOT/cron/manage.sh")" && schedule_xml "0 2 * * *")
assert_eq "daily: one schedule entry" "1" "$(grep -c '<dict>' <<< "$OUT")"
assert_not_contains "daily: no file names in the schedule" "$OUT" "zsh"
