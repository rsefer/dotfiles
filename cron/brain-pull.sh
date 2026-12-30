#!/bin/bash
# cron: */15 * * * *
#
# Keeps ~/brain (three repos) current with what agents push from other machines. Fast-forward only:
# unpushed commits or a conflicting edit leave that repo as it is, for the next write to sort out.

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
exit "$status"
