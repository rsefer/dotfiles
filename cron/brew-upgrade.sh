#!/bin/bash
# cron: 0 2 * * *
#
# launchd starts this with almost no environment: no DOTFILES_ROOT and a PATH of just
# /usr/bin:/bin:/usr/sbin:/sbin, so it works those out itself. (tests/cron.test.sh runs
# every cron script in that kind of bare environment.)

DOTFILES_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
# Homebrew goes last so a `brew` earlier on PATH (a test stub, say) still wins
export PATH="$PATH:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin"

source "$DOTFILES_ROOT/setup/functions.sh"

# launchd runs this unattended, so a failure would otherwise only reach the log file
notify_failure () {
	command -v osascript >/dev/null 2>&1 || return 0
	osascript -e 'display notification "Homebrew upgrade failed. See ~/Library/Logs/dotfiles-cron." with title "dotfiles cron"' >/dev/null 2>&1 || true
}

info "Homebrew Upgrade Started: $(date)"

if ! command -v brew >/dev/null 2>&1; then
	fail "brew not found, nothing to upgrade"
	notify_failure
	exit 1
fi

status=0

upgrade () {
	local statuses
	info "brew upgrade $*"
	yes | brew upgrade "$@" 2>&1 | grep -E "(Upgraded|Error|brew:|==)"
	# plain assignment keeps PIPESTATUS from the pipeline above
	statuses=("${PIPESTATUS[@]}")
	if [ "${statuses[1]}" -ne 0 ]; then
		fail "brew upgrade $* failed"
		status=1
	else
		plus "brew upgrade $* completed"
	fi
}

upgrade
upgrade --cask

if [ "$status" -eq 0 ]; then
	success "Upgrade Completed: $(date)"
else
	fail "Upgrade finished with errors: $(date)"
	notify_failure
fi
exit "$status"
