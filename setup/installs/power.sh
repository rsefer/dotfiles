#!/usr/bin/env bash
#
# Keeps the Mac reachable over the network while it's on power: system sleep off on AC,
# the display may still sleep, wake for network access on, TCP keepalive on. A Mac that is
# asleep can't be reached over Tailscale or SSH, so this is the "always reachable" option.
#
# Only AC (-c) settings change; battery settings are left alone. Lid-closed sleep still
# applies on a laptop unless an external display is connected.

source "$DOTFILES_ROOT/setup/functions.sh"

POWER_AC_SETTINGS=(sleep 0 displaysleep 10 womp 1 tcpkeepalive 1)

if [ "${DRY_RUN:-0}" = "1" ]
then
	info "would run: sudo pmset -c ${POWER_AC_SETTINGS[*]}"
	exit 0
fi

info 'setting AC power: system stays awake, display may sleep'
if sudo pmset -c "${POWER_AC_SETTINGS[@]}"
then
	success 'power settings applied (check with: pmset -g custom)'
else
	fail 'could not apply power settings'
	exit 1
fi
