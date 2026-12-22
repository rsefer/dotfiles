//! The categories sweep knows, and which of them a command touches.
//!
//! *Regenerable* things come back by themselves (a reinstall, a rebuild, a download), so `clean` removes them by
//! default. *Work* things hold what someone made, so `clean` leaves them alone until they are asked for by name.

pub struct Category {
    pub id: &'static str,
    pub work: bool,
    /// Days of inactivity before it is a candidate. `None`: age does not apply.
    pub age: Option<u64>,
}

pub const ALL: &[Category] = &[
    Category {
        id: "artifacts",
        work: false,
        age: Some(30),
    },
    Category {
        id: "derived-data",
        work: false,
        age: Some(14),
    },
    Category {
        id: "caches",
        work: false,
        age: None,
    },
    Category {
        id: "docker",
        work: false,
        age: None,
    },
    Category {
        id: "worktrees",
        work: true,
        age: Some(14),
    },
    Category {
        id: "scratch",
        work: true,
        age: Some(30),
    },
];

pub fn find(id: &str) -> Option<&'static Category> {
    ALL.iter().find(|c| c.id == id)
}

pub fn parse(names: &[String]) -> Result<Vec<&'static Category>, String> {
    names
        .iter()
        .map(|name| {
            find(name).ok_or_else(|| {
                let all: Vec<_> = ALL.iter().map(|c| c.id).collect();
                format!("unknown category `{name}` (choose from {})", all.join(", "))
            })
        })
        .collect()
}

/// What a command looks at. `only` narrows to exactly those categories, named on purpose, so a work category
/// there counts as asked for. Otherwise `scan` looks at everything and `clean` at what is regenerable plus
/// what was `include`d (in the config or with `--include`).
pub struct Selection {
    pub scanned: Vec<&'static Category>,
    included: Vec<&'static str>,
}

impl Selection {
    pub fn new(only: &[String], include: &[String], for_clean: bool) -> Result<Selection, String> {
        let (only, include) = (parse(only)?, parse(include)?);
        let allowed = |c: &Category| !c.work || include.iter().chain(&only).any(|i| i.id == c.id);
        let scanned: Vec<_> = ALL
            .iter()
            .filter(|c| {
                if only.is_empty() {
                    !for_clean || allowed(c)
                } else {
                    only.iter().any(|o| o.id == c.id)
                }
            })
            .collect();
        let included = scanned
            .iter()
            .filter(|c| allowed(c))
            .map(|c| c.id)
            .collect();
        Ok(Selection { scanned, included })
    }

    pub fn is_included(&self, id: &str) -> bool {
        self.included.contains(&id)
    }
}

/// Days a category must sit idle: `--min-age`, else the config, else the default.
pub fn age(category: &str, config: &crate::config::Config) -> u64 {
    config
        .age_override
        .or(config.ages.get(category).copied())
        .or(find(category).and_then(|c| c.age))
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(selection: &Selection) -> Vec<&'static str> {
        selection.scanned.iter().map(|c| c.id).collect()
    }

    #[test]
    fn clean_leaves_work_alone_until_asked() {
        assert_eq!(
            names(&Selection::new(&[], &[], true).unwrap()),
            ["artifacts", "derived-data", "caches", "docker"]
        );
        let with = Selection::new(&[], &["worktrees".into()], true).unwrap();
        assert!(names(&with).contains(&"worktrees") && !names(&with).contains(&"scratch"));
    }

    #[test]
    fn scan_sees_everything_but_marks_what_clean_would_do() {
        let selection = Selection::new(&[], &[], false).unwrap();
        assert_eq!(selection.scanned.len(), ALL.len());
        assert!(selection.is_included("caches") && !selection.is_included("scratch"));
    }

    #[test]
    fn only_names_exactly_what_to_touch_and_a_typo_is_an_error() {
        let selection = Selection::new(&["scratch".into()], &[], true).unwrap();
        assert_eq!(names(&selection), ["scratch"]);
        assert!(selection.is_included("scratch"));
        assert!(
            Selection::new(&["cache".into()], &[], true)
                .err()
                .unwrap()
                .contains("unknown category `cache`")
        );
    }
}
