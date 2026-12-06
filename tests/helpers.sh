# shellcheck shell=bash
# Tiny test helpers, sourced by each tests/*.test.sh. No dependencies.
#
#   source "$(dirname "$0")/helpers.sh"
#   assert_eq "adds" 4 "$((2 + 2))"
#   finish                      # prints a summary, exits 1 if anything failed

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
export DOTFILES_ROOT="$REPO_ROOT"

# Never let the caller's settings leak into a test
unset ASSUME_YES DRY_RUN SUDO_KEEPALIVE_PID overwrite_all backup_all skip_all

# When a git hook runs the tests, git exports GIT_INDEX_FILE, GIT_DIR and friends. Tests that
# create their own temporary repos must not see them, or they would act on the real repo.
for _git_var in $(git rev-parse --local-env-vars 2>/dev/null)
do
	unset "$_git_var"
done
unset _git_var

PASSED=0
FAILED=0

# A scratch folder per test file, removed on exit
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# strip: drop the colors and carriage returns the setup scripts print
strip () {
	sed $'s/\033\\[[0-9;]*m//g' | tr -d '\r'
}

pass () {
	PASSED=$((PASSED + 1))
	printf '  \033[32mok\033[0m   %s\n' "$1"
}

flunk () {
	FAILED=$((FAILED + 1))
	printf '  \033[31mFAIL\033[0m %s\n' "$1"
	shift
	local line
	for line in "$@"
	do
		printf '         %s\n' "$line"
	done
}

# assert_eq DESCRIPTION EXPECTED ACTUAL
assert_eq () {
	if [ "$2" = "$3" ]
	then
		pass "$1"
	else
		flunk "$1" "expected: $2" "actual:   $3"
	fi
}

# assert_contains DESCRIPTION HAYSTACK NEEDLE
assert_contains () {
	case "$2" in
		*"$3"*) pass "$1" ;;
		*) flunk "$1" "expected to find: $3" "in: $(printf '%s' "$2" | grep -v '^$' | head -n 8)" ;;
	esac
}

# assert_not_contains DESCRIPTION HAYSTACK NEEDLE
assert_not_contains () {
	case "$2" in
		*"$3"*) flunk "$1" "did not expect to find: $3" "in: $2" ;;
		*) pass "$1" ;;
	esac
}

# assert_true DESCRIPTION COMMAND...   (the command must exit 0)
assert_true () {
	local description=$1
	shift
	if "$@" >/dev/null 2>&1
	then
		pass "$description"
	else
		flunk "$description" "command failed: $*"
	fi
}

# assert_false DESCRIPTION COMMAND...  (the command must exit non-zero)
assert_false () {
	local description=$1
	shift
	if "$@" >/dev/null 2>&1
	then
		flunk "$description" "command unexpectedly succeeded: $*"
	else
		pass "$description"
	fi
}

# assert_link DESCRIPTION LINK TARGET
assert_link () {
	if [ -L "$2" ] && [ "$(readlink "$2")" = "$3" ]
	then
		pass "$1"
	else
		flunk "$1" "expected $2 -> $3" "actual:   $(readlink "$2" 2>/dev/null || echo 'not a link')"
	fi
}

skip_all_tests () {
	printf '  skipped: %s\n' "$1"
	exit 0
}

finish () {
	printf '\n  %s passed, %s failed\n' "$PASSED" "$FAILED"
	[ "$FAILED" -eq 0 ]
}
