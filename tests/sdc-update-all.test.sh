#!/usr/bin/env bash
# bin/sdc-update-all against a fake home, fake installed apps and throwaway checkouts.

source "$(dirname "$0")/helpers.sh"

[ -x /usr/libexec/PlistBuddy ] || skip_all_tests "needs macOS"

export HOME="$TMP/home"
export SDC_APPS_DIR="$TMP/Applications"
export GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.invalid
export GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.invalid
mkdir -p "$HOME/.sdc-update/bin" "$SDC_APPS_DIR"

cat > "$HOME/.sdc-update/bin/sdc-update" <<'HELPER'
#!/bin/sh
cat "$HOME/registry"
HELPER
chmod +x "$HOME/.sdc-update/bin/sdc-update"

# install_app NAME KEY VERSION
install_app () {
	mkdir -p "$SDC_APPS_DIR/$1.app/Contents"
	cat > "$SDC_APPS_DIR/$1.app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>test.$1</string>
<key>$2</key><string>$3</string>
</dict></plist>
PLIST
}

# checkout NAME: a clone whose remote has releases 2026.01.002 and .010, one commit ahead of it
checkout () {
	local origin="$TMP/origin/$1.git" repo="$TMP/repos/$1"
	git init -q --bare -b main "$origin"
	git clone -q "$origin" "$repo" 2>/dev/null
	git -C "$repo" checkout -q -b main 2>/dev/null
	mkdir "$repo/apple"
	printf 'install-mac:\n\t@echo built >> "%s/built-%s"\n' "$TMP" "$1" > "$repo/apple/Makefile"
	git -C "$repo" add -A
	git -C "$repo" commit -qm one
	git -C "$repo" tag 2026.01.002
	git -C "$repo" commit -qm two --allow-empty
	git -C "$repo" tag 2026.01.010
	git -C "$repo" push -q origin main --tags
	git -C "$repo" reset -q --hard HEAD~1
	git -C "$repo" branch -q --set-upstream-to=origin/main
	printf 'test.%s\tinstall-mac\t%s\n' "$1" "$repo" >> "$HOME/registry"
}

for name in Old Current Dirty Branch Broken
do
	checkout "$name"
done
checkout Missing

install_app Old SDCVersion 2026.01.002
install_app Current CFBundleShortVersionString 2026.01.10
install_app Dirty SDCVersion 2026.01.002
install_app Branch SDCVersion 2026.01.002
install_app Broken SDCVersion 2026.01.002
echo '# edit' >> "$TMP/repos/Dirty/apple/Makefile"
git -C "$TMP/repos/Branch" checkout -q -b feature
printf 'install-mac:\n\t@echo boom; exit 1\n' > "$TMP/repos/Broken/apple/Makefile"
git -C "$TMP/repos/Broken" commit -qam broken
git -C "$TMP/repos/Broken" pull -q --rebase
git -C "$TMP/repos/Broken" push -q origin main

run () {
	bash "$REPO_ROOT/bin/sdc-update-all" "$@" 2>&1
}

out="$(run --dry-run)"
assert_eq "dry run succeeds" 0 $?
assert_contains "dry run lists what is behind" "$out" "Old 2026.01.002 -> 2026.01.010"
assert_false "dry run builds nothing" test -e "$TMP/built-Old"

out="$(run)"
assert_eq "a failed build fails the run" 1 $?
assert_true "builds an app that is behind" test -e "$TMP/built-Old"
assert_eq "pulls before building" "$(git -C "$TMP/repos/Old" rev-parse origin/main)" "$(git -C "$TMP/repos/Old" rev-parse HEAD)"
assert_contains "compares release numbers, not text" "$out" "Current 2026.01.10"
assert_false "leaves a current app alone" test -e "$TMP/built-Current"
assert_contains "skips uncommitted changes" "$out" "Dirty: uncommitted changes"
assert_false "does not build a dirty checkout" test -e "$TMP/built-Dirty"
assert_contains "skips another branch" "$out" "Branch: on feature, not main"
assert_false "does not build another branch" test -e "$TMP/built-Branch"
assert_contains "skips an app that is not installed" "$out" "test.Missing: not installed"
assert_contains "shows why a build failed" "$out" "boom"
assert_contains "names the failed app" "$out" "Broken: see"

mv "$TMP/origin/Old.git" "$TMP/origin/gone.git"
out="$(run -n)"
assert_contains "an unreachable remote is a failure" "$out" "Old: could not reach"

assert_false "rejects unknown options" run --nope

finish
