#!/usr/bin/env bash
#
# Make sure Rust is installed and build every crate in tools/.
#
# The binaries land in tools/target/release, which dots/.profile puts on PATH.
#
# Safe to re-run at any time to rebuild after editing a crate.

DOTFILES_ROOT="${DOTFILES_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)}"
source "$DOTFILES_ROOT/setup/functions.sh"

TOOLS_DIR="$DOTFILES_ROOT/tools"
BIN_DIR="$DOTFILES_ROOT/bin"

ensure_rust () {
	if command -v cargo >/dev/null 2>&1; then
		return 0
	fi

	info 'installing Rust'
	if command -v brew >/dev/null 2>&1; then
		# Same toolchain the Brewfile installs
		brew install rust
	else
		curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path
		[ -f "$HOME/.cargo/env" ] && source "$HOME/.cargo/env"
	fi

	command -v cargo >/dev/null 2>&1
}

build_crates () {
	info 'building Rust crates'
	# --locked: build exactly what tools/Cargo.lock says
	cargo build --release --locked --manifest-path "$TOOLS_DIR/Cargo.toml"
}

# Names of every binary the workspace produces
binary_names () {
	if command -v jq >/dev/null 2>&1; then
		cargo metadata --no-deps --format-version 1 --manifest-path "$TOOLS_DIR/Cargo.toml" \
			| jq -r '.packages[].targets[] | select(.kind | index("bin")) | .name'
	else
		# Convention fallback: binary is named after its crate directory
		for manifest in "$TOOLS_DIR"/crates/*/Cargo.toml; do
			basename "$(dirname "$manifest")"
		done
	fi
}

# Confirm every binary was built, and that nothing in bin/ shadows one
# (bin/ comes before tools/target/release on PATH).
check_binaries () {
	local name

	for name in $(binary_names); do
		if [ ! -x "$TOOLS_DIR/target/release/$name" ]; then
			fail "expected build output for $name is missing"
			return 1
		fi
		if [ -e "$BIN_DIR/$name" ]; then
			fail "bin/$name shadows the Rust binary of the same name; remove one of them"
			return 1
		fi
		success "$name"
	done
}

plus 'Rust'

if ! ensure_rust; then
	fail 'could not install Rust, skipping Rust builds'
	exit 1
fi

if build_crates && check_binaries; then
	success 'Rust binaries built (tools/target/release is on PATH)'
else
	fail 'Rust build had errors'
	exit 1
fi
