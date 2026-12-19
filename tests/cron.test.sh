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

finish
