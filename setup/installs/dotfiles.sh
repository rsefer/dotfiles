#!/usr/bin/env bash
source $DOTFILES_ROOT/setup/functions.sh

info 'installing dotfiles'

# Folders that hold runtime state (Colima keeps its VM disks and databases in ~/.colima,
# VS Code its workspace data in its User folder) must be real directories, never links
# into this repo: deleting or moving the repo would take the data with it. For these,
# only the files tracked under dots/<name> are linked (see link_files_in in
# setup/functions.sh), not the folder itself.
#
# Each entry is "<name under dots/>" (linked into ~/<name>), or
# "<name under dots/>|<destination under ~>" when the destination differs.
FILE_LINKED_DIRS=(
	".colima"
	".vscode|Library/Application Support/Code/User"
)

is_file_linked_dir () {
	local entry
	for entry in "${FILE_LINKED_DIRS[@]}"; do
		[ "${entry%%|*}" = "$1" ] && return 0
	done
	return 1
}

overwrite_all=false backup_all=false skip_all=false
for src in $(find -H "$DOTFILES_ROOT/dots" -maxdepth 1 -name '.*' ! -name '.DS_Store' ! -name '.config' -not -path '..' -not -path '.' -not -path '*.git*')
do
	is_file_linked_dir "$(basename "${src}")" && continue
	dst="$HOME/$(basename "${src}")"
	link_file "$src" "$dst"
done

for entry in "${FILE_LINKED_DIRS[@]}"; do
	link_files_in "$DOTFILES_ROOT/dots/${entry%%|*}" "$HOME/${entry#*|}"
done

# .config is treated differently
for src in $(find -H "$DOTFILES_ROOT/dots/.config" -maxdepth 1 ! -name '.DS_Store' ! -name '.config' -not -path '..' -not -path '.' -not -path '*.git*')
do
	dst="$HOME/.config/$(basename "${src}")"
	link_file "$src" "$dst"
done

info 'installing Vim plugins'
if [[ ! -d $DOTFILES_ROOT/dots/.vim/bundle/Vundle.vim ]]; then
	git clone https://github.com/VundleVim/Vundle.vim.git $DOTFILES_ROOT/dots/.vim/bundle/Vundle.vim
fi

vim +PluginInstall +qall
