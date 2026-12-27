#!/usr/bin/env bash
# setup/launchd/awake-on-power.sh, run with stub pmset and ioreg so no real power settings change

source "$(dirname "$0")/helpers.sh"

export PMSET="$TMP/pmset" IOREG="$TMP/ioreg"

# The stubs read the power source, sleep setting and lid state from files in $TMP
cat > "$PMSET" <<'STUB'
#!/bin/sh
D=$(dirname "$0")
case "$*" in
	"-g batt") echo "Now drawing from '$(cat "$D/source") Power'" ;;
	"-g") echo " SleepDisabled		$(cat "$D/disabled")" ;;
	*) echo "$*" >> "$D/log"; [ "$2" = disablesleep ] && echo "$3" > "$D/disabled" ;;
esac
STUB
printf '#!/bin/sh\necho "\\"AppleClamshellState\\" = $(cat "$(dirname "$0")/lid")"\n' > "$IOREG"
chmod +x "$PMSET" "$IOREG"

# run_case SOURCE DISABLED LID_CLOSED: one check, leaves the pmset changes in $CALLS
run_case () {
	echo "$1" > "$TMP/source"
	echo "$2" > "$TMP/disabled"
	echo "$3" > "$TMP/lid"
	: > "$TMP/log"
	"$REPO_ROOT/setup/launchd/awake-on-power.sh" --once >/dev/null
	CALLS=$(cat "$TMP/log")
}

echo "awake-on-power.sh"

run_case AC 0 No
assert_eq "on power, disables sleep" "-a disablesleep 1" "$CALLS"
run_case AC 1 Yes
assert_eq "on power and already disabled, does nothing" "" "$CALLS"
run_case Battery 1 No
assert_eq "unplugged with the lid open, restores sleep" "-a disablesleep 0" "$CALLS"
run_case Battery 1 Yes
assert_eq "unplugged with the lid closed, also sleeps" "-a disablesleep 0
sleepnow" "$CALLS"
run_case Battery 0 Yes
assert_eq "on battery and not disabled, does nothing" "" "$CALLS"

echo AC > "$TMP/source"
echo 0 > "$TMP/disabled"
INTERVAL=1 "$REPO_ROOT/setup/launchd/awake-on-power.sh" >/dev/null &
PID=$!
for _ in 1 2 3 4 5 6 7 8 9 10
do
	[ "$(cat "$TMP/disabled")" = 1 ] && break
	sleep 0.2
done
kill "$PID"
wait "$PID"
assert_eq "restores sleep when stopped" "0" "$(cat "$TMP/disabled")"

finish
