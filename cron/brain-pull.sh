#!/bin/bash
# cron: */15 * * * *
#
# Keeps ~/brain (three repos) current with what agents push from other machines. Fast-forward only:
# unpushed commits or a conflicting edit leave that repo as it is, for the next write to sort out.
# Notifies once if pulls are still failing after about two hours.

DOTFILES_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
source "$DOTFILES_ROOT/setup/functions.sh"

# Sign in through gh only: under launchd, git's keychain helper raises a permission dialog and waits.
# gh goes last on PATH so a stub or an earlier one still wins.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
auth=(-c credential.helper= -c 'credential.helper=!gh auth git-credential')

# fail rather than wait for a password nobody will type
export GIT_TERMINAL_PROMPT=0

status=0
for repo in "$HOME/brain" "$HOME/brain/brain-sefer-design" "$HOME/brain/brain-personal"; do
	[[ -d "$repo/.git" ]] || continue
	if ! git "${auth[@]}" -C "$repo" pull --ff-only --quiet; then
		fail "$(date): could not pull $repo"
		status=1
	fi
done
# Count runs in a row that failed, so a moment offline stays quiet and a stuck repo is mentioned once
failures="$HOME/Library/Logs/dotfiles-cron/brain-pull.failures"
if (( status == 0 )); then
	rm -f "$failures"
else
	mkdir -p "${failures%/*}"
	count=$(( $(cat "$failures" 2>/dev/null || echo 0) + 1 ))
	echo "$count" > "$failures"
	if (( count == 8 )); then
		osascript -e 'display notification "Pulls keep failing. See ~/Library/Logs/dotfiles-cron." with title "Brain"' >/dev/null 2>&1 || true
	fi
fi
exit "$status"
