//! The few git questions sweep asks before it removes anything.

use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};

/// Variables git sets for a hook (and `git rebase -x` and the like) that point git at one particular repo. Left in
/// place they would make every question below be about that repo instead of the one being asked about.
pub const REPO_VARS: [&str; 7] = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_COMMON_DIR",
    "GIT_PREFIX",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
];

fn git(dir: &Path, args: &[&str]) -> Option<Output> {
    let mut command = Command::new("git");
    for var in REPO_VARS {
        command.env_remove(var);
    }
    command
        .arg("-C")
        .arg(dir)
        .args(args)
        .env("GIT_OPTIONAL_LOCKS", "0") // Looking must not write an index.lock into a repo someone is using.
        .stdin(Stdio::null())
        .output()
        .ok()
}

/// Whether git ignores `name` in `project`: `Some(true)` it does (so it cannot be tracked source),
/// `Some(false)` it does not, `None` when `project` is not in a repository.
pub fn is_ignored(project: &Path, name: &str) -> Option<bool> {
    match git(project, &["check-ignore", "-q", "--", name])?
        .status
        .code()
    {
        Some(0) => Some(true),
        Some(1) => Some(false),
        _ => None,
    }
}

/// The git directory of a checkout: `.git` itself, or what a linked worktree's `.git` file points to.
pub fn git_dir(project: &Path) -> Option<PathBuf> {
    let dot_git = project.join(".git");
    if dot_git.is_dir() {
        return Some(dot_git);
    }
    let text = std::fs::read_to_string(&dot_git).ok()?;
    let target = PathBuf::from(text.trim().strip_prefix("gitdir:")?.trim());
    Some(project.join(target)) // `join` keeps an absolute target as it is.
}

/// The main checkout a linked worktree belongs to.
pub fn main_checkout(worktree: &Path) -> Option<PathBuf> {
    let output = git(
        worktree,
        &["rev-parse", "--path-format=absolute", "--git-common-dir"],
    )?;
    let common = PathBuf::from(String::from_utf8_lossy(&output.stdout).trim());
    (output.status.success() && common.file_name()? == ".git")
        .then(|| common.parent().map(Path::to_path_buf))?
}

/// Why this checkout holds work that exists nowhere else, or `None` when all of it is safe to lose: no
/// uncommitted or untracked changes, and every commit reachable from some remote.
pub fn risk(dir: &Path) -> Option<String> {
    match git(dir, &["status", "--porcelain"]) {
        Some(o) if o.status.success() && o.stdout.is_empty() => {}
        Some(o) if o.status.success() => return Some("uncommitted changes".into()),
        _ => return Some("git could not read its status".into()),
    }
    // An unborn branch (no commits) makes this fail, and then there is nothing to lose.
    let o = git(dir, &["rev-list", "--count", "HEAD", "--not", "--remotes"])?;
    let ahead: u64 = String::from_utf8_lossy(&o.stdout)
        .trim()
        .parse()
        .unwrap_or(0);
    (o.status.success() && ahead > 0).then(|| {
        format!(
            "{ahead} commit{} not on any remote",
            if ahead == 1 { "" } else { "s" }
        )
    })
}

/// Folders that hold secrets or certificates, whatever is in them.
const SECRET_DIRS: [&str; 5] = ["certs", "secrets", "keys", "credentials", ".secrets"];

/// Whether an ignored file looks like local settings or a secret that is not regenerated: `.env` (but not
/// `.env.example`), Xcode `*.xcconfig`, keys, certificates, provisioning profiles, `credentials*`, `*.local`.
fn is_local_file(name: &str) -> bool {
    let name = name.to_lowercase();
    if name.starts_with(".env") {
        return !["sample", "example", "template", "dist"]
            .iter()
            .any(|word| name.contains(word));
    }
    [
        ".xcconfig",
        ".pem",
        ".key",
        ".p12",
        ".p8",
        ".pfx",
        ".mobileprovision",
        ".keystore",
        ".jks",
        ".local",
    ]
    .iter()
    .any(|ending| name.ends_with(ending))
        || name.contains(".local.")
        || name.starts_with("credentials")
        || name.starts_with("secrets")
}

/// Whether losing `a` loses nothing: it is a symlink (only the link goes; its target is elsewhere, or listed on its
/// own), or the same file as `b`, or the same folder with the same files in it.
fn same(a: &Path, b: &Path) -> bool {
    if std::fs::symlink_metadata(a).is_ok_and(|m| m.file_type().is_symlink()) {
        return true;
    }
    match (std::fs::symlink_metadata(a), std::fs::symlink_metadata(b)) {
        (Ok(x), Ok(y)) if x.is_dir() && y.is_dir() => {
            let names = |dir: &Path| {
                let mut names: Vec<_> = std::fs::read_dir(dir)
                    .into_iter()
                    .flatten()
                    .flatten()
                    .map(|e| e.file_name())
                    .collect();
                names.sort();
                names
            };
            let list = names(a);
            list == names(b) && list.iter().all(|name| same(&a.join(name), &b.join(name)))
        }
        (Ok(x), Ok(y)) if x.is_file() && y.is_file() => {
            std::fs::read(a).ok() == std::fs::read(b).ok()
        }
        _ => false,
    }
}

