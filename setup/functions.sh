# shellcheck shell=bash
# Shared helpers for the setup scripts; sourced, never run on its own.
BRACKETSTART="\r\n[ "
BRACKETEND=" ] "
LINEEND="\n"
COLOREND=$'\e[0m'
COLORRED=$'\e[31m'
COLORGREEN=$'\e[32m'
COLORYELLOW=$'\e[33m'
COLORBLUE=$'\e[34m'

message () {
	printf "${BRACKETSTART}$3$2${COLOREND}${BRACKETEND}$1${LINEEND}"
}

plus () {
  message "$1" "++" $COLORGREEN
}

success () {
	message "$1" "OK" $COLORGREEN
}

minus () {
  message "$1" "--" $COLORRED
}

fail () {
	message "$1" "XX" $COLORRED
}

info () {
  message "$1" ".." $COLORBLUE
}

user () {
  message "$1" "??" $COLORYELLOW
}

# readyn "question"
# Asks a yes/no question and leaves the answer in $REPLY. With --yes
# (ASSUME_YES=1) it answers "y" without waiting.
readyn () {
	user "$1"
	if [ "${ASSUME_YES:-0}" = "1" ]
	then
		REPLY=y
		echo "y (--yes)"
		return 0
	fi
	read -n 1 -r
	echo
}

# Keep sudo's password timestamp fresh so a long setup asks for it once.
# start_sudo_keepalive asks for the password if needed and renews it in the
# background until stop_sudo_keepalive (or the parent process) ends.
start_sudo_keepalive () {
	[ -n "${SUDO_KEEPALIVE_PID:-}" ] && return 0
	sudo -v || return 1
	(
		while true
		do
			sudo -n true 2>/dev/null || exit
			sleep 50
			kill -0 "$$" 2>/dev/null || exit
		done
	) >/dev/null 2>&1 &
	export SUDO_KEEPALIVE_PID=$!
}

stop_sudo_keepalive () {
	if [ -n "${SUDO_KEEPALIVE_PID:-}" ]
	then
		kill "$SUDO_KEEPALIVE_PID" 2>/dev/null
		unset SUDO_KEEPALIVE_PID
	fi
}

# link_file SRC DST
#
# Symlinks DST to SRC. If DST already exists and isn't that link, asks whether to
# skip, overwrite or back it up (set overwrite_all, backup_all or skip_all to
# "true" to answer for every file). Two environment switches change this:
#
#   ASSUME_YES=1  doesn't ask; existing files are backed up (never deleted)
#   DRY_RUN=1     changes nothing; reports what would happen
link_file () {
  local src=$1 dst=$2

  local overwrite="" backup="" skip=""
  local action=

  if [ -f "$dst" ] || [ -d "$dst" ] || [ -L "$dst" ]
  then

    if [ "${overwrite_all:-false}" == "false" ] && [ "${backup_all:-false}" == "false" ] && [ "${skip_all:-false}" == "false" ]
    then

      local currentSrc
      currentSrc="$(readlink "$dst")"
      currentSrc="${currentSrc%/}"  # ignore a trailing slash on an existing link target

      if [ "$currentSrc" == "$src" ]
      then

        skip=true;

      elif [ "${DRY_RUN:-0}" = "1" ]
      then

        if [ "${ASSUME_YES:-0}" = "1" ]
        then
          info "would back up existing $dst and link it"
        else
          info "would ask what to do with existing $dst (--yes backs it up)"
        fi
        return 0

      elif [ "${ASSUME_YES:-0}" = "1" ]
      then

        backup=true;

      else

        user "File already exists: $dst ($(basename "$src")), what do you want to do?\n\
        [s]kip, [S]kip all, [o]verwrite, [O]verwrite all, [b]ackup, [B]ackup all?"
        read -n 1 action

        case "$action" in
          o )
            overwrite=true;;
          O )
            overwrite_all=true;;
          b )
            backup=true;;
          B )
            backup_all=true;;
          s )
            skip=true;;
          S )
            skip_all=true;;
          * )
            ;;
        esac

      fi

    fi

    overwrite=${overwrite:-${overwrite_all:-}}
    backup=${backup:-${backup_all:-}}
    skip=${skip:-${skip_all:-}}

    if [ "${DRY_RUN:-0}" = "1" ]
    then
      if [ "$skip" == "true" ]
      then
        success "already linked: $dst"
      else
        info "would replace existing $dst"
      fi
      return 0
    fi

    if [ "$overwrite" == "true" ]
    then
      rm -rf "$dst"
      success "removed $dst"
    fi

    if [ "$backup" == "true" ]
    then
      local backup_path="${dst}.backup"
      if [ -e "$backup_path" ] || [ -L "$backup_path" ]
      then
        backup_path="${dst}.backup.$(date +%Y%m%d%H%M%S)"
      fi
      mv "$dst" "$backup_path"
      success "moved $dst to $backup_path"
    fi

    if [ "$skip" == "true" ]
    then
      success "skipped $src"
    fi
  fi

  if [ "$skip" != "true" ]  # "false" or empty
  then
    if [ "${DRY_RUN:-0}" = "1" ]
    then
      info "would link $src to $dst"
    elif ln -s "$src" "$dst"
    then
      success "linked $src to $dst"
    else
      fail "could not link $src to $dst"
      return 1
    fi
  fi
}

# link_files_in SRC_DIR DST_DIR
#
# For when a folder must stay a real directory (it holds runtime state, or other
# programs write next to the file you track) and only specific files inside it
# should come from this repo. Links every file under SRC_DIR to the same relative
# path under DST_DIR, creating the folders in between as real directories:
#
#   link_files_in "$DOTFILES_ROOT/dots/.colima" "$HOME/.colima"
#     dots/.colima/default/colima.yaml  ->  ~/.colima/default/colima.yaml
#
# Put the file in the repo at the path it should have in DST_DIR, then call this.
# Uses link_file, so existing files are prompted for, and re-running is safe.
# Refuses if DST_DIR is itself a link, since linking "through" it would write into
# (and, on overwrite, delete) the files in the repo.
link_files_in () {
  local src_dir=${1%/} dst_dir=${2%/}
  local src dst files=()

  if [ -L "$dst_dir" ]
  then
    fail "$dst_dir is a link; make it a real folder first, then re-run"
    return 1
  fi

  # Collect first: link_file may prompt, and must read the terminal, not the find
  while IFS= read -r -d '' src
  do
    files+=("$src")
  done < <(find "$src_dir" -type f ! -name '.DS_Store' -print0)

  local status=0
  for src in "${files[@]}"
  do
    dst="$dst_dir/${src#"$src_dir"/}"
    [ "${DRY_RUN:-0}" = "1" ] || mkdir -p "$(dirname "$dst")"
    link_file "$src" "$dst" || status=1
  done
  return $status
}
