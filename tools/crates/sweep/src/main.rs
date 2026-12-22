//! sweep - give back disk space that nothing needs.
//!
//!   sweep scan [options]      show what could be removed and how much it holds; removes nothing
//!   sweep clean [options]     remove it, after showing the list and asking (or with --yes)
//!
//! Six categories. Four come back by themselves and are cleaned by default: `artifacts` (node_modules, Rust
//! target, Composer vendor, .next, .venv, .build, Pods), `derived-data` (Xcode), `caches` (npm, Cargo, pip, Yarn,
//! Homebrew) and `docker` (build cache and dangling images). Two hold work, so `clean` leaves them until asked
//! (`--include`, or `include` in the config): `worktrees` (finished git worktrees made by coding agents) and
//! `scratch` (old agent scratch folders).
//!
//! How it decides what is safe:
//!
//! - A build folder goes only if it is beside its project's manifest, git ignores it (so it cannot be tracked
//!   source), the lockfile that rebuilds it exists, and nothing in the project has changed for 30 days.
//! - A worktree goes only if `git status` is clean, every commit is on a remote, nothing has changed for 14 days,
//!   and it holds no git-ignored local settings or secrets (.env, *.xcconfig, keys, certificates) that are missing
//!   from the main checkout or differ from its copy. It is removed with `git worktree remove` without --force;
//!   the branch stays.
//! - Scratch folders go after 30 idle days, and never with unpushed work in a repository inside.
//! - Only folders strictly inside your home folder, still real folders (never symlinks), and not the folder you
//!   stand in. A folder holding a `.sweepkeep` file is never entered. Settings: `~/.sweep/config`.

mod categories;
mod clean;
mod config;
mod fsutil;
mod git;
mod proc;
mod scan;
#[cfg(test)]
mod testing;

use categories::Selection;
use clap::{Args, Parser, Subcommand};
use config::Config;
use scan::{Candidate, Ctx};
use std::fmt::Write as _;
use std::io::{IsTerminal, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::SystemTime;

#[derive(Parser)]
#[command(
    name = "sweep",
    about = "Reclaim disk space: stale build folders, package caches and finished agent worktrees"
)]
struct Cli {
    #[command(subcommand)]
    command: Sub,
}

#[derive(Subcommand)]
enum Sub {
    /// Show what could be removed, and how much space it holds. Removes nothing
    Scan(ScanArgs),
    /// Remove it. Shows the list and asks first, unless --yes
    Clean(CleanArgs),
}

#[derive(Args)]
struct Filter {
    /// Look at this category only (repeat for more): artifacts, derived-data, caches, docker, worktrees, scratch
    #[arg(long = "only", value_name = "CATEGORY")]
    only: Vec<String>,
    /// Look for project folders here instead of the configured roots (repeat for more)
    #[arg(long = "root", value_name = "DIR")]
    roots: Vec<PathBuf>,
    /// Days of inactivity before something counts as stale, for every category. 0 means any
    #[arg(long, value_name = "DAYS")]
    min_age: Option<u64>,
    /// Ignore build and DerivedData folders smaller than this. Default 50
    #[arg(long, value_name = "MB")]
    min_size: Option<u64>,
}

#[derive(Args)]
struct ScanArgs {
    #[command(flatten)]
    filter: Filter,
    /// List every item, not only the largest
    #[arg(long)]
    all: bool,
    /// Say why each kept item is kept
    #[arg(long)]
    show_skipped: bool,
}

#[derive(Args)]
struct CleanArgs {
    #[command(flatten)]
    filter: Filter,
    /// Also remove this category that holds work: worktrees, scratch (repeat for more)
    #[arg(long = "include", value_name = "CATEGORY")]
    include: Vec<String>,
    /// Do not ask first. Needed when there is no terminal
    #[arg(short, long)]
    yes: bool,
    /// Show what would be removed and stop
    #[arg(long)]
    dry_run: bool,
}

fn main() -> ExitCode {
    match run(Cli::parse()) {
        Ok(code) => code,
        Err(message) => {
            eprintln!("sweep: {message}");
            ExitCode::FAILURE
        }
    }
}

/// `~/Sites/x` for a path inside the home folder.
fn tilde(path: &Path, home: &Path) -> String {
    match path.strip_prefix(home) {
        Ok(rest) if rest.as_os_str().is_empty() => "~".into(),
        Ok(rest) => format!("~/{}", rest.display()),
        Err(_) => path.display().to_string(),
    }
}

