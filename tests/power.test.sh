#!/usr/bin/env bash
# setup/installs/power.sh, run with stub pmset and sudo so no real power settings change

source "$(dirname "$0")/helpers.sh"

STUBS="$TMP/stubs"
FAIL_STUBS="$TMP/fail-stubs"
LOG="$TMP/pmset.log"
mkdir -p "$STUBS" "$FAIL_STUBS"

SUDO_LOG="$TMP/sudo.log"

# The stub pmset records changes and reports a battery if $TMP/laptop exists. The stub sudo
# only runs pmset; everything else is recorded, never run.
printf '#!/bin/sh\nif [ "$1" = -g ]; then [ -e "%s" ] && echo InternalBattery; exit 0; fi\necho "$@" >> "%s"\n' "$TMP/laptop" "$LOG" > "$STUBS/pmset"
printf '#!/bin/sh\nif [ "$1" = pmset ]; then exec "$@"; fi\necho "$@" >> "%s"\n' "$SUDO_LOG" > "$STUBS/sudo"
printf '#!/bin/sh\nexit 1\n' > "$FAIL_STUBS/pmset"
cp "$STUBS/sudo" "$FAIL_STUBS/sudo"
chmod +x "$STUBS/pmset" "$STUBS/sudo" "$FAIL_STUBS/pmset" "$FAIL_STUBS/sudo"

echo "power.sh"

RAW=$(PATH="$STUBS:$PATH" "$REPO_ROOT/setup/installs/power.sh" 2>&1)
STATUS=$?
OUT=$(printf '%s\n' "$RAW" | strip)
assert_eq "exits 0" "0" "$STATUS"
assert_eq "sets only AC settings, keeps the system awake" "-c sleep 0 displaysleep 10 womp 1 tcpkeepalive 1" "$(cat "$LOG")"
assert_contains "reports success" "$OUT" "power settings applied"

rm -f "$LOG"
OUT=$(DRY_RUN=1 PATH="$STUBS:$PATH" "$REPO_ROOT/setup/installs/power.sh" 2>&1 | strip)
assert_false "dry run does not call pmset" test -e "$LOG"
assert_contains "dry run says what it would run" "$OUT" "would run: sudo pmset -c sleep 0 displaysleep 10 womp 1 tcpkeepalive 1"

RAW=$(PATH="$FAIL_STUBS:$PATH" "$REPO_ROOT/setup/installs/power.sh" 2>&1)
STATUS=$?
OUT=$(printf '%s\n' "$RAW" | strip)
assert_eq "a failing pmset makes the script exit 1" "1" "$STATUS"
assert_contains "reports the failure" "$OUT" "could not apply power settings"

assert_false "a desktop installs no lid-closed job" test -e "$SUDO_LOG"

touch "$TMP/laptop"
echo n | PATH="$STUBS:$PATH" "$REPO_ROOT/setup/installs/power.sh" >/dev/null 2>&1
assert_false "answering no installs nothing" test -e "$SUDO_LOG"

ASSUME_YES=1 PATH="$STUBS:$PATH" "$REPO_ROOT/setup/installs/power.sh" >/dev/null 2>&1
STATUS=$?
assert_eq "installing on a laptop exits 0" "0" "$STATUS"
assert_contains "installs the script as root" "$(cat "$SUDO_LOG")" "install -o root -g wheel -m 755 $REPO_ROOT/setup/launchd/awake-on-power.sh /usr/local/libexec/"
assert_contains "loads the job" "$(cat "$SUDO_LOG")" "launchctl bootstrap system /Library/LaunchDaemons/com.local.awake-on-power.plist"

finish
