# Dotfiles

Based on the work of many. Originally inspired by [Zach Holman](https://github.com/holman/dotfiles).

Hammerspoon config used to be included here but is now in a [separate repository](https://github.com/rsefer/hammerspoon-config).

Raycast config used to be included here but is now in a [separate repository](https://github.com/rsefer/raycast-config).

## Initial Setup

1. Authenticate locally with [GitHub](https://help.github.com/articles/connecting-to-github-with-ssh/).
2. `cd ~/ && git clone --recursive https://github.com/rsefer/dotfiles.git && bash dotfiles/setup/initial`
3. Open a new terminal (or run `exec zsh`) to load the new config.

`setup/initial` takes two options:

- `--dry-run` (`-n`) changes nothing. It lists the steps and shows what linking would do, so it's a safe way to see what a run on a machine would touch.
- `--yes` (`-y`) answers every question with "yes" for an unattended run. Existing files that are in the way of a link are moved to `<name>.backup` and never deleted. It still asks for your password once (sudo).

A failing step doesn't stop the others. They're listed at the end and the exit status is 1.

### Obsidian plugins

Only each plugin's settings (`data.json`) are tracked, not the third-party plugin or theme code. On a new machine, install the plugins listed in `dots/.obsidian/community-plugins.json` and the Minimal theme from within Obsidian; the tracked settings are picked up automatically.

### Lid closed on power

On a laptop, setup offers a root launchd job (`setup/launchd/awake-on-power.sh`) that disables sleep while on power, so it stays reachable with the lid closed. Unplugging restores sleep within about 20 seconds. While plugged in, Sleep in the Apple menu does nothing. Rerun `setup/installs/power.sh` after changing the script. To remove it:

```sh
sudo launchctl bootout system /Library/LaunchDaemons/com.local.awake-on-power.plist
sudo rm /Library/LaunchDaemons/com.local.awake-on-power.plist /usr/local/libexec/awake-on-power.sh
sudo pmset -a disablesleep 0
```

### Machine-specific shell config

Put anything that only applies to one machine (installer-injected `PATH` lines, work-only settings) in `~/.zshrc.local`. It isn't tracked, and `dots/.zshrc` sources it if it exists.

## Checks

Run all the checks with one command:

```sh
make check
```

| Command | What it does |
| --- | --- |
| `make lint` | `shellcheck` (needs `brew install shellcheck`) and a syntax check on every shell script, plus a Ruby syntax check of the Brewfile and Caskfile |
| `make test` | Shell tests in `tests/`. `make test T=kill` runs only the files whose name contains "kill" |
| `make rust` | `cargo fmt --check`, `clippy` and `cargo test` for `tools/` |
| `make fix` | Auto-format the Rust tools |
| `make hooks` | Per-clone git setup (`setup/initial` does this too): a pre-commit hook runs `make lint test` when shell scripts, tests or the Makefile are staged and `make rust` when `tools/` is, so dotfile-only commits stay instant. Skip once with `git commit --no-verify` |

The tests only use temporary folders and a fake home, never your real config. To add one, create `tests/<name>.test.sh` (see `tests/helpers.sh` for the `assert_*` helpers); `tests/run` picks it up. Notes for AI coding agents are in [AGENTS.md](AGENTS.md).

## Rust tools

Small command line tools written in Rust live in a Cargo workspace at `tools/`. See [tools/README.md](tools/README.md) for how to build and add them.

`setup/installs/rust.sh` (run by `setup/initial`) installs Rust if needed and builds everything on a new machine. Day to day, run `cargo build --release` inside `tools/`. The binaries land in `tools/target/release`, which `dots/.profile` adds to `PATH`.