/// Bytes the way Finder shows them (powers of 1000): `12.3 GB`.
fn human(bytes: u64) -> String {
    let (mut value, mut unit) = (bytes as f64, 0);
    while value >= 1000.0 && unit < 4 {
        value /= 1000.0;
        unit += 1;
    }
    let name = ["B", "KB", "MB", "GB", "TB"][unit];
    match unit {
        0 => format!("{bytes} B"),
        _ if value >= 100.0 => format!("{value:.0} {name}"),
        _ => format!("{value:.1} {name}"),
    }
}

fn plural(n: usize) -> String {
    format!("{n} item{}", if n == 1 { "" } else { "s" })
}

fn name(candidate: &Candidate, home: &Path) -> String {
    candidate
        .label
        .clone()
        .unwrap_or_else(|| tilde(&candidate.path, home))
}

fn line(candidate: &Candidate, home: &Path) -> String {
    let idle = candidate
        .idle_days
        .map_or(String::new(), |d| format!("  idle {d}d"));
    format!(
        "{:>9}  {}{idle}",
        human(candidate.bytes),
        name(candidate, home)
    )
}

/// `(total, free)` bytes of the disk the home folder is on.
fn disk(home: &Path) -> Option<(u64, u64)> {
    let text = proc::output(&["df", "-Pk", &home.display().to_string()]).ok()?;
    let fields: Vec<&str> = text.lines().nth(1)?.split_whitespace().collect();
    Some((
        fields.get(1)?.parse::<u64>().ok()? * 1024,
        fields.get(3)?.parse::<u64>().ok()? * 1024,
    ))
}

/// Applies the options shared by both commands, and loads the config.
fn setup(filter: &Filter) -> Result<(Config, PathBuf), String> {
    let home = config::home()?;
    let mut config = Config::load(&home)?;
    if !filter.roots.is_empty() {
        config.roots = filter.roots.clone();
        config.worktree_roots.clear();
    }
    config.age_override = filter.min_age;
    config.min_size_mb = filter.min_size.unwrap_or(config.min_size_mb);
    Ok((config, home))
}

fn context<'a>(config: &'a Config, home: &Path) -> Result<Ctx<'a>, String> {
    let cwd = std::env::current_dir().map_err(|e| e.to_string())?;
    Ok(Ctx {
        cfg: config,
        home: home.to_path_buf(),
        cwd: cwd.canonicalize().unwrap_or(cwd),
        now: SystemTime::now(),
    })
}

fn run(cli: Cli) -> Result<ExitCode, String> {
    match cli.command {
        Sub::Scan(args) => {
            let (config, home) = setup(&args.filter)?;
            let selection = Selection::new(&args.filter.only, &config.include, false)?;
            let found = scan::run(&context(&config, &home)?, &selection.scanned);
            print!(
                "{}",
                scan_text(&found, &selection, &home, args.all, args.show_skipped)
            );
            Ok(ExitCode::SUCCESS)
        }
        Sub::Clean(args) => clean(args),
    }
}

fn scan_text(
    found: &[Candidate],
    selection: &Selection,
    home: &Path,
    all: bool,
    show_skipped: bool,
) -> String {
    let mut text = String::new();
    if let Some((total, free)) = disk(home) {
        let _ = writeln!(text, "Disk: {} free of {}\n", human(free), human(total));
    }
    let sum = |items: &[&Candidate]| items.iter().map(|c| c.bytes).sum::<u64>();
    let (mut now, mut opt_in) = (0, 0);
    for category in &selection.scanned {
        let (ready, skipped): (Vec<&Candidate>, Vec<&Candidate>) = found
            .iter()
            .filter(|c| c.category == category.id)
            .partition(|c| c.skip.is_none());
        let included = selection.is_included(category.id);
        let note = if included {
            String::new()
        } else {
            format!(
                "  (holds work: `sweep clean --include {}` to remove)",
                category.id
            )
        };
        let _ = writeln!(text, "{}{note}", category.id);
        if ready.is_empty() && skipped.is_empty() {
            let _ = writeln!(text, "  nothing to remove\n");
            continue;
        }
        if !ready.is_empty() {
            let _ = writeln!(text, "  {} in {}", human(sum(&ready)), plural(ready.len()));
            let shown = if all { ready.len() } else { 6.min(ready.len()) };
            for candidate in &ready[..shown] {
                let _ = writeln!(text, "    {}", line(candidate, home));
            }
            if shown < ready.len() {
                let _ = writeln!(
                    text,
                    "    … and {} more (--all lists them)",
                    ready.len() - shown
                );
            }
        }
        if !skipped.is_empty() {
            let hint = if show_skipped {
                ""
            } else {
                " (--show-skipped says why)"
            };
            let _ = writeln!(
                text,
                "  kept: {}, {}{hint}",
                plural(skipped.len()),
                human(sum(&skipped))
            );
            for candidate in skipped.iter().filter(|_| show_skipped) {
                let _ = writeln!(
                    text,
                    "    {}  — {}",
                    line(candidate, home),
                    candidate.skip.as_deref().unwrap_or("")
                );
            }
        }
        text.push('\n');
        if included {
            now += sum(&ready)
        } else {
            opt_in += sum(&ready)
        }
    }
    let _ = writeln!(text, "`sweep clean` would free about {}.", human(now));
    if opt_in > 0 {
        let _ = writeln!(
            text,
            "{} more is in categories that hold work.",
            human(opt_in)
        );
    }
    text
}

