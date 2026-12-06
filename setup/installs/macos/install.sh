#!/usr/bin/env bash
#
# see more here: https://macos-defaults.com

source "$DOTFILES_ROOT/setup/functions.sh"

if test "$(uname)" = "Darwin"
then

info 'setting macOS defaults'

osascript -e 'tell application "System Preferences" to quit'

# Ask for the password once (setup/initial already did, and keeps it fresh; this covers
# running the script on its own). Stops renewing when the script exits.
if [ -z "${SUDO_KEEPALIVE_PID:-}" ]
then
	start_sudo_keepalive
	trap stop_sudo_keepalive EXIT
fi

# Dock
defaults write com.apple.dock tilesize -int 25 # icon size
defaults write com.apple.dock orientation -string right # position
defaults write com.apple.dock autohide-time-modifier -float 0 # no hide/show delay
defaults write com.apple.dock autohide-delay -float 0 # no hide delay
defaults write com.apple.dock show-process-indicators -bool true # show indicators for open applications
defaults write com.apple.dock show-recents -bool false # don't show recently used applications

APPS=(
	"System Settings"
	"1Password"
	"Fantastical"
	"Mimestream"
	"Messages"
	"Home"
	"SDC RSS"
	"Spotify"
	"Photos"
	"Vivaldi"
	"Safari"
	"Slack"
	"Doop"
	"Figma"
	"T3 Code"
	"Visual Studio Code"
	"GitHub Desktop"
	"Local"
	"Rex"
	"Raycast"
	"Obsidian"
)
DIRECTORIES=(
	"$HOME/Downloads"
)
for APP in "${APPS[@]}"; do
	app_path=""
	for dir in /Applications /System/Applications; do
		[ -d "$dir/$APP.app" ] && app_path="$dir/$APP.app" && break
	done
	if [ -n "$app_path" ]; then
		dockutil --no-restart --add "$app_path"
	else
		info "skipping Dock item, $APP.app is not installed"
	fi
done
for DIRECTORY in "${DIRECTORIES[@]}"; do
	dockutil --no-restart --add "$DIRECTORY"
done

killall Dock

# Finder
defaults write com.apple.finder FXPreferredViewStyle -string "Nlsv" # list view in Finder
defaults -currentHost write com.apple.ImageCapture disableHotPlug -bool TRUE # prevent Photos from opening automatically when devices are plugged in
killall Finder

# Misc.
defaults write com.apple.screencapture location ~/Downloads
defaults write com.apple.TextEdit.plist RichText -int 0 # TextEdit default format plain text
defaults write com.apple.TextEdit.plist NSFixedPitchFontSize -string 18 # TextEdit default text size
defaults write com.apple.finder CreateDesktop false # hide all desktop icons
defaults write com.apple.LaunchServices LSQuarantine -bool FALSE # disable quarantine dialog
defaults write NSGlobalDomain NSAutomaticDashSubstitutionEnabled -bool FALSE # disable smart dashes
defaults write NSGlobalDomain com.apple.sound.beep.feedback -bool false # disable feedback sound when changing volume
defaults write com.apple.desktopservices DSDontWriteNetworkStores -bool TRUE
defaults write com.apple.desktopservices DSDontWriteUSBStores -bool TRUE
defaults write com.google.Chrome ExternalProtocolDialogShowAlwaysOpenCheckbox -bool true # disable "open this link in [application]" permission dialog
defaults write NSGlobalDomain NSDocumentSaveNewDocumentsToCloud -bool false # save to file system by default, not iCloud
defaults write com.apple.BluetoothAudioAgent "Apple Bitpool Min (editable)" -int 40 # Increase sound quality for Bluetooth headphones/headsets
defaults write -g AppleFontSmoothing -int 0 # Disable font smoothing
defaults write com.apple.dt.Xcode XcodeCloudUpsellPromptEnabled -bool false # disable XCode ad prompts

# restart on freeze. systemsetup is deprecated and some of its options are not supported
# on Apple Silicon, so don't let a refusal stop the rest of the script.
sudo systemsetup -setrestartfreeze on || info 'could not enable restart on freeze (not supported on this Mac?)'

# # Install SF Mono font
# cp -R /Applications/Utilities/Terminal.app/Contents/Resources/Fonts/. /Library/Fonts/

# Terminal - adapted from https://github.com/ymendel/dotfiles/blob/main/macos/terminal/terminal.defaults
TERMINAL_THEME_NAME="Tomorrow Night RSefer"
open "$DOTFILES_ROOT/setup/installs/macos/$TERMINAL_THEME_NAME.terminal"
sleep 1
defaults write com.apple.Terminal "Default Window Settings" -string "$TERMINAL_THEME_NAME"
defaults write com.apple.Terminal "Startup Window Settings" -string "$TERMINAL_THEME_NAME"
defaults write com.apple.terminal StringEncodings -array 4
defaults write com.apple.terminal ShowLineMarks -int 0

# iTerm2
defaults write com.googlecode.iterm2.plist PrefsCustomFolder -string "$DOTFILES_ROOT/setup/installs/macos/iterm"
defaults write com.googlecode.iterm2.plist LoadPrefsFromCustomFolder -bool true
defaults write com.googlecode.iterm2 DisableWindowSizeSnap -integer 1

# 1Password symlink
mkdir -p ~/.1password && ln -sfn ~/Library/Group\ Containers/2BUA8C4S2C.com.1password/t/agent.sock ~/.1password/agent.sock

# localhost SSL
info "creating local ssl"

mkdir -p "$LOCALHOSTSSLDIR/domains"
cd "$LOCALHOSTSSLDIR" || exit 1

local-ssl

fi
