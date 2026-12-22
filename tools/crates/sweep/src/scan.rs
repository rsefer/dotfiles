//! Finding what could be removed. Every category produces `Candidate`s; `run` gathers them.

use crate::categories::{self, Category};
use crate::config::Config;
use crate::fsutil::{Stats, child_dirs, par_map, stats};
use crate::{git, proc};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

/// How many folders deep to look for projects under each root.
const MAX_DEPTH: usize = 6;
/// Where an agent makes worktrees inside a project: Claude Code's, and the usual `.worktrees`.
const IN_PROJECT_WORKTREES: [&str; 2] = [".claude/worktrees", ".worktrees"];
const CACHES: [&str; 5] = [
    ".npm/_cacache",
    ".cargo/registry/cache",
    ".cargo/registry/src",
    "Library/Caches/pip",
    "Library/Caches/Yarn",
];

/// A build folder sweep may remove: only beside one of `markers` (the project it belongs to), only when git
/// ignores it, and only when one of `needs` (if any) exists to rebuild it from.
struct Rule {
    dir: &'static str,
    markers: &'static [&'static str],
    needs: &'static [&'static str],
}

const RULES: &[Rule] = &[
    Rule {
        dir: "node_modules",
        markers: &["package.json"],
        needs: &[
            "package-lock.json",
            "npm-shrinkwrap.json",
            "yarn.lock",
            "pnpm-lock.yaml",
            "bun.lock",
            "bun.lockb",
        ],
    },
    Rule {
        dir: "target",
        markers: &["Cargo.toml"],
        needs: &[],
    },
    Rule {
        dir: "vendor",
        markers: &["composer.json"],
        needs: &["composer.lock"],
    },
    Rule {
        dir: ".next",
        markers: &["package.json"],
        needs: &[],
    },
    Rule {
        dir: ".venv",
        markers: &["pyproject.toml", "requirements.txt", "Pipfile", "setup.py"],
        needs: &[],
    },
    Rule {
        dir: ".build",
        markers: &["Package.swift"],
        needs: &[],
    },
    Rule {
        dir: "Pods",
        markers: &["Podfile"],
        needs: &["Podfile.lock"],
    },
];

/// What removing a candidate does.
#[derive(Clone, Debug, PartialEq)]
pub enum Action {
    /// Delete the folder.
    Remove,
    /// Delete what is inside the folder and keep the folder.
    RemoveContents,
    /// `git worktree remove`, run in the main checkout.
    Worktree { repo: PathBuf },
    /// Run these commands, one after the other.
    Run(Vec<Vec<String>>),
}

#[derive(Clone, Debug)]
pub struct Candidate {
    pub category: &'static str,
    pub path: PathBuf,
    pub bytes: u64,
    /// What to show instead of the path, for things that are not a folder.
    pub label: Option<String>,
    /// Days since anything changed, when that matters for the category.
    pub idle_days: Option<u64>,
    pub action: Action,
    /// Why sweep will not touch it. `None`: it will.
    pub skip: Option<String>,
}

impl Candidate {
    fn new(category: &'static str, path: PathBuf, bytes: u64, action: Action) -> Candidate {
        Candidate {
            category,
            path,
            bytes,
            label: None,
            idle_days: None,
            action,
            skip: None,
        }
    }
}

pub struct Ctx<'a> {
    pub cfg: &'a Config,
    pub home: PathBuf,
    pub cwd: PathBuf,
    pub now: SystemTime,
}

impl Ctx<'_> {
    fn age(&self, category: &str) -> u64 {
        categories::age(category, self.cfg)
    }

    fn min_bytes(&self) -> u64 {
        self.cfg.min_size_mb * 1_000_000
    }

    fn idle(&self, then: Option<SystemTime>) -> u64 {
        then.and_then(|t| self.now.duration_since(t).ok())
            .map_or(0, |d| d.as_secs() / 86_400)
    }
}

