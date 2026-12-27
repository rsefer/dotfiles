#!/usr/bin/env bash
#
# Keeps the Mac reachable over the network while it's on power: system sleep off on AC,
# the display may still sleep, wake for network access on, TCP keepalive on. A Mac that is
# asleep can't be reached over Tailscale or SSH, so this is the "always reachable" option.
#
# Only AC (-c) settings change; battery settings are left alone.
#
# Those settings don't cover a laptop's closed lid, so on a laptop it also offers to install
# setup/launchd/awake-on-power.sh, which disables sleep while on power.

source "$DOTFILES_ROOT/setup/functions.sh"

POWER_AC_SETTINGS=(sleep 0 displaysleep 10 womp 1 tcpkeepalive 1)

if [ "${DRY_RUN:-0}" = "1" ]
then
	info "would run: sudo pmset -c ${POWER_AC_SETTINGS[*]}"
	info 'on a laptop, would ask to stay awake with the lid closed while on power'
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

# Only a laptop has a lid
pmset -g batt | grep -q InternalBattery || exit 0

readyn 'stay awake with the lid closed while on power (y/n)? '
[[ $REPLY =~ ^[Yy]$ ]] || exit 0

DAEMON_SRC="$DOTFILES_ROOT/setup/launchd"
DAEMON_PLIST=/Library/LaunchDaemons/com.local.awake-on-power.plist

# Copied, not linked: it runs as root, so it must not be a file you can edit without sudo
install_daemon () {
	sudo mkdir -p /usr/local/libexec &&
	sudo install -o root -g wheel -m 755 "$DAEMON_SRC/awake-on-power.sh" /usr/local/libexec/ &&
	sudo install -o root -g wheel -m 644 "$DAEMON_SRC/com.local.awake-on-power.plist" "$DAEMON_PLIST" || return 1
	sudo launchctl bootout system "$DAEMON_PLIST" 2>/dev/null
	# bootstrap can fail while the old job is still shutting down
	sudo launchctl bootstrap system "$DAEMON_PLIST" || { sleep 2; sudo launchctl bootstrap system "$DAEMON_PLIST"; }
}

if install_daemon
then
	success 'awake-on-power installed'
else
	fail 'could not install awake-on-power'
	exit 1
fi
