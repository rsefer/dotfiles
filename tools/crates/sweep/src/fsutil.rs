//! Sizing folders, and doing work on several threads.

use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::SystemTime;

/// The space a folder takes on disk, and the newest modification time inside it.
#[derive(Default, Clone, Copy)]
pub struct Stats {
    pub bytes: u64,
    pub newest: Option<SystemTime>,
}

/// Walks `path` without following symlinks. Counts allocated blocks (what `du` reports) and a hard-linked
/// file once.
pub fn stats(path: &Path) -> Stats {
    let mut stats = Stats::default();
    let mut seen = HashSet::new();
    if let Ok(meta) = fs::symlink_metadata(path) {
        add(&mut stats, &mut seen, &meta);
        if meta.is_dir() {
            walk(path, &mut stats, &mut seen);
        }
    }
    stats
}

fn walk(dir: &Path, stats: &mut Stats, seen: &mut HashSet<(u64, u64)>) {
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let Ok(meta) = entry.metadata() else { continue }; // Does not follow symlinks.
        add(stats, seen, &meta);
        if meta.is_dir() {
            walk(&entry.path(), stats, seen);
        }
    }
}

fn add(stats: &mut Stats, seen: &mut HashSet<(u64, u64)>, meta: &fs::Metadata) {
    if let Ok(modified) = meta.modified() {
        stats.newest = Some(stats.newest.map_or(modified, |n| n.max(modified)));
    }
    if meta.is_file() && meta.nlink() > 1 && !seen.insert((meta.dev(), meta.ino())) {
        return;
    }
    stats.bytes += meta.blocks() * 512;
}

/// Runs `work` on every item across the machine's cores; results come back in the order of `items`.
pub fn par_map<T: Sync, R: Send>(items: &[T], work: impl Fn(&T) -> R + Sync) -> Vec<R> {
    let threads = thread::available_parallelism()
        .map_or(4, |n| n.get())
        .min(items.len())
        .max(1);
    let next = AtomicUsize::new(0);
    let results = Mutex::new(Vec::with_capacity(items.len()));
    thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| {
                loop {
                    let index = next.fetch_add(1, Ordering::SeqCst);
                    let Some(item) = items.get(index) else { break };
                    let result = work(item);
                    results.lock().unwrap().push((index, result));
                }
            });
        }
    });
    let mut results = results.into_inner().unwrap();
    results.sort_by_key(|(index, _)| *index);
    results.into_iter().map(|(_, result)| result).collect()
}

/// The sub-folders of `dir` (real folders, not symlinks), sorted.
pub fn child_dirs(dir: &Path) -> Vec<PathBuf> {
    let mut found: Vec<_> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
        .map(|e| e.path())
        .collect();
    found.sort();
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn a_folder_is_sized_and_hard_links_count_once() {
        let dir = TempDir::new();
        let big = dir.path().join("big");
        fs::write(&big, vec![1u8; 200_000]).unwrap();
        let alone = stats(dir.path());
        assert!(alone.bytes >= 200_000 && alone.newest.is_some());
        fs::hard_link(&big, dir.path().join("twin")).unwrap();
        std::os::unix::fs::symlink(&big, dir.path().join("link")).unwrap();
        assert!(stats(dir.path()).bytes < alone.bytes + 100_000);
    }

    #[test]
    fn par_map_keeps_the_order() {
        let items: Vec<u32> = (0..50).collect();
        assert_eq!(
            par_map(&items, |n| n * 2),
            (0..50).map(|n| n * 2).collect::<Vec<_>>()
        );
        assert!(par_map(&Vec::<u32>::new(), |n| *n).is_empty());
    }
}
