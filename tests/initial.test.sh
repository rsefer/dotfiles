#!/usr/bin/env bash
# setup/initial and setup/installs/dotfiles.sh, run against an empty fake home

source "$(dirname "$0")/helpers.sh"

FAKE_HOME="$TMP/home"
mkdir -p "$FAKE_HOME"

echo "setup/initial options"

OUT=$(HOME="$FAKE_HOME" "$REPO_ROOT/setup/initial" --bogus 2>&1)
STATUS=$?
assert_eq "rejects an unknown option with status 2" "2" "$STATUS"
assert_contains "points to --help" "$OUT" "--help"

OUT=$("$REPO_ROOT/setup/initial" --help 2>&1)
assert_contains "--help describes --dry-run" "$OUT" "--dry-run"

echo
echo "setup/initial --dry-run"

OUT=$(HOME="$FAKE_HOME" "$REPO_ROOT/setup/initial" --dry-run 2>&1 </dev/null | strip)
STATUS=${PIPESTATUS[0]}
assert_eq "exits 0" "0" "$STATUS"
assert_eq "changes nothing in the home folder" "" "$(ls -A "$FAKE_HOME")"
assert_contains "links .zshrc" "$OUT" "dots/.zshrc to $FAKE_HOME/.zshrc"
# Regression: an old find filter (-not -path '*.git*') silently skipped these two
assert_contains "links .gitconfig" "$OUT" "dots/.gitconfig to $FAKE_HOME/.gitconfig"
assert_contains "links .gitignore_global" "$OUT" "dots/.gitignore_global to $FAKE_HOME/.gitignore_global"
assert_contains "links sweep's config into a real ~/.sweep" "$OUT" "dots/.sweep/config to $FAKE_HOME/.sweep/config"
assert_contains "links config folders" "$OUT" "$FAKE_HOME/.config/"
assert_not_contains "never links .DS_Store" "$OUT" ".DS_Store"
assert_not_contains "never links .git" "$OUT" "dots/.git to"
assert_not_contains "does not link .config itself into ~" "$OUT" "to $FAKE_HOME/.config$"
assert_contains "ends by saying nothing changed" "$OUT" "nothing was changed"

echo
echo "dotfiles.sh with a file in the way"

echo "my own" > "$FAKE_HOME/.hushlogin"
OUT=$(HOME="$FAKE_HOME" ASSUME_YES=1 DRY_RUN=1 "$REPO_ROOT/setup/installs/dotfiles.sh" 2>&1 </dev/null | strip)
assert_contains "dry run says it would back the file up" "$OUT" "would back up existing $FAKE_HOME/.hushlogin"
assert_eq "dry run leaves the file as it was" "my own" "$(cat "$FAKE_HOME/.hushlogin")"

echo
echo "dotfiles.sh agent instructions"

# A real run into its own fake home. vim is stubbed and Vundle pre-made, so nothing is downloaded.
AGENT_HOME="$TMP/agent-home"
mkdir -p "$AGENT_HOME/.vim/bundle/Vundle.vim" "$AGENT_HOME/.claude" "$TMP/stubs"
printf '#!/bin/sh\nexit 0\n' > "$TMP/stubs/vim"
chmod +x "$TMP/stubs/vim"
echo "my own" > "$AGENT_HOME/.claude/CLAUDE.md"

link_agents () {
	HOME="$AGENT_HOME" PATH="$TMP/stubs:$PATH" ASSUME_YES=1 "$REPO_ROOT/setup/installs/dotfiles.sh" </dev/null >/dev/null 2>&1
}

assert_true "dotfiles.sh succeeds" link_agents
for dst in .claude/CLAUDE.md .codex/AGENTS.md .gemini/GEMINI.md .config/opencode/AGENTS.md
do
	assert_link "links $dst" "$AGENT_HOME/$dst" "$REPO_ROOT/dots/.agents/AGENTS.md"
done
assert_eq "backs up an existing CLAUDE.md" "my own" "$(cat "$AGENT_HOME/.claude/CLAUDE.md.backup")"
assert_true "is safe to run twice" link_agents
assert_false "a second run backs up nothing more" test -e "$AGENT_HOME/.codex/AGENTS.md.backup"

finish
