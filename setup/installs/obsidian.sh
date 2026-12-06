#!/usr/bin/env bash
source "$DOTFILES_ROOT/setup/functions.sh"

# The vault's settings folder lives in iCloud; link it to the tracked copy.
# link_file prompts before replacing anything that is already there.
OBSIDIAN_VAULT="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Notes"

if [ ! -d "$OBSIDIAN_VAULT" ]; then
	fail "Obsidian vault not found at $OBSIDIAN_VAULT, skipping"
	exit 0
fi

overwrite_all=false backup_all=false skip_all=false
link_file "$DOTFILES_ROOT/dots/.obsidian" "$OBSIDIAN_VAULT/.obsidian"
