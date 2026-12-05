# Dotfiles

Based on the work of many. Originally inspired by [Zach Holman](https://github.com/holman/dotfiles).

Hammerspoon config used to be included here but is now in a [separate repository](https://github.com/rsefer/hammerspoon-config).

Raycast config used to be included here but is now in a [separate repository](https://github.com/rsefer/raycast-config).

## Initial Setup

1. Authenticate locally with [GitHub](https://help.github.com/articles/connecting-to-github-with-ssh/).
2. `cd ~/ && export DOTFILES_ROOT=~/dotfiles && git clone --recursive https://github.com/rsefer/dotfiles.git && source dotfiles/setup/initial`
3. Add necessary config files in all `util` repositories

## Rust tools

Small command line tools written in Rust live in a Cargo workspace at `tools/`. See [tools/README.md](tools/README.md) for how to build and add them.

`setup/installs/rust.sh` (run by `setup/initial`) installs Rust if needed and builds everything on a new machine. Day to day, run `cargo build --release` inside `tools/`. The binaries land in `tools/target/release`, which `dots/.profile` adds to `PATH`.