pub fn run(ctx: &Ctx, categories: &[&Category]) -> Vec<Candidate> {
    let mut all = Vec::new();
    for category in categories {
        all.extend(match category.id {
            "artifacts" => artifacts(ctx),
            "derived-data" => derived_data(ctx),
            "caches" => caches(ctx),
            "docker" => docker(ctx),
            "worktrees" => worktrees(ctx),
            _ => scratch(ctx),
        });
    }
    finish(ctx, all)
}

/// Last guards that apply to everything: never the folder you are standing in, and nothing twice.
fn finish(ctx: &Ctx, mut all: Vec<Candidate>) -> Vec<Candidate> {
    let removes_folder =
        |c: &Candidate| matches!(c.action, Action::Remove | Action::Worktree { .. });
    for candidate in &mut all {
        if candidate.skip.is_none()
            && removes_folder(candidate)
            && ctx.cwd.starts_with(&candidate.path)
        {
            candidate.skip = Some("your current folder is inside it".into());
        }
    }
    // A removable folder that holds another candidate (a worktree with a stale node_modules) covers it.
    let covering: Vec<PathBuf> = all
        .iter()
        .filter(|c| c.skip.is_none() && removes_folder(c))
        .map(|c| c.path.clone())
        .collect();
    all.retain(|c| {
        !covering
            .iter()
            .any(|outer| c.path != *outer && c.path.starts_with(outer))
    });
    all.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.path.cmp(&b.path)));
    all
}

// artifacts -------------------------------------------------------------------------------------------------

fn artifacts(ctx: &Ctx) -> Vec<Candidate> {
    let mut roots: Vec<_> = ctx
        .cfg
        .roots
        .iter()
        .chain(&ctx.cfg.worktree_roots)
        .filter(|r| r.is_dir())
        .collect();
    roots.sort();
    roots.dedup();
    let mut found = Vec::new();
    for root in roots {
        find_artifacts(root, 0, ctx, &mut found);
    }
    found.sort();
    found.dedup();
    par_map(&found, |(dir, rule)| artifact(ctx, &RULES[*rule], dir))
        .into_iter()
        .flatten()
        .collect()
}

/// Build folders under `dir`. It does not go into a build folder, a hidden folder, a folder holding a
/// `.sweepkeep` file, or anything excluded in the config.
fn find_artifacts(dir: &Path, depth: usize, ctx: &Ctx, found: &mut Vec<(PathBuf, usize)>) {
    if depth > MAX_DEPTH || ctx.cfg.is_excluded(dir) || dir.join(".sweepkeep").exists() {
        return;
    }
    for child in child_dirs(dir) {
        let name = child
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        if let Some(rule) = RULES.iter().position(|r| r.dir == name) {
            if RULES[rule].markers.iter().any(|m| dir.join(m).exists())
                && !ctx.cfg.is_excluded(&child)
            {
                found.push((child, rule));
            }
        } else if !name.starts_with('.') {
            find_artifacts(&child, depth + 1, ctx, found);
        }
    }
}

/// When anything last happened in the project that owns a build folder: its manifest and lockfile, and git's
/// own bookkeeping (a checkout, a commit, a fetch).
fn project_activity(project: &Path, rule: &Rule) -> Option<SystemTime> {
    let mut files: Vec<PathBuf> = rule
        .markers
        .iter()
        .chain(rule.needs)
        .map(|name| project.join(name))
        .collect();
    if let Some(git_dir) = git::git_dir(project) {
        files.extend(["HEAD", "index", "FETCH_HEAD", "logs/HEAD"].map(|name| git_dir.join(name)));
    }
    files
        .iter()
        .filter_map(|f| fs::metadata(f).and_then(|m| m.modified()).ok())
        .max()
        .or_else(|| fs::metadata(project).and_then(|m| m.modified()).ok())
}

