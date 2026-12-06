#!/usr/bin/env bash
#
# Per-clone git settings for this repo (they live in .git/config, so every new clone
# needs this once; setup/initial runs it, or run `make hooks`):
#
#   - core.hooksPath: use the tracked hooks in .githooks (pre-commit runs the checks that apply to the staged files)
#   - filter.obsidian-appearance: keep Obsidian's light/dark "theme" flips out of git

source "$DOTFILES_ROOT/setup/functions.sh"

git -C "$DOTFILES_ROOT" config core.hooksPath .githooks || exit 1
git -C "$DOTFILES_ROOT" config filter.obsidian-appearance.clean setup/git-filters/obsidian-appearance || exit 1

success 'git hooks and filters enabled'
