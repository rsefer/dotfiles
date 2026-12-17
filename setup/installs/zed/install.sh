#!/usr/bin/env bash
source "$DOTFILES_ROOT/setup/functions.sh"

# Zed has no way to read VS Code's snippet files, so they are converted: the VS Code snippets
# (dots/.vscode/snippets) stay the one place to edit, and this writes Zed's per-language files
# into ~/.config/zed/snippets. Run it again (or `make snippets`) after editing them.
# Settings and keymap are linked into ~/.config/zed by setup/installs/dotfiles.sh.

info 'converting VS Code snippets for Zed'
if [ "${DRY_RUN:-0}" = "1" ]
then
	python3 -I "$DOTFILES_ROOT/setup/installs/zed/snippets.py" --dry-run
else
	python3 -I "$DOTFILES_ROOT/setup/installs/zed/snippets.py"
fi
