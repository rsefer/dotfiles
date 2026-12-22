//! `~/.sweep/config`: one setting per line. Blank lines and lines starting with `#` are ignored. Every setting
//! is optional, and a line that sweep does not understand is an error, not something it quietly skips.
//!
//! ```text
//! root ~/Sites               # where projects live (repeat). Replaces the defaults.
//! root ~/local
//! worktree_root ~/.t3/worktrees   # where agents keep worktrees (repeat). Replaces the defaults.
//! scratch_root ~/.t3/scratch      # where agents keep scratch folders (repeat). Replaces the default.
//! exclude ~/Sites/archive    # never entered (repeat)
//! include worktrees          # a work category `clean` may also remove (repeat)
//! age worktrees 7            # days idle before something is stale, for one category
//! min_size_mb 50             # ignore build and DerivedData folders smaller than this
//! ```

use crate::categories;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub struct Config {
    /// Where project folders live. Searched for build folders and for agent worktrees inside a project.
    pub roots: Vec<PathBuf>,
    /// Where agents keep worktrees: `<root>/<repo>/<name>` or `<root>/<name>`.
    pub worktree_roots: Vec<PathBuf>,
    pub scratch_roots: Vec<PathBuf>,
    pub include: Vec<String>,
    pub exclude: Vec<PathBuf>,
    pub ages: HashMap<String, u64>,
    /// `--min-age`: one age for every category.
    pub age_override: Option<u64>,
    pub min_size_mb: u64,
}

pub fn home() -> Result<PathBuf, String> {
    match std::env::var_os("HOME") {
        Some(home) if !home.is_empty() => Ok(PathBuf::from(home)),
        _ => Err("HOME is not set".into()),
    }
}

fn path(text: &str, home: &Path, line: usize) -> Result<PathBuf, String> {
    if text == "~" {
        Ok(home.to_path_buf())
    } else if let Some(rest) = text.strip_prefix("~/") {
        Ok(home.join(rest))
    } else if text.starts_with('/') {
        Ok(PathBuf::from(text))
    } else {
        Err(format!("line {line}: `{text}` must start with ~/ or /"))
    }
}

impl Config {
    /// `~/.sweep/config`, or the defaults when there is none.
    pub fn load(home: &Path) -> Result<Config, String> {
        let file = home.join(".sweep/config");
        match std::fs::read_to_string(&file) {
            Ok(text) => Config::parse(&text, home).map_err(|e| format!("{}: {e}", file.display())),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Config::parse("", home),
            Err(e) => Err(format!("{}: {e}", file.display())),
        }
    }

    pub fn parse(text: &str, home: &Path) -> Result<Config, String> {
        let (mut roots, mut worktree_roots, mut scratch_roots) = (vec![], vec![], vec![]);
        let mut config = Config {
            roots: vec![],
            worktree_roots: vec![],
            scratch_roots: vec![],
            include: vec![],
            exclude: vec![],
            ages: HashMap::new(),
            age_override: None,
            min_size_mb: 50,
        };
        for (index, line) in text.lines().enumerate() {
            let (number, line) = (index + 1, line.trim());
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let (key, value) = line
                .split_once(char::is_whitespace)
                .map_or((line, ""), |(k, v)| (k, v.trim()));
            let value = value.split(" #").next().unwrap_or("").trim(); // A trailing ` # note`.
            if value.is_empty() {
                return Err(format!("line {number}: `{key}` needs a value"));
            }
            match key {
                "root" => roots.push(path(value, home, number)?),
                "worktree_root" => worktree_roots.push(path(value, home, number)?),
                "scratch_root" => scratch_roots.push(path(value, home, number)?),
                "exclude" => config.exclude.push(path(value, home, number)?),
                "include" => {
                    categories::parse(&[value.to_string()])
                        .map_err(|e| format!("line {number}: {e}"))?;
                    config.include.push(value.to_string());
                }
                "age" => {
                    let (category, days) =
                        value.split_once(char::is_whitespace).unwrap_or((value, ""));
                    categories::parse(&[category.to_string()])
                        .map_err(|e| format!("line {number}: {e}"))?;
                    let days = days.trim().parse().map_err(|_| {
                        format!("line {number}: `age {category}` needs a number of days")
                    })?;
                    config.ages.insert(category.to_string(), days);
                }
                "min_size_mb" => {
                    config.min_size_mb = value
                        .parse()
                        .map_err(|_| format!("line {number}: `min_size_mb` needs a number"))?
                }
                _ => return Err(format!("line {number}: unknown setting `{key}`")),
            }
        }
        let list = |given: Vec<PathBuf>, defaults: &[&str]| {
            if given.is_empty() {
                defaults.iter().map(|d| home.join(d)).collect()
            } else {
                given
            }
        };
        config.roots = list(roots, &["Sites", "Developer", "Projects", "Code", "src"]);
        config.worktree_roots = list(
            worktree_roots,
            &[
                ".t3/worktrees",
                ".paseo/worktrees",
                ".codex/worktrees",
                ".cursor/worktrees",
                "conductor/workspaces",
            ],
        );
        config.scratch_roots = list(scratch_roots, &[".t3/scratch"]);
        Ok(config)
    }

    pub fn is_excluded(&self, path: &Path) -> bool {
        self.exclude.iter().any(|e| path.starts_with(e))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOME: &str = "/Users/x";

    fn parse(text: &str) -> Result<Config, String> {
        Config::parse(text, Path::new(HOME))
    }

    #[test]
    fn no_settings_means_the_defaults() {
        let config = parse("").unwrap();
        assert_eq!(config.roots[0], Path::new("/Users/x/Sites"));
        assert!(
            config
                .worktree_roots
                .contains(&PathBuf::from("/Users/x/.codex/worktrees"))
        );
        assert_eq!((config.min_size_mb, config.include.len()), (50, 0));
    }

    #[test]
    fn settings_replace_defaults_and_comments_are_ignored() {
        let config = parse("# mine\n\nroot ~/work\nroot /srv/code # more\nexclude ~/work/old\ninclude worktrees\nage worktrees 7\nmin_size_mb 5\n").unwrap();
        assert_eq!(
            config.roots,
            [PathBuf::from("/Users/x/work"), PathBuf::from("/srv/code")]
        );
        assert!(config.is_excluded(Path::new("/Users/x/work/old/a/node_modules")));
        assert!(!config.is_excluded(Path::new("/Users/x/work/new")));
        assert_eq!(
            (config.include, config.ages["worktrees"], config.min_size_mb),
            (vec!["worktrees".to_string()], 7, 5)
        );
    }

    #[test]
    fn a_line_it_does_not_understand_is_an_error() {
        for (text, wanted) in [
            ("colour blue", "line 1: unknown setting `colour`"),
            ("include worktree", "unknown category `worktree`"),
            ("root work", "must start with ~/ or /"),
            ("age caches soon", "needs a number of days"),
            ("min_size_mb", "needs a value"),
        ] {
            assert!(parse(text).err().unwrap().contains(wanted), "{text}");
        }
    }
}
