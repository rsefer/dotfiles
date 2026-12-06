#!/usr/bin/env bash
source "$DOTFILES_ROOT/setup/functions.sh"

install_homebrew () {
  if ! command -v brew >/dev/null 2>&1
  then
    info 'installing Homebrew'
		if test "$(uname)" = "Darwin"
		then
			/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
		elif test "$(uname -s)" = "Linux"
		then
			sh -c "$(curl -fsSL https://raw.githubusercontent.com/Linuxbrew/install/master/install.sh)"
		fi
  fi
}

install_brews () {
  if command -v brew >/dev/null 2>&1
  then
    info 'installing Homebrew brews Brewfile'
  	cd "$DOTFILES_ROOT/setup/installs/homebrew" || return 1
  	brew bundle --file='Brewfile'
  fi
}

install_casks () {
  if command -v brew >/dev/null 2>&1
  then
    info 'installing Homebrew casks from Caskfile'
  	cd "$DOTFILES_ROOT/setup/installs/homebrew" || return 1
  	brew bundle --file='Caskfile'
  fi
}

readyn "install Homebrew (y/n)? "
if [[ $REPLY =~ ^[Yy]$ ]]
then
  install_homebrew
else
  success 'skipped Homebrew install'
fi

status=0

if command -v brew >/dev/null 2>&1
then

	readyn "install Homebrew brews (y/n)? "
	if [[ $REPLY =~ ^[Yy]$ ]]
	then
		if install_brews
		then
			success 'succesfully installed brews'
		else
			fail 'brew installation had errors'
			status=1
		fi
	else
		success 'skipped Homebrew brews install'
	fi

	if test "$(uname)" = "Darwin"
	then
		readyn "install Homebrew casks and apps from the Appstore (y/n)? "
		if [[ $REPLY =~ ^[Yy]$ ]]
		then
			if install_casks
			then
				success 'succesfully installed casks and apps'
			else
				fail 'cask installation had errors'
				status=1
			fi
			info 'launching 1Password'
			open -a "1Password"
		else
			success 'skipped Homebrew casks and apps install'
		fi
	else
		success 'skipped Homebrew casks and apps install because this is not macOS'
	fi

fi

exit $status
