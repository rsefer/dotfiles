source $HOME/.profile
source $DOTFILES_ROOT/zsh/keybindings.sh

typeset -gU path fpath

# History: a big file shared between sessions, without duplicates or noise
HISTFILE="${ZDOTDIR:-$HOME}/.zsh_history"
HISTSIZE=50000
SAVEHIST=50000
setopt EXTENDED_HISTORY       # record when each command ran and how long it took
setopt SHARE_HISTORY          # share history between open terminals (implies INC_APPEND_HISTORY)
setopt HIST_IGNORE_DUPS       # skip a command identical to the previous one
setopt HIST_IGNORE_ALL_DUPS   # drop older copies of a command that was run again
setopt HIST_IGNORE_SPACE      # leave out commands that start with a space
setopt HIST_REDUCE_BLANKS     # trim extra whitespace
setopt AUTO_CD                # type a directory's name to cd into it

if [[ -z "$HOMEBREW_PREFIX" ]]; then
	if [[ -d /opt/homebrew ]]; then
		export HOMEBREW_PREFIX=/opt/homebrew
	elif [[ -d /usr/local/opt ]]; then
		export HOMEBREW_PREFIX=/usr/local
	fi
fi

if [[ -n "$HOMEBREW_PREFIX" ]]; then
	ZSH_CACHE_DIR=${XDG_CACHE_HOME:-$HOME/.cache}/zsh
	HOMEBREW_GNUBIN_CACHE=$ZSH_CACHE_DIR/homebrew-gnubin-paths.zsh
	ZCOMPDUMP_PATH=${ZDOTDIR:-$HOME}/.zcompdump

	if [[ ! -d "$ZSH_CACHE_DIR" ]]; then
		command mkdir -p "$ZSH_CACHE_DIR"
	fi

	if [[ ! -f "$HOMEBREW_GNUBIN_CACHE" || -n ${HOMEBREW_GNUBIN_CACHE}(#qN.mh+24) ]]; then
		{
			print -r -- 'typeset -gaU path'
			for d in ${HOMEBREW_PREFIX}/opt/*/libexec/gnubin(N-/); do
				print -r -- "path=($d \$path)"
			done
		} >| "$HOMEBREW_GNUBIN_CACHE"
	fi

	source "$HOMEBREW_GNUBIN_CACHE"

	export ZSH_HIGHLIGHT_HIGHLIGHTERS_DIR=${HOMEBREW_PREFIX}/share/zsh-syntax-highlighting/highlighters

	fpath=(${HOMEBREW_PREFIX}/share/zsh-completions $fpath)
	source ${HOMEBREW_PREFIX}/share/zsh-autosuggestions/zsh-autosuggestions.zsh

	autoload -Uz compinit
	if [[ ! -f "$ZCOMPDUMP_PATH" || -n ${ZCOMPDUMP_PATH}(#qN.mh+24) ]]; then
		compinit -d "$ZCOMPDUMP_PATH"
	else
		compinit -C -d "$ZCOMPDUMP_PATH"
	fi

fi

# case insensitive path-completion
zstyle ':completion:*' matcher-list 'm:{[:lower:][:upper:]}={[:upper:][:lower:]}' 'm:{[:lower:][:upper:]}={[:upper:][:lower:]} l:|=* r:|=*' 'm:{[:lower:][:upper:]}={[:upper:][:lower:]} l:|=* r:|=*' 'm:{[:lower:][:upper:]}={[:upper:][:lower:]} l:|=* r:|=*'

zstyle ':completion:*:default' list-colors ${(s.:.)LS_COLORS}
zstyle ':completion:*:messages' format ' %F{purple} -- %d --%f'
zstyle ':completion:*:warnings' format ' %F{red}-- no matches found --%f'

if [[ -n "$HOMEBREW_PREFIX" ]]; then
	source "${HOMEBREW_PREFIX}/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh"
fi


# Machine-specific settings (not tracked): PATH additions, tool installers' injected lines, etc.
[[ -f "$HOME/.zshrc.local" ]] && source "$HOME/.zshrc.local"


# Herd injected PHP 8.5 configuration.
export HERD_PHP_85_INI_SCAN_DIR="/Users/rsefer/Library/Application Support/Herd/config/php/85"


# Herd injected PHP 8.3 configuration.
export HERD_PHP_83_INI_SCAN_DIR="/Users/rsefer/Library/Application Support/Herd/config/php/83"
