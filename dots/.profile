export DOTFILES_ROOT=$HOME/dotfiles
export EDITOR="code -w"
export NOTES_DIR="$HOME/Library/Mobile\ Documents/com~apple~CloudDocs"
# export OLLAMA_HOST="http://ollama.spaniel-dragon.ts.net:11434/"
export LOCALHOSTSSLDIR=$HOME/.localhost-ssl
export CAROOT="${CAROOT:-$HOME/Library/Application Support/mkcert}"
if [ -f "$CAROOT/rootCA.pem" ]; then
	export NODE_EXTRA_CA_CERTS="$CAROOT/rootCA.pem"
fi
export SSL_KEY_PATH="$LOCALHOSTSSLDIR/key.pem"
export SSL_CRT_PATH="$LOCALHOSTSSLDIR/cert.pem"
export SSL_FTQ_KEY_PATH="$LOCALHOSTSSLDIR/ftq/key.pem"
export SSL_FTQ_CRT_PATH="$LOCALHOSTSSLDIR/ftq/cert.pem"
export HISTCONTROL=ignoredups
if [ -n "${ZSH_VERSION:-}" ]; then
	SHELL_NAME=zsh
elif [ -n "${BASH_VERSION:-}" ]; then
	SHELL_NAME=bash
else
	SHELL_NAME="${SHELL##*/}"
fi
export SHELL_NAME

# Homebrew (Apple Silicon: /opt/homebrew, Intel: /usr/local): sets HOMEBREW_PREFIX, PATH, MANPATH and INFOPATH
for _brew_prefix in /opt/homebrew /usr/local; do
	if [ -x "$_brew_prefix/bin/brew" ]; then
		eval "$("$_brew_prefix/bin/brew" shellenv)"
		break
	fi
done
unset _brew_prefix

# Build against Homebrew's curl when it's installed
if [ -n "${HOMEBREW_PREFIX:-}" ] && [ -d "$HOMEBREW_PREFIX/opt/curl" ]; then
	export LDFLAGS="-L$HOMEBREW_PREFIX/opt/curl/lib"
	export CPPFLAGS="-I$HOMEBREW_PREFIX/opt/curl/include"
	export PKG_CONFIG_PATH="$HOMEBREW_PREFIX/opt/curl/lib/pkgconfig"
fi

export GOPATH="${GOPATH:-$HOME/go}"

export PATH="${PYENV_ROOT:-$HOME/.pyenv}/shims:$HOME/Library/Application Support/Local/bin:${HOMEBREW_PREFIX:+$HOMEBREW_PREFIX/bin:$HOMEBREW_PREFIX/sbin:$HOMEBREW_PREFIX/opt/curl/bin:}$GOPATH/bin:$HOME/.composer/vendor/bin:/usr/local/sbin:/usr/local/bin:$DOTFILES_ROOT/bin:$DOTFILES_ROOT/tools/target/release:$HOME/.cargo/bin:$PATH:$HOME/.openclaw/bin"

source $HOME/.aliases
if [ -f "$HOME/.config/op/plugins.sh" ]; then
	source $HOME/.config/op/plugins.sh
fi

# fnm: manages node versions and automatically switches to the correct version based on .nvmrc or .node-version files
# see https://github.com/Schniz/fnm/blob/master/docs/configuration.md
if command -v fnm 1>/dev/null 2>&1; then
	eval "$(fnm env --use-on-cd --version-file-strategy=recursive --shell "$SHELL_NAME")"
fi

# starship: shell prompt
if command -v starship 1>/dev/null 2>&1; then
	eval "$(starship init "$SHELL_NAME")"
fi

source "$DOTFILES_ROOT/dots/.functions"
