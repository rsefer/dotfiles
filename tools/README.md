# Tools

Small command line tools written in Rust. This is a self-contained [Cargo workspace](https://doc.rust-lang.org/cargo/reference/workspaces.html): everything you need to work on them is in this directory.

```
tools/
  Cargo.toml     workspace definition and release profile
  Cargo.lock     committed so builds are reproducible
  crates/        one folder per tool
  target/        build output (gitignored)
```

| Tool | What it does |
| --- | --- |
| `split-csv` | Split a CSV into files of N rows, repeating the header in each |
| `keyboard-brightness` | Raise, lower or set the keyboard backlight (wraps `mac-brightnessctl`) |
| `sweep` | Free disk space: stale `node_modules`/`target`/`vendor`, Xcode DerivedData, package caches, Docker cache, finished agent worktrees. `sweep scan` looks, `sweep clean` removes. Run weekly by `cron/sweep.sh`, including finished worktrees. Settings in `~/.sweep/config` (see the top of `crates/sweep/src/config.rs`) |

## Working on a tool

From this directory, use Cargo as usual:

```sh
cargo build --release          # build everything
cargo build --release -p lt    # build one tool
cargo test                     # run all tests
cargo test -p split-csv        # run one tool's tests
```

You don't need anything from `setup/` for this.

### Where the binaries go

Release binaries land in `tools/target/release`, which `dots/.profile` adds to `PATH`. A rebuilt tool is available in your shell immediately, with nothing to copy or link.

- Build with `--release`. A plain `cargo build` writes to `target/debug`, which is **not** on `PATH`, so you would keep running the previous release build without noticing.
- `bin/` comes before `tools/target/release` on `PATH`. A script in `bin/` with the same name as a tool shadows it.

## Adding a tool

```sh
cargo new crates/<name>
```

Name the crate after the command you want. Copy `edition` and `rust-version` from an existing crate's `Cargo.toml`, then build with `cargo build --release`. The workspace picks up anything under `crates/` automatically.

Commit `Cargo.lock` after adding a crate or changing dependencies.

## Setting up a new machine

`setup/installs/rust.sh` (run by `setup/initial`) installs Rust if it is missing, builds every crate with `--locked`, and checks that no file in `bin/` shadows a tool. It is safe to re-run, but it is only needed for bootstrapping. `--locked` means the build fails if `Cargo.lock` is out of date, which is why it must be committed.
