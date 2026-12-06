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

readyn () {
	user "$1"
  read -n 1 -r
	echo "\n"
}

link_file () {
  local src=$1 dst=$2

  local overwrite= backup= skip=
  local action=

  if [ -f "$dst" -o -d "$dst" -o -L "$dst" ]
  then

    if [ "$overwrite_all" == "false" ] && [ "$backup_all" == "false" ] && [ "$skip_all" == "false" ]
    then

      local currentSrc="$(readlink $dst)"

      if [ "$currentSrc" == "$src" ]
      then

        skip=true;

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

    overwrite=${overwrite:-$overwrite_all}
    backup=${backup:-$backup_all}
    skip=${skip:-$skip_all}

    if [ "$overwrite" == "true" ]
    then
      rm -rf "$dst"
      success "removed $dst"
    fi

    if [ "$backup" == "true" ]
    then
      mv "$dst" "${dst}.backup"
      success "moved $dst to ${dst}.backup"
    fi

    if [ "$skip" == "true" ]
    then
      success "skipped $src"
    fi
  fi

  if [ "$skip" != "true" ]  # "false" or empty
  then
    ln -s "$1" "$2"
    success "linked $1 to $2"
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

  for src in "${files[@]}"
  do
    dst="$dst_dir/${src#"$src_dir"/}"
    mkdir -p "$(dirname "$dst")"
    link_file "$src" "$dst"
  done
}
