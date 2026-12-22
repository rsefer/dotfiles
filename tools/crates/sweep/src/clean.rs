//! Removing what a scan found, with a last look before each removal.

use crate::scan::{Action, Candidate};
use crate::{git, proc};
use std::fs;
use std::path::Path;

/// Runs each candidate's action and calls `progress` after each. A failure does not stop the others.
/// Returns what was removed and what failed (with why).
pub fn execute(
    items: &[Candidate],
    home: &Path,
    progress: &mut dyn FnMut(&Candidate, &Result<(), String>),
) -> (Vec<Candidate>, Vec<(Candidate, String)>) {
    let (mut removed, mut failed) = (Vec::new(), Vec::new());
    for item in items {
        let result = apply(item, home);
        progress(item, &result);
        match result {
            Ok(()) => removed.push(item.clone()),
            Err(why) => failed.push((item.clone(), why)),
        }
    }
    (removed, failed)
}

fn apply(item: &Candidate, home: &Path) -> Result<(), String> {
    match &item.action {
        Action::Remove => {
            check(&item.path, home)?;
            fs::remove_dir_all(&item.path).map_err(|e| e.to_string())
        }
        Action::RemoveContents => {
            check(&item.path, home)?;
            let mut first_error = None;
            for entry in fs::read_dir(&item.path)
                .map_err(|e| e.to_string())?
                .flatten()
            {
                let path = entry.path();
                let result = if entry.file_type().is_ok_and(|t| t.is_dir()) {
                    fs::remove_dir_all(&path)
                } else {
                    fs::remove_file(&path)
                };
                if let Err(e) = result {
                    first_error.get_or_insert(format!("{}: {e}", path.display()));
                }
            }
            first_error.map_or(Ok(()), Err)
        }
        Action::Worktree { repo } => {
            check(&item.path, home)?;
            git::remove_worktree(repo, &item.path)
        }
        Action::Run(commands) => commands.iter().try_for_each(|command| {
            let args: Vec<&str> = command.iter().map(String::as_str).collect();
            proc::output(&args).map(|_| ())
        }),
    }
}

/// The last look. A folder is removed only if it is still a real folder (not a symlink swapped in since the
/// scan) strictly inside the home folder.
fn check(path: &Path, home: &Path) -> Result<(), String> {
    if !path.is_absolute() || !path.starts_with(home) || path == home {
        return Err("outside the home folder".into());
    }
    match fs::symlink_metadata(path) {
        Ok(meta) if meta.is_dir() => Ok(()),
        Ok(_) => Err("is no longer a folder".into()),
        Err(_) => Err("is already gone".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    fn candidate(path: &Path, action: Action) -> Candidate {
        Candidate {
            category: "artifacts",
            path: path.to_path_buf(),
            bytes: 100,
            label: None,
            idle_days: None,
            action,
            skip: None,
        }
    }

    fn run(items: &[Candidate], home: &Path) -> (Vec<Candidate>, Vec<(Candidate, String)>) {
        execute(items, home, &mut |_, _| {})
    }

    #[test]
    fn folders_are_removed_and_contents_emptied() {
        let home = TempDir::new();
        let gone = home.path().join("p/node_modules");
        let cache = home.path().join("cache");
        fs::create_dir_all(gone.join("a")).unwrap();
        fs::create_dir_all(cache.join("b")).unwrap();
        fs::write(cache.join("b/file"), "x").unwrap();
        fs::write(cache.join("top"), "x").unwrap();
        let (removed, failed) = run(
            &[
                candidate(&gone, Action::Remove),
                candidate(&cache, Action::RemoveContents),
            ],
            home.path(),
        );
        assert_eq!((removed.len(), failed.len()), (2, 0));
        assert!(!gone.exists() && cache.is_dir() && fs::read_dir(&cache).unwrap().next().is_none());
    }

    #[test]
    fn nothing_outside_the_home_folder_or_through_a_symlink_is_touched() {
        let (home, outside) = (TempDir::new(), TempDir::new());
        fs::write(outside.path().join("keep"), "x").unwrap();
        let link = home.path().join("link");
        std::os::unix::fs::symlink(outside.path(), &link).unwrap();
        let items = [
            candidate(outside.path(), Action::Remove),
            candidate(&link, Action::Remove),
            candidate(home.path(), Action::RemoveContents),
            candidate(&home.path().join("missing"), Action::Remove),
        ];
        let (removed, failed) = run(&items, home.path());
        assert_eq!((removed.len(), failed.len()), (0, 4));
        assert!(outside.path().join("keep").exists() && link.exists());
    }

    #[test]
    fn a_failed_command_is_reported_and_the_rest_carry_on() {
        let home = TempDir::new();
        let bad = candidate(
            home.path(),
            Action::Run(vec![vec![
                "sh".into(),
                "-c".into(),
                "echo no >&2; exit 1".into(),
            ]]),
        );
        let good = candidate(home.path(), Action::Run(vec![vec!["true".into()]]));
        let (removed, failed) = run(&[bad, good], home.path());
        assert_eq!((removed.len(), failed.len()), (1, 1));
        assert!(failed[0].1.contains("no"));
    }
}
