#!/usr/bin/env bash
source "$DOTFILES_ROOT/setup/functions.sh"

info 'installing dotfiles'

# Folders that hold runtime state (Colima keeps its VM disks and databases in ~/.colima,
# VS Code its workspace data in its User folder, sweep its settings next to anything it writes later) must be real directories, never links
# into this repo: deleting or moving the repo would take the data with it. For these,
# only the files tracked under dots/<name> are linked (see link_files_in in
# setup/functions.sh), not the folder itself.
#
# Each entry is "<name under dots/>" (linked into ~/<name>), or
# "<name under dots/>|<destination under ~>" when the destination differs.
FILE_LINKED_DIRS=(
	".colima"
	".sweep"
	".vscode|Library/Application Support/Code/User"
)

is_file_linked_dir () {
	local entry
	for entry in "${FILE_LINKED_DIRS[@]}"; do
		[ "${entry%%|*}" = "$1" ] && return 0
	done
	return 1
}

# paths_in DIR [find args...]: fills PATHS with DIR's top-level entries (names with
# spaces are fine). Collected up front because link_file may prompt, and a prompt
# must read the terminal, not the find.
paths_in () {
	local dir=$1 path
	shift
	PATHS=()
	while IFS= read -r -d '' path
	do
		PATHS+=("$path")
	done < <(find -H "$dir" -mindepth 1 -maxdepth 1 ! -name '.DS_Store' "$@" -print0 | sort -z)
}

status=0
overwrite_all=false backup_all=false skip_all=false

# Everything dotted at the top of dots/ is linked into ~, except .config (below) and .git
paths_in "$DOTFILES_ROOT/dots" -name '.*' ! -name '.config' ! -name '.git'
for src in "${PATHS[@]}"
do
	is_file_linked_dir "$(basename "$src")" && continue
	link_file "$src" "$HOME/$(basename "$src")" || status=1
done

for entry in "${FILE_LINKED_DIRS[@]}"; do
	link_files_in "$DOTFILES_ROOT/dots/${entry%%|*}" "$HOME/${entry#*|}" || status=1
done

# .config is treated differently: its entries are linked into ~/.config one by one
[ "${DRY_RUN:-0}" = "1" ] || mkdir -p "$HOME/.config"
paths_in "$DOTFILES_ROOT/dots/.config"
for src in "${PATHS[@]}"
do
	link_file "$src" "$HOME/.config/$(basename "$src")" || status=1
done

# One set of global instructions for AI coding agents, linked to where each tool looks
# for it. Their folders hold runtime state, so only this one file is linked into them.
AGENT_INSTRUCTIONS=(
	".claude/CLAUDE.md"
	".codex/AGENTS.md"
	".gemini/GEMINI.md"
	".config/opencode/AGENTS.md"
)

for dst in "${AGENT_INSTRUCTIONS[@]}"; do
	[ "${DRY_RUN:-0}" = "1" ] || mkdir -p "$(dirname "$HOME/$dst")"
	link_file "$DOTFILES_ROOT/dots/.agents/AGENTS.md" "$HOME/$dst" || status=1
done

# Vim plugins are downloaded state, not config: they live in a real ~/.vim, not in this repo
info 'installing Vim plugins'
if [ "${DRY_RUN:-0}" = "1" ]
then
	info 'would install Vundle and run :PluginInstall'
elif ! command -v vim >/dev/null 2>&1
then
	fail 'vim is not installed, skipping Vim plugins'
else
	if [[ ! -d $HOME/.vim/bundle/Vundle.vim ]]; then
		git clone https://github.com/VundleVim/Vundle.vim.git "$HOME/.vim/bundle/Vundle.vim" || status=1
	fi
	vim +PluginInstall +qall || status=1
fi

exit $status