/// Git-ignored files in a worktree that git cannot get back, which `git status` does not show: local settings,
/// keys and certificates (see `is_local_file`) with no identical copy at the same path in the main checkout.
pub fn local_only_files(worktree: &Path, main: &Path) -> Vec<String> {
    // `--directory` lists a fully ignored folder (node_modules, build output) as one entry instead of walking it.
    let Some(output) = git(
        worktree,
        &[
            "ls-files",
            "--others",
            "--ignored",
            "--exclude-standard",
            "--directory",
            "-z",
        ],
    ) else {
        return vec!["(git could not list the ignored files)".into()];
    };
    if !output.status.success() {
        return vec!["(git could not list the ignored files)".into()];
    }
    String::from_utf8_lossy(&output.stdout)
        .split('\0')
        .filter(|entry| !entry.is_empty())
        .filter(|entry| {
            let path = entry.trim_end_matches('/');
            let name = path.rsplit('/').next().unwrap_or(path);
            let looks_local = if entry.ends_with('/') {
                SECRET_DIRS.contains(&name)
            } else {
                is_local_file(name)
            };
            looks_local && !same(&worktree.join(path), &main.join(path))
        })
        .map(String::from)
        .collect()
}

/// `git worktree remove`, without `--force`: git itself refuses a dirty or locked worktree.
pub fn remove_worktree(repo: &Path, worktree: &Path) -> Result<(), String> {
    let output = git(
        repo,
        &["worktree", "remove", &worktree.display().to_string()],
    )
    .ok_or("could not run git")?;
    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{TempDir, git as run, pushed_repo};
    use std::fs;

    #[test]
    fn a_pushed_clean_repo_is_safe_and_changes_are_not() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        assert_eq!(risk(&repo), None);
        fs::write(repo.join("new"), "x").unwrap();
        assert_eq!(risk(&repo).as_deref(), Some("uncommitted changes"));
        run(&repo, &["add", "."]);
        run(&repo, &["commit", "-q", "-m", "second"]);
        assert_eq!(risk(&repo).as_deref(), Some("1 commit not on any remote"));
    }

    #[test]
    fn ignored_tracked_and_outside_a_repo_are_told_apart() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        fs::write(repo.join(".gitignore"), "node_modules/\n").unwrap();
        fs::create_dir_all(repo.join("node_modules")).unwrap();
        fs::create_dir_all(repo.join("vendor")).unwrap();
        fs::write(repo.join("vendor/a.php"), "x").unwrap();
        run(&repo, &["add", "."]);
        assert_eq!(is_ignored(&repo, "node_modules"), Some(true));
        assert_eq!(is_ignored(&repo, "vendor"), Some(false));
        let loose = dir.path().join("loose");
        fs::create_dir_all(loose.join("node_modules")).unwrap();
        assert_eq!(is_ignored(&loose, "node_modules"), None);
    }

    #[test]
    fn local_settings_with_no_copy_in_the_main_checkout_are_found() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        fs::write(repo.join(".gitignore"), ".env\n.DS_Store\nbuild/\ncerts/\n").unwrap();
        run(&repo, &["add", "."]);
        run(&repo, &["commit", "-q", "-m", "ignore"]);
        let wt = dir.path().join("wt");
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

        fs::create_dir_all(wt.join("build")).unwrap();
        fs::write(wt.join("build/out"), "x").unwrap();
        fs::write(wt.join(".DS_Store"), "x").unwrap();
        assert!(
            local_only_files(&wt, &repo).is_empty(),
            "build output and .DS_Store are regenerable"
        );

        fs::write(wt.join(".env"), "KEY=1").unwrap();
        assert_eq!(
            local_only_files(&wt, &repo),
            [".env"],
            "a .env that exists only here"
        );
        fs::write(repo.join(".env"), "KEY=1").unwrap();
        assert!(
            local_only_files(&wt, &repo).is_empty(),
            "an identical copy in the main checkout is a duplicate"
        );
        fs::write(wt.join(".env"), "KEY=2").unwrap();
        assert_eq!(
            local_only_files(&wt, &repo),
            [".env"],
            "a different one is not"
        );

        fs::remove_file(wt.join(".env")).unwrap();
        std::os::unix::fs::symlink(repo.join(".env"), wt.join(".env")).unwrap();
        assert!(
            local_only_files(&wt, &repo).is_empty(),
            "a symlink to the main checkout's file loses nothing"
        );
        fs::remove_file(wt.join(".env")).unwrap();
        fs::write(wt.join(".env"), "KEY=2").unwrap();

        fs::create_dir_all(wt.join("certs")).unwrap();
        fs::write(wt.join("certs/a.pem"), "x").unwrap();
        assert_eq!(local_only_files(&wt, &repo), [".env", "certs/"]);
    }

    #[test]
    fn which_names_count_as_local_settings() {
        for name in [
            ".env",
            ".env.local",
            "LocalSigning.xcconfig",
            "server.pem",
            "app.p8",
            "credentials.json",
            "wp-config.local.php",
        ] {
            assert!(is_local_file(name), "{name}");
        }
        for name in [
            ".env.example",
            ".env.sample",
            ".DS_Store",
            "index.js",
            "package-lock.json",
        ] {
            assert!(!is_local_file(name), "{name}");
        }
    }

    #[test]
    fn a_linked_worktree_finds_its_main_checkout_and_goes_away() {
        let dir = TempDir::new();
        let repo = pushed_repo(dir.path(), "r");
        let wt = dir.path().join("wt");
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
        assert_eq!(main_checkout(&wt), Some(repo));
        assert!(git_dir(&wt).is_some());
        remove_worktree(&dir.path().join("r"), &wt).unwrap();
        assert!(!wt.exists());
    }
}