fn clean(args: CleanArgs) -> Result<ExitCode, String> {
    let (config, home) = setup(&args.filter)?;
    let mut include = config.include.clone();
    include.extend(args.include);
    let selection = Selection::new(&args.filter.only, &include, true)?;
    let found = scan::run(&context(&config, &home)?, &selection.scanned);
    let ready: Vec<Candidate> = found.into_iter().filter(|c| c.skip.is_none()).collect();
    if ready.is_empty() {
        println!("Nothing to clean.");
        return Ok(ExitCode::SUCCESS);
    }

    for category in &selection.scanned {
        let items: Vec<&Candidate> = ready.iter().filter(|c| c.category == category.id).collect();
        if !items.is_empty() {
            println!(
                "{}: {}, {}",
                category.id,
                plural(items.len()),
                human(items.iter().map(|c| c.bytes).sum())
            );
            items.iter().for_each(|c| println!("  {}", line(c, &home)));
        }
    }
    println!(
        "\n{} to remove, about {}.",
        plural(ready.len()),
        human(ready.iter().map(|c| c.bytes).sum())
    );
    if args.dry_run {
        println!("Dry run: nothing was removed.");
        return Ok(ExitCode::SUCCESS);
    }
    if !args.yes {
        if !std::io::stdin().is_terminal() {
            return Err("there is no terminal to ask on: pass --yes, or --dry-run to look".into());
        }
        print!("Remove these? [y/N] ");
        std::io::stdout().flush().map_err(|e| e.to_string())?;
        let mut answer = String::new();
        std::io::stdin()
            .read_line(&mut answer)
            .map_err(|e| e.to_string())?;
        if !matches!(answer.trim().to_lowercase().as_str(), "y" | "yes") {
            println!("Nothing was removed.");
            return Ok(ExitCode::SUCCESS);
        }
    }

    let (removed, failed) = clean::execute(&ready, &home, &mut |item, result| match result {
        Ok(()) => println!("  removed  {:>9}  {}", human(item.bytes), name(item, &home)),
        Err(why) => println!("  FAILED   {}  {why}", name(item, &home)),
    });
    println!(
        "\nFreed about {} from {}.",
        human(removed.iter().map(|c| c.bytes).sum()),
        plural(removed.len())
    );
    if !failed.is_empty() {
        println!("{} could not be removed.", plural(failed.len()));
    }
    Ok(if failed.is_empty() {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sizes_and_paths_read_naturally() {
        assert_eq!(
            [
                human(0),
                human(999),
                human(1_500),
                human(840_000_000),
                human(12_345_000_000)
            ],
            ["0 B", "999 B", "1.5 KB", "840 MB", "12.3 GB"]
        );
        let home = Path::new("/Users/x");
        assert_eq!(
            [
                tilde(Path::new("/Users/x/Sites/a"), home),
                tilde(home, home),
                tilde(Path::new("/opt/a"), home)
            ],
            ["~/Sites/a", "~", "/opt/a"]
        );
    }

    #[test]
    fn the_scan_report_says_what_clean_would_do_and_what_needs_asking_for() {
        let item = |category, bytes, skip: Option<&str>| Candidate {
            category,
            path: format!("/h/{category}/{bytes}").into(),
            bytes,
            label: None,
            idle_days: Some(40),
            action: scan::Action::Remove,
            skip: skip.map(String::from),
        };
        let found = [
            item("artifacts", 2_000_000, None),
            item("worktrees", 9_000_000, None),
            item("scratch", 1_000, Some("active 2d ago")),
        ];
        let selection = Selection::new(&[], &[], false).unwrap();
        let text = scan_text(&found, &selection, Path::new("/h"), false, true);
        assert!(text.contains("~/artifacts/2000000  idle 40d"), "{text}");
        assert!(
            text.contains("worktrees  (holds work: `sweep clean --include worktrees` to remove)"),
            "{text}"
        );
        assert!(text.contains("— active 2d ago"), "{text}");
        assert!(text.contains("`sweep clean` would free about 2.0 MB.\n9.0 MB more is in categories that hold work."), "{text}");
    }
}
