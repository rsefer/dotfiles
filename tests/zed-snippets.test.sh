#!/usr/bin/env bash
# setup/installs/zed/snippets.py: VS Code snippets -> Zed snippet files, in temporary folders

source "$(dirname "$0")/helpers.sh"

SCRIPT="$REPO_ROOT/setup/installs/zed/snippets.py"
SRC="$TMP/vscode"
DEST="$TMP/zed"
mkdir -p "$SRC"

# JSONC on purpose: comments and a trailing comma are fine in VS Code
cat > "$SRC/mine.code-snippets" <<'JSON'
{
	// a comment
	"function": {
		"scope": "javascript,typescript,html",
		"prefix": "func",
		"body": ["function ${1:name}($2) {", "\t$0", "}"],
		"description": "function /* not a comment */"
	},
	"php": {
		"scope": "php",
		"prefix": ["<?", "<?php",],
		"body": ["<?php", "$1"]
	},
	"everywhere": {
		"prefix": "todo",
		"body": "TODO: $1"
	},
}
JSON

echo "snippets.py"

OUT=$(python3 -I "$SCRIPT" "$SRC" "$DEST" 2>&1)
assert_eq "exits 0" "0" "$?"
assert_eq "one file per language, plus the global one" \
	"html.json javascript.json php.json snippets.json typescript.json" \
	"$(cd "$DEST" && ls *.json | tr '\n' ' ' | sed 's/ $//')"
assert_eq "keeps the body" "function \${1:name}(\$2) {" "$(jq -r '.function.body[0]' "$DEST/javascript.json")"
assert_eq "keeps text that only looks like a comment" "function /* not a comment */" "$(jq -r '.function.description' "$DEST/typescript.json")"
assert_eq "first prefix keeps the name" "<?" "$(jq -r '.php.prefix' "$DEST/php.json")"
assert_eq "every extra prefix becomes a snippet" "<?php" "$(jq -r '."php (<?php)".prefix' "$DEST/php.json")"
assert_eq "no scope means global" "TODO: \$1" "$(jq -r '.everywhere.body' "$DEST/snippets.json")"
assert_eq "php snippets stay out of javascript" "null" "$(jq -r '.php' "$DEST/javascript.json")"

echo
echo "reruns"

echo '{"mine": {"prefix": "x", "body": "x"}}' > "$DEST/css.json"
OUT=$(python3 -I "$SCRIPT" "$SRC" "$DEST" 2>&1)
assert_eq "a second run is fine" "0" "$?"

# A file written by hand in Zed is never replaced
cat > "$SRC/mine.code-snippets" <<'JSON'
{ "css": { "scope": "css", "prefix": "c", "body": "c" } }
JSON
OUT=$(python3 -I "$SCRIPT" "$SRC" "$DEST" 2>&1)
assert_eq "refuses to replace a hand-written file" "1" "$?"
assert_contains "says which file" "$OUT" "css.json"
assert_eq "leaves it as it was" "x" "$(jq -r '.mine.prefix' "$DEST/css.json")"
assert_eq "removes languages that are gone from VS Code" "no" "$([ -e "$DEST/php.json" ] && echo yes || echo no)"
assert_eq "keeps files it did not generate" "yes" "$([ -e "$DEST/css.json" ] && echo yes || echo no)"

echo
echo "dry run"
rm -rf "$DEST"
OUT=$(python3 -I "$SCRIPT" --dry-run "$SRC" "$DEST" 2>&1)
assert_contains "says what it would do" "$OUT" "would write"
assert_eq "writes nothing" "no" "$([ -e "$DEST" ] && echo yes || echo no)"

finish
