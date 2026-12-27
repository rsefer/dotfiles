#!/bin/sh
# Disable sleep (including lid-close sleep) while on AC power, restore it on battery.
PMSET=${PMSET:-/usr/bin/pmset}
IOREG=${IOREG:-/usr/sbin/ioreg}
INTERVAL=${INTERVAL:-20}

on_ac() { "$PMSET" -g batt | head -n 1 | grep -q "AC Power"; }
disabled() { "$PMSET" -g | grep -Eq "SleepDisabled[[:space:]]+1"; }
lid_closed() { "$IOREG" -r -k AppleClamshellState -d 4 | grep -q '"AppleClamshellState" = Yes'; }

check() {
	if on_ac; then
		disabled || { "$PMSET" -a disablesleep 1 && echo "$(date) on power: sleep disabled"; }
	elif disabled; then
		"$PMSET" -a disablesleep 0 && echo "$(date) on battery: sleep restored"
		# The lid-close event has already passed, so sleep now rather than stay awake in a bag.
		if lid_closed; then "$PMSET" sleepnow; fi
	fi
}

[ "$1" = "--once" ] && { check; exit; }

trap '"$PMSET" -a disablesleep 0; exit 0' TERM INT
while :; do
	check
	sleep "$INTERVAL" &
	wait $!
done
