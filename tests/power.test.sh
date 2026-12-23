#!/usr/bin/env bash
# setup/installs/power.sh, run with stub pmset and sudo so no real power settings change

source "$(dirname "$0")/helpers.sh"

STUBS="$TMP/stubs"
FAIL_STUBS="$TMP/fail-stubs"
LOG="$TMP/pmset.log"
mkdir -p "$STUBS" "$FAIL_STUBS"

# The stub pmset records its arguments; sudo just runs the command it is given
printf '#!/bin/sh\necho "$@" >> "%s"\n' "$LOG" > "$STUBS/pmset"
printf '#!/bin/sh\n"$@"\n' > "$STUBS/sudo"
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

finish
