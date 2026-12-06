#!/usr/bin/env bash
# The Obsidian appearance.json clean filter, on its own and inside a real (temporary) repo

source "$(dirname "$0")/helpers.sh"

FILTER="$REPO_ROOT/setup/git-filters/obsidian-appearance"

echo "filter script"

JSON_DARK='{
  "baseFontSize": 14,
  "theme": "obsidian",
  "cssTheme": "Minimal",
  "nativeMenus": true
}'

assert_contains "rewrites a dark theme to system" "$(printf '%s\n' "$JSON_DARK" | "$FILTER")" '"theme": "system",'
assert_contains "rewrites a light theme to system" "$(printf '%s\n' "${JSON_DARK/obsidian/moonstone}" | "$FILTER")" '"theme": "system",'
assert_eq "light and dark give identical output" \
	"$(printf '%s\n' "$JSON_DARK" | "$FILTER")" \
	"$(printf '%s\n' "${JSON_DARK/obsidian/moonstone}" | "$FILTER")"
assert_contains "leaves cssTheme alone" "$(printf '%s\n' "$JSON_DARK" | "$FILTER")" '"cssTheme": "Minimal"'
assert_contains "leaves other keys alone" "$(printf '%s\n' "$JSON_DARK" | "$FILTER")" '"baseFontSize": 14'
assert_eq "is idempotent" \
	"$(printf '%s\n' "$JSON_DARK" | "$FILTER")" \
	"$(printf '%s\n' "$JSON_DARK" | "$FILTER" | "$FILTER")"

echo
echo "in a git repo"

REPO="$TMP/repo"
mkdir -p "$REPO/dots/.obsidian"
git -C "$REPO" init -q
git -C "$REPO" config user.email test@example.com
git -C "$REPO" config user.name Test
git -C "$REPO" config filter.obsidian-appearance.clean "$FILTER"
cp "$REPO_ROOT/.gitattributes" "$REPO/.gitattributes"

FILE="$REPO/dots/.obsidian/appearance.json"
printf '%s\n' "$JSON_DARK" > "$FILE"
git -C "$REPO" add -A
git -C "$REPO" commit -q -m "first"
assert_contains "commits \"system\" even though the file says obsidian" "$(git -C "$REPO" show HEAD:dots/.obsidian/appearance.json)" '"theme": "system"'
assert_contains "leaves the file on disk as Obsidian wrote it" "$(cat "$FILE")" '"theme": "obsidian"'

# macOS switches to light mode and Obsidian rewrites the file. (git status may still list the
# file as modified: git trusts a changed file size without running the filter. What matters is
# that the flip never shows up in a diff or ends up in a commit.)
sleep 1
printf '%s\n' "${JSON_DARK/obsidian/moonstone}" > "$FILE"
assert_eq "a light/dark flip has no diff" "" "$(git -C "$REPO" diff)"
git -C "$REPO" add -A
assert_eq "a light/dark flip stages nothing" "" "$(git -C "$REPO" diff --cached --stat)"

sleep 1
printf '%s\n' "${JSON_DARK/14/16}" > "$FILE"
git -C "$REPO" add -A
assert_contains "a real setting change is staged" "$(git -C "$REPO" diff --cached --stat)" "appearance.json"
assert_contains "and carries the value that changed" "$(git -C "$REPO" diff --cached)" '+  "baseFontSize": 16'
assert_not_contains "but not the theme" "$(git -C "$REPO" diff --cached)" 'moonstone'

finish
