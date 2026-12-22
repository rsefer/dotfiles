#!/bin/bash
# cron: 0 9 * * 0
#
# Weekly disk clean-up with sweep (tools/crates/sweep): stale build folders, Xcode DerivedData and finished
# agent worktrees. A worktree goes only when it is idle for 14+ days, `git status` is clean, every commit is
# on a remote, and it holds no local .env/keys/certs that are missing from the main checkout; sweep removes
# it with `git worktree remove`, so the branch stays. Package caches are left alone (the next install would
# download them again) and so are scratch folders. `sweep scan` shows what is left.
#
# launchd starts this with almost no environment: no DOTFILES_ROOT and a PATH of just
# /usr/bin:/bin:/usr/sbin:/sbin, so it works those out itself (see tests/cron.test.sh).

DOTFILES_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
# the built tools and Homebrew go last so a `sweep` earlier on PATH (a test stub, say) still wins
export PATH="$PATH:$DOTFILES_ROOT/tools/target/release:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin"

source "$DOTFILES_ROOT/setup/functions.sh"

# launchd runs this unattended, so a failure would otherwise only reach the log file
notify_failure () {
	command -v osascript >/dev/null 2>&1 || return 0
	osascript -e 'display notification "Disk clean-up failed. See ~/Library/Logs/dotfiles-cron." with title "dotfiles cron"' >/dev/null 2>&1 || true
}

info "Sweep Started: $(date)"

if ! command -v sweep >/dev/null 2>&1; then
	fail "sweep not found (cd tools && cargo build --release -p sweep)"
	notify_failure
	exit 1
fi

if sweep clean --yes --only artifacts --only derived-data --only worktrees 2>&1
then
	success "Sweep Completed: $(date)"
else
	fail "Sweep finished with errors: $(date)"
	notify_failure
	exit 1
fi
