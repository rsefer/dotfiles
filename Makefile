# All the checks in one place:  make check (the pre-commit hook runs the relevant parts)
#
#   make          same as make check
#   make check    lint + test + rust
#   make lint     shellcheck and a bash syntax check on every shell script, plus a Ruby syntax check of the Brewfile and Caskfile
#   make test     the shell tests in tests/ (make test T=kill runs only files matching "kill")
#   make rust     fmt check, clippy and tests for the Rust tools
#   make fix      auto-format the Rust tools
#   make snippets regenerate Zed's snippets from the VS Code ones (dots/.vscode/snippets)
#   make hooks    per-clone git setup: pre-commit checks, and keep Obsidian theme flips out of git

SHELL_SCRIPTS := setup/initial setup/functions.sh \
	$(wildcard setup/installs/*.sh setup/installs/*/install.sh setup/launchd/*.sh setup/git-filters/* cron/*.sh bin/* lib/*.sh tests/run tests/*.sh)

.PHONY: check lint test rust fix snippets hooks

check: lint test rust

lint:
	@command -v shellcheck >/dev/null || { echo "shellcheck is not installed (brew install shellcheck)" >&2; exit 1; }
	shellcheck -x -S warning $(SHELL_SCRIPTS)
	@for f in $(SHELL_SCRIPTS); do bash -n "$$f" || exit 1; done
	@# The Brewfile and Caskfile are Ruby; a typo there breaks `brew bundle` for the whole file
	@command -v ruby >/dev/null || { echo "ruby is not installed" >&2; exit 1; }
	@for f in setup/installs/homebrew/Brewfile setup/installs/homebrew/Caskfile; do ruby -c "$$f" >/dev/null || exit 1; done
	@echo "lint ok"

test:
	@tests/run $(T)

rust:
	@command -v cargo >/dev/null || { echo "cargo is not installed (brew install rust)" >&2; exit 1; }
	cd tools && cargo fmt --all -- --check
	cd tools && cargo clippy --all-targets --locked -- -D warnings
	cd tools && cargo test --locked

fix:
	cd tools && cargo fmt --all

snippets:
	DOTFILES_ROOT="$(CURDIR)" setup/installs/zed/install.sh

# Hooks live in .githooks (tracked) rather than .git/hooks (not tracked); see setup/installs/git.sh
hooks:
	DOTFILES_ROOT="$(CURDIR)" setup/installs/git.sh