fn artifact(ctx: &Ctx, rule: &Rule, dir: &Path) -> Option<Candidate> {
    let project = dir.parent()?;
    let idle = ctx.idle(project_activity(project, rule));
    if idle < ctx.age("artifacts") {
        return None; // In use. Not worth listing.
    }
    let skip = if !rule.needs.is_empty() && !rule.needs.iter().any(|n| project.join(n).exists()) {
        Some(format!("no {} to rebuild it from", rule.needs.join(" or ")))
    } else {
        match git::is_ignored(project, rule.dir) {
            Some(true) => None,
            Some(false) => Some("git does not ignore it (it may be tracked)".to_string()),
            None => Some("not in a git repository".to_string()),
        }
    };
    let bytes = stats(dir).bytes;
    if bytes < ctx.min_bytes() {
        return None;
    }
    let mut candidate = Candidate::new("artifacts", dir.to_path_buf(), bytes, Action::Remove);
    (candidate.idle_days, candidate.skip) = (Some(idle), skip);
    Some(candidate)
}

// derived data and caches -----------------------------------------------------------------------------------

fn derived_data(ctx: &Ctx) -> Vec<Candidate> {
    let folders = child_dirs(&ctx.home.join("Library/Developer/Xcode/DerivedData"));
    par_map(&folders, |folder| {
        let stats = stats(folder);
        let idle = ctx.idle(stats.newest);
        if idle < ctx.age("derived-data") || stats.bytes < ctx.min_bytes() {
            return None;
        }
        let mut candidate =
            Candidate::new("derived-data", folder.clone(), stats.bytes, Action::Remove);
        candidate.idle_days = Some(idle);
        Some(candidate)
    })
    .into_iter()
    .flatten()
    .collect()
}

fn caches(ctx: &Ctx) -> Vec<Candidate> {
    let mut caches: Vec<(PathBuf, Action)> = CACHES
        .iter()
        .map(|p| (ctx.home.join(p), Action::RemoveContents))
        .collect();
    if proc::find("brew").is_some() {
        caches.push((
            ctx.home.join("Library/Caches/Homebrew"),
            Action::Run(vec![vec!["brew".into(), "cleanup".into(), "-s".into()]]),
        ));
    }
    caches.retain(|(path, _)| path.is_dir() && !ctx.cfg.is_excluded(path));
    par_map(&caches, |(path, action)| {
        let bytes = stats(path).bytes;
        // A freshly emptied folder still takes a few blocks.
        (bytes > 64_000).then(|| {
            let mut candidate = Candidate::new("caches", path.clone(), bytes, action.clone());
            if matches!(action, Action::Run(_)) {
                candidate.label = Some(format!(
                    "{} (brew cleanup -s)",
                    crate::tilde(path, &ctx.home)
                ));
            }
            candidate
        })
    })
    .into_iter()
    .flatten()
    .collect()
}

/// Docker's build cache and dangling images, as `docker` reports them (`1.5GB`, `12.3kB`).
fn docker(ctx: &Ctx) -> Vec<Candidate> {
    if proc::find("docker").is_none()
        || proc::output(&["docker", "info", "--format", "{{.ServerVersion}}"]).is_err()
    {
        return Vec::new(); // Not installed, or not running.
    }
    let size = |text: &str| -> u64 {
        let text = text.trim();
        let split = text
            .find(|c: char| !(c.is_ascii_digit() || c == '.'))
            .unwrap_or(text.len());
        let number: f64 = text[..split].parse().unwrap_or(0.0);
        let factor = match text[split..]
            .split_whitespace()
            .next()
            .map(str::to_ascii_lowercase)
            .as_deref()
        {
            Some("kb") => 1e3,
            Some("mb") => 1e6,
            Some("gb") => 1e9,
            Some("tb") => 1e12,
            _ => 1.0,
        };
        (number * factor) as u64
    };
    let cache: u64 = proc::output(&[
        "docker",
        "system",
        "df",
        "--format",
        "{{.Type}}|{{.Reclaimable}}",
    ])
    .unwrap_or_default()
    .lines()
    .filter_map(|line| line.split_once('|'))
    .filter(|(kind, _)| kind.trim() == "Build Cache")
    .map(|(_, reclaimable)| size(reclaimable))
    .sum();
    let dangling: u64 = proc::output(&[
        "docker",
        "image",
        "ls",
        "-f",
        "dangling=true",
        "--format",
        "{{.Size}}",
    ])
    .unwrap_or_default()
    .lines()
    .map(size)
    .sum();
    if cache + dangling == 0 {
        return Vec::new();
    }
    let commands = vec![
        vec![
            "docker".into(),
            "builder".into(),
            "prune".into(),
            "-f".into(),
        ],
        vec!["docker".into(), "image".into(), "prune".into(), "-f".into()],
    ];
    let mut candidate = Candidate::new(
        "docker",
        ctx.home.clone(),
        cache + dangling,
        Action::Run(commands),
    );
    candidate.label = Some("Docker build cache and dangling images".into());
    vec![candidate]
}

