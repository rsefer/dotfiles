#!/usr/bin/env bash
source "$DOTFILES_ROOT/setup/functions.sh"

# Settings, keybindings and snippets are linked into VS Code's User folder by
# setup/installs/dotfiles.sh (see FILE_LINKED_DIRS); only extensions are handled here.

# list current extensions: code --list-extensions > extensions.txt

SCRIPTPATH="$( cd "$(dirname "$0")" && pwd -P )"
info 'installing VS Code extensions'
LIST=""
while read EXTENSION
do
	LIST+="--install-extension $EXTENSION "
done < $SCRIPTPATH/extensions.txt
code $LIST
