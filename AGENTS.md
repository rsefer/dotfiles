# AGENTS.md

Personal dotfiles for a macOS machine (zsh, Homebrew), plus a few small Rust tools. Everything under `dots/` is symlinked into `~`, so **editing a file here changes the live config of the machine you are on immediately**.

## Layout

| Path | What it is |
| --- | --- |
| `dots/` | Config files, linked into `~` by `setup/installs/dotfiles.sh`. `dots/.config/*` entries are linked into `~/.config` one by one. |
| `setup/initial` | Entry point for a new machine: `bash setup/initial [--dry-run] [--yes]`. |
| `setup/functions.sh` | Shared helpers (`link_file`, `link_files_in`, `readyn`, `info`/`success`/`fail`, sudo keep-alive). |
| `setup/installs/` | One script per concern (Homebrew, macOS defaults, VS Code, Obsidian, ...). |
| `bin/` | Scripts on `PATH`. A script cannot change the caller's directory, so anything that must `cd` belongs in `dots/.functions` as a function. |
| `cron/` | Scripts with a `# cron: <5-field expression>` comment; `cron/manage.sh` turns them into launchd agents (`setup/installs/cron.sh`). |
| `tools/` | Cargo workspace of Rust CLI tools; see `tools/README.md`. A name in `bin/` must not shadow a binary built from here. |
| `tests/` | Shell tests, see below. |
| `.githooks/` | Tracked git hooks (`pre-commit` runs the checks that apply to the staged files). Enabled with `make hooks`. |

## Checks: run these before saying you are done

```sh
make check          # lint + shell tests + Rust, everything
make test T=kill    # only tests/*kill*.test.sh
make fix            # cargo fmt
```

- Shell scripts are linted with `shellcheck -x -S warning` and must also pass `bash -n`. The Brewfile and Caskfile are Ruby and are syntax-checked with `ruby -c`. A new script in `bin/`, `setup/`, `cron/` or `tests/` is picked up automatically.
- Files that are zsh (`dots/.zshrc`, `dots/.functions`, `dots/.aliases`, `zsh/`) cannot go through shellcheck. Check them with `zsh -n <file>` and `zsh -ic 'echo ok'`.
- A change to `setup/` needs a test in `tests/` when it can be tested against a fake `HOME` (see `tests/initial.test.sh`). Add `tests/<name>.test.sh`; helpers are in `tests/helpers.sh`.

## Safety: do not touch the real machine

- **Don't run `setup/installs/*.sh` or `setup/initial` for real.** They install software, change macOS defaults, ask for sudo and replace files in `~`. Use `bash setup/initial --dry-run` to preview, and `HOME=$(mktemp -d)` for anything that links files. Tests only ever use temporary folders.
- Setup scripts must be safe to run twice, must not `rm` anything without looking at it first (use `link_file`, which prompts, or backs up with `--yes`), and must leave a non-zero exit status when a step really fails.
- Linking goes through `link_file` / `link_files_in`, which honor `DRY_RUN=1` and `ASSUME_YES=1`. New code that changes the system should honor them too.
- Folders that hold runtime state (`~/.colima`, VS Code's `User` folder) are real directories with only the tracked files linked in; they are listed in `FILE_LINKED_DIRS` in `setup/installs/dotfiles.sh`. Don't replace them with a link to the repo.
- The user's interactive shell aliases `cp`, `mv` and `mkdir` with `-i`/`-v`, and they can apply to your shell too. A prompt on `cp` quietly means "no". When overwriting, use `/bin/cp -f` or `command cp -f`.

## Conventions

- Indent with tabs (`dots/.editorconfig`); YAML uses two spaces. LF line endings, final newline.
- Bash for anything with arrays, `[[ ]]` or `$RANDOM`, so use `#!/usr/bin/env bash`, not `#!/bin/sh`. Quote variables. Source helpers as `source "$DOTFILES_ROOT/setup/functions.sh"`.
- `~/.zshrc.local` (not tracked) is for machine-specific shell config, such as lines an installer appends to `.zshrc`. Don't put those in `dots/.zshrc`; hardcoded `/Users/<name>` paths don't belong in tracked files.
- Commit messages are short imperative sentences with no prefix (see `git log`). The branch is `master`. A pre-commit hook runs the checks that apply to the staged files; don't bypass it with `--no-verify` unless asked. There is no CI: the hook and `make check` are the only gate.

## Things that look odd but are intended

- `dots/.hammerspoon` and `dots/.raycast` are gitignored clones of the separate `hammerspoon-config` and `raycast-config` repos; `dots/hammerspoon` and `dots/raycast` are tracked symlinks to them. Commit changes in those repos separately, from inside them.
- `dots/.obsidian` is linked into the iCloud Notes vault. Only each plugin's `data.json` is tracked; plugin and theme code is gitignored and installed from within Obsidian.
- Obsidian rewrites `"theme"` in `dots/.obsidian/appearance.json` whenever macOS flips between light and dark. A git clean filter (`.gitattributes`, `setup/git-filters/obsidian-appearance`, enabled per clone by `make hooks`) records it as `"system"`, so the flips never reach a diff or commit. `git status` can still list that file as modified, which is a git limitation, not something to "fix" by committing it.
- `dots/.config/raycast/ai/providers.yaml` is tracked and names a private gateway host. Never put API keys or tokens in it; `providers.template.yaml` shows the key-by-name pattern.
- `dots/.prompt` and `dots/.bash_prompt` are old and mostly unused; starship (`dots/.config/starship.toml`) is the prompt.