// worktrees and scratch -------------------------------------------------------------------------------------

fn is_worktree(path: &Path) -> bool {
    path.join(".git").is_file() // A linked worktree has a `.git` file; a main checkout has a folder.
}

/// `root/<repo>/<worktree>` (T3 Code, Paseo, Cursor, Conductor), `root/<id>/<repo>` (Codex) or `root/<worktree>`.
fn in_roots(roots: &[PathBuf]) -> Vec<PathBuf> {
    let mut found = Vec::new();
    for first in roots.iter().flat_map(|root| child_dirs(root)) {
        if is_worktree(&first) {
            found.push(first);
        } else {
            found.extend(child_dirs(&first).into_iter().filter(|p| is_worktree(p)));
        }
    }
    found
}

/// Worktrees inside their project (Claude Code's `.claude/worktrees/<name>`), found by looking in every project
/// under the roots. It does not go into hidden folders, build folders or another worktree.
fn in_projects(dir: &Path, depth: usize, ctx: &Ctx, found: &mut Vec<PathBuf>) {
    if depth > MAX_DEPTH || ctx.cfg.is_excluded(dir) || is_worktree(dir) {
        return;
    }
    for relative in IN_PROJECT_WORKTREES {
        found.extend(
            child_dirs(&dir.join(relative))
                .into_iter()
                .filter(|p| is_worktree(p)),
        );
    }
    for child in child_dirs(dir) {
        let name = child
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        if !name.starts_with('.') && !RULES.iter().any(|r| r.dir == name) {
            in_projects(&child, depth + 1, ctx, found);
        }
    }
}

fn worktrees(ctx: &Ctx) -> Vec<Candidate> {
    let mut all = in_roots(&ctx.cfg.worktree_roots);
    for root in ctx.cfg.roots.iter().filter(|r| r.is_dir()) {
        in_projects(root, 0, ctx, &mut all);
    }
    all.retain(|p| !ctx.cfg.is_excluded(p) && !p.join(".sweepkeep").exists());
    all.sort();
    all.dedup();
    par_map(&all, |worktree| {
        let Stats { bytes, newest } = stats(worktree);
        let idle = ctx.idle(newest);
        let mut candidate = Candidate::new("worktrees", worktree.clone(), bytes, Action::Remove);
        candidate.idle_days = Some(idle);
        candidate.skip = if idle < ctx.age("worktrees") {
            Some(format!("active {idle}d ago"))
        } else if let Some(risk) = git::risk(worktree) {
            Some(risk)
        } else if let Some(repo) = git::main_checkout(worktree) {
            let local = git::local_only_files(worktree, &repo);
            if local.is_empty() {
                candidate.action = Action::Worktree { repo };
                None
            } else {
                Some(format!(
                    "it holds local files that exist nowhere else: {}",
                    local.join(", ")
                ))
            }
        } else {
            Some("its main checkout was not found".into())
        };
        candidate
    })
}

/// Git repositories inside `dir`, looked for three levels down and never inside a build folder.
fn repos_in(dir: &Path, depth: usize, found: &mut Vec<PathBuf>) {
    if dir.join(".git").exists() {
        found.push(dir.to_path_buf());
    } else if depth > 0 {
        for child in child_dirs(dir)
            .into_iter()
            .filter(|c| !RULES.iter().any(|r| c.ends_with(r.dir)))
        {
            repos_in(&child, depth - 1, found);
        }
    }
}

