#!/usr/bin/env bash
# link_file, link_files_in and readyn from setup/functions.sh

source "$(dirname "$0")/helpers.sh"
source "$REPO_ROOT/setup/functions.sh"

echo "link_file"

SRC="$TMP/repo/file"
mkdir -p "$TMP/repo" "$TMP/home"
echo "from repo" > "$SRC"

link_file "$SRC" "$TMP/home/new" >/dev/null
assert_link "creates a link when nothing is there" "$TMP/home/new" "$SRC"

OUT=$(link_file "$SRC" "$TMP/home/new" 2>&1 | strip)
assert_link "leaves a correct link alone" "$TMP/home/new" "$SRC"
assert_contains "says it skipped" "$OUT" "skipped"

ln -s "$SRC/" "$TMP/home/trailing"
OUT=$(link_file "$SRC" "$TMP/home/trailing" 2>&1 </dev/null | strip)
assert_contains "treats a link target with a trailing slash as already linked" "$OUT" "skipped"

echo "mine" > "$TMP/home/existing"
(ASSUME_YES=1; link_file "$SRC" "$TMP/home/existing" >/dev/null)
assert_link "--yes replaces an existing file with the link" "$TMP/home/existing" "$SRC"
assert_eq "--yes keeps the old file as .backup" "mine" "$(cat "$TMP/home/existing.backup")"

echo "mine again" > "$TMP/home/existing2"
echo "older backup" > "$TMP/home/existing2.backup"
(ASSUME_YES=1; link_file "$SRC" "$TMP/home/existing2" >/dev/null)
assert_eq "--yes never overwrites an earlier .backup" "older backup" "$(cat "$TMP/home/existing2.backup")"
assert_eq "--yes still keeps the file (timestamped backup)" "1" "$(find "$TMP/home" -name 'existing2.backup.*' | wc -l | tr -d ' ')"

echo "keep me" > "$TMP/home/dry"
OUT=$( (DRY_RUN=1; link_file "$SRC" "$TMP/home/dry"; link_file "$SRC" "$TMP/home/dry-new") 2>&1 | strip)
assert_eq "--dry-run leaves an existing file alone" "keep me" "$(cat "$TMP/home/dry")"
assert_false "--dry-run creates no link" test -e "$TMP/home/dry-new"
assert_contains "--dry-run reports what it would link" "$OUT" "would link $SRC to $TMP/home/dry-new"

echo "skip me" > "$TMP/home/skipped"
(skip_all=true; link_file "$SRC" "$TMP/home/skipped" >/dev/null)
assert_eq "skip_all=true leaves existing files alone" "skip me" "$(cat "$TMP/home/skipped")"

assert_false "fails when the link can't be created" link_file "$SRC" "$TMP/no-such-folder/link"

echo
echo "link_files_in"

mkdir -p "$TMP/repo/dots/.tool/sub"
echo a > "$TMP/repo/dots/.tool/a.conf"
echo b > "$TMP/repo/dots/.tool/sub/b.conf"
touch "$TMP/repo/dots/.tool/.DS_Store"
mkdir -p "$TMP/home/.tool"
echo "runtime state" > "$TMP/home/.tool/state.db"

link_files_in "$TMP/repo/dots/.tool" "$TMP/home/.tool" >/dev/null
assert_link "links a top-level file" "$TMP/home/.tool/a.conf" "$TMP/repo/dots/.tool/a.conf"
assert_link "links a nested file" "$TMP/home/.tool/sub/b.conf" "$TMP/repo/dots/.tool/sub/b.conf"
assert_false "keeps nested folders real, not links" test -L "$TMP/home/.tool/sub"
assert_true "leaves the folder's other files alone" test -f "$TMP/home/.tool/state.db"
assert_false "ignores .DS_Store" test -e "$TMP/home/.tool/.DS_Store"

ln -s "$TMP/repo/dots/.tool" "$TMP/home/.linked"
assert_false "refuses a destination that is itself a link" link_files_in "$TMP/repo/dots/.tool" "$TMP/home/.linked"

echo
echo "readyn"

(ASSUME_YES=1; readyn "question?" >/dev/null; echo "$REPLY" > "$TMP/reply")
assert_eq "--yes answers y without waiting" "y" "$(cat "$TMP/reply")"

finish