fn scratch(ctx: &Ctx) -> Vec<Candidate> {
    let folders: Vec<_> = ctx
        .cfg
        .scratch_roots
        .iter()
        .flat_map(|root| child_dirs(root))
        .filter(|p| !ctx.cfg.is_excluded(p) && !p.join(".sweepkeep").exists())
        .collect();
    par_map(&folders, |folder| {
        let Stats { bytes, newest } = stats(folder);
        let idle = ctx.idle(newest);
        let mut candidate = Candidate::new("scratch", folder.clone(), bytes, Action::Remove);
        candidate.idle_days = Some(idle);
        candidate.skip = if idle < ctx.age("scratch") {
            Some(format!("active {idle}d ago"))
        } else {
            let mut repos = Vec::new();
            repos_in(folder, 3, &mut repos);
            repos.iter().find_map(|repo| {
                git::risk(repo).map(|risk| {
                    format!(
                        "its repository {}: {risk}",
                        repo.strip_prefix(folder).unwrap_or(repo).display()
                    )
                })
            })
        };
        candidate
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{TempDir, age, git as run, pushed_repo};

    fn config(home: &Path, text: &str) -> Config {
        Config::parse(text, home).unwrap()
    }

    fn ctx<'a>(cfg: &'a Config, home: &Path, cwd: &str) -> Ctx<'a> {
        Ctx {
            cfg,
            home: home.to_path_buf(),
            cwd: cwd.into(),
            now: SystemTime::now(),
        }
    }

    /// A repo with a manifest, a lockfile and an ignored `node_modules`, all `days` old.
    fn project(root: &Path, name: &str, days: u64) -> PathBuf {
        let repo = pushed_repo(root, name);
        for (file, text) in [
            ("package.json", "{}"),
            ("package-lock.json", "{}"),
            (".gitignore", "node_modules/\n"),
        ] {
            fs::write(repo.join(file), text).unwrap();
        }
        run(&repo, &["add", "."]);
        run(&repo, &["commit", "-q", "-m", "deps"]);
        fs::create_dir_all(repo.join("node_modules")).unwrap();
        fs::write(repo.join("node_modules/big"), vec![1u8; 50_000]).unwrap();
        for file in [
            "package.json",
            "package-lock.json",
            ".git/HEAD",
            ".git/index",
            ".git/logs/HEAD",
        ] {
            age(&repo.join(file), days);
        }
        repo
    }

    fn artifacts_in(root: &Path, extra: &str) -> Vec<Candidate> {
        let cfg = config(
            root,
            &format!("root {}\nmin_size_mb 0\n{extra}", root.display()),
        );
        artifacts(&ctx(&cfg, root, "/"))
    }

    #[test]
    fn a_stale_ignored_build_folder_is_a_candidate_and_an_active_one_is_not() {
        let dir = TempDir::new();
        let stale = project(dir.path(), "stale", 90);
        project(dir.path(), "active", 1);
        let found = artifacts_in(dir.path(), "");
        assert_eq!(
            found.iter().map(|c| c.path.clone()).collect::<Vec<_>>(),
            [stale.join("node_modules")]
        );
        assert_eq!(found[0].skip, None);
        assert!(found[0].idle_days.unwrap() >= 89);
    }

    #[test]
    fn tracked_loose_and_lockfile_less_folders_are_reported_but_never_removable() {
        let dir = TempDir::new();
        let tracked = project(dir.path(), "tracked", 90);
        fs::write(tracked.join(".gitignore"), "").unwrap(); // no longer ignored
        age(&tracked.join(".gitignore"), 90);
        let nolock = project(dir.path(), "nolock", 90);
        fs::remove_file(nolock.join("package-lock.json")).unwrap();
        let loose = dir.path().join("loose");
        fs::create_dir_all(loose.join("node_modules")).unwrap();
        fs::write(loose.join("node_modules/big"), vec![1u8; 50_000]).unwrap();
        for file in ["package.json", "package-lock.json"] {
            fs::write(loose.join(file), "{}").unwrap();
            age(&loose.join(file), 90);
        }
        let found = artifacts_in(dir.path(), "");
        let reasons: Vec<String> = found.iter().map(|c| c.skip.clone().unwrap()).collect();
        assert_eq!(found.len(), 3, "{reasons:?}");
        for wanted in [
            "does not ignore",
            "to rebuild it from",
            "not in a git repository",
        ] {
            assert!(reasons.iter().any(|r| r.contains(wanted)), "{wanted}");
        }
    }

    #[test]
    fn small_folders_sweepkeep_exclusions_and_missing_manifests_are_left_out() {
        let dir = TempDir::new();
        let repo = project(dir.path(), "p", 90);
        let cfg = config(dir.path(), &format!("root {}\n", dir.path().display()));
        assert!(
            artifacts(&ctx(&cfg, dir.path(), "/")).is_empty(),
            "under the 50 MB floor"
        );
        assert!(
            artifacts_in(dir.path(), &format!("exclude {}\n", repo.display())).is_empty(),
            "excluded"
        );
        fs::write(repo.join(".sweepkeep"), "").unwrap();
        assert!(artifacts_in(dir.path(), "").is_empty(), ".sweepkeep");
        fs::remove_file(repo.join(".sweepkeep")).unwrap();
        fs::remove_file(repo.join("package.json")).unwrap();
        assert!(
            artifacts_in(dir.path(), "").is_empty(),
            "a node_modules with no package.json is not ours"
        );
    }

    fn worktree_scan(home: &Path, text: &str) -> Vec<Candidate> {
        let cfg = config(home, &format!("age worktrees 0\n{text}"));
        worktrees(&ctx(&cfg, home, "/"))
    }

    #[test]
    fn a_clean_pushed_worktree_may_go_and_a_dirty_or_unpushed_one_may_not() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        let base = dir.path().join("trees/r");
        fs::create_dir_all(&base).unwrap();
        for name in ["clean", "dirty", "ahead"] {
            run(
                &repo,
                &[
                    "worktree",
                    "add",
                    "-q",
                    "-b",
                    name,
                    &base.join(name).display().to_string(),
                ],
            );
        }
        fs::write(base.join("dirty/new"), "x").unwrap();
        fs::write(base.join("ahead/new"), "x").unwrap();
        run(&base.join("ahead"), &["add", "."]);
        run(&base.join("ahead"), &["commit", "-q", "-m", "local only"]);

        let found = worktree_scan(
            dir.path(),
            &format!(
                "worktree_root {}/trees\nroot /nowhere\n",
                dir.path().display()
            ),
        );
        let by_name = |n: &str| found.iter().find(|c| c.path.ends_with(n)).unwrap();
        assert_eq!(by_name("clean").skip, None);
        assert!(matches!(by_name("clean").action, Action::Worktree { .. }));
        assert_eq!(
            by_name("dirty").skip.as_deref(),
            Some("uncommitted changes")
        );
        assert_eq!(
            by_name("ahead").skip.as_deref(),
            Some("1 commit not on any remote")
        );
    }

    #[test]
    fn a_pushed_worktree_with_a_local_only_env_file_is_kept() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        fs::write(repo.join(".gitignore"), ".env\n").unwrap();
        run(&repo, &["add", "."]);
        run(&repo, &["commit", "-q", "-m", "ignore"]);
        run(&repo, &["push", "-q", "origin", "main"]);
        let base = dir.path().join("trees/r");
        fs::create_dir_all(&base).unwrap();
        for name in ["plain", "secret"] {
            run(
                &repo,
                &[
                    "worktree",
                    "add",
                    "-q",
                    "-b",
                    name,
                    &base.join(name).display().to_string(),
                ],
            );
        }
        fs::write(base.join("secret/.env"), "TOKEN=1").unwrap();
        let found = worktree_scan(
            dir.path(),
            &format!(
                "worktree_root {}/trees\nroot /nowhere\n",
                dir.path().display()
            ),
        );
        let by_name = |n: &str| found.iter().find(|c| c.path.ends_with(n)).unwrap();
        assert_eq!(by_name("plain").skip, None);
        assert_eq!(
            by_name("secret").skip.as_deref(),
            Some("it holds local files that exist nowhere else: .env")
        );
    }

    #[test]
    fn worktrees_inside_a_project_are_found_and_a_recent_one_is_kept() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        let wt = repo.join(".claude/worktrees/feature");
        fs::create_dir_all(wt.parent().unwrap()).unwrap();
        run(
            &repo,
            &[
                "worktree",
                "add",
                "-q",
                "-b",
                "feature",
                &wt.display().to_string(),
            ],
        );
        let text = format!("root {}\nworktree_root /nowhere\n", dir.path().display());
        let found = worktree_scan(dir.path(), &text);
        assert_eq!(
            (found.len(), found[0].path.clone(), found[0].skip.clone()),
            (1, wt, None)
        );

        let cfg = config(dir.path(), &format!("age worktrees 14\n{text}"));
        let found = worktrees(&ctx(&cfg, dir.path(), "/"));
        assert!(found[0].skip.as_deref().unwrap().starts_with("active"));
    }

    #[test]
    fn plain_old_scratch_folders_go_and_unpushed_work_stays() {
        let dir = TempDir::new();
        let scratch_dir = dir.path().join("scratch");
        fs::create_dir_all(scratch_dir.join("plain")).unwrap();
        fs::write(scratch_dir.join("plain/notes.txt"), "x").unwrap();
        pushed_repo(&scratch_dir, "pushed");
        let risky = pushed_repo(&scratch_dir, "risky");
        fs::write(risky.join("wip"), "x").unwrap();
        run(&risky, &["add", "."]);
        run(&risky, &["commit", "-q", "-m", "wip"]);

        let cfg = config(
            dir.path(),
            &format!("age scratch 0\nscratch_root {}\n", scratch_dir.display()),
        );
        let found = scratch(&ctx(&cfg, dir.path(), "/"));
        let by_name = |n: &str| found.iter().find(|c| c.path.ends_with(n)).unwrap();
        assert_eq!(
            (
                by_name("plain").skip.clone(),
                by_name("pushed").skip.clone()
            ),
            (None, None)
        );
        assert!(
            by_name("risky")
                .skip
                .as_deref()
                .unwrap()
                .contains("1 commit not on any remote")
        );
    }

    #[test]
    fn the_folder_you_stand_in_is_never_removed_and_a_removed_folder_covers_what_is_inside() {
        let dir = TempDir::new();
        let cfg = config(dir.path(), "");
        let mut kept = Candidate::new("worktrees", "/h/w/kept".into(), 5, Action::Remove);
        kept.skip = Some("uncommitted changes".into());
        let all = vec![
            Candidate::new("scratch", "/h/s/a".into(), 10, Action::Remove),
            Candidate::new("scratch", "/h/s/b".into(), 20, Action::Remove),
            Candidate::new("worktrees", "/h/w/gone".into(), 100, Action::Remove),
            Candidate::new(
                "artifacts",
                "/h/w/gone/node_modules".into(),
                40,
                Action::Remove,
            ),
            kept,
            Candidate::new(
                "artifacts",
                "/h/w/kept/node_modules".into(),
                30,
                Action::Remove,
            ),
        ];
        let done = finish(&ctx(&cfg, dir.path(), "/h/s/a/deep"), all);
        let paths: Vec<_> = done.iter().map(|c| c.path.display().to_string()).collect();
        assert_eq!(
            paths,
            [
                "/h/w/gone",
                "/h/w/kept/node_modules",
                "/h/s/b",
                "/h/s/a",
                "/h/w/kept"
            ]
        );
        assert!(
            done.iter()
                .find(|c| c.path.ends_with("a"))
                .unwrap()
                .skip
                .is_some()
        );
    }
}
