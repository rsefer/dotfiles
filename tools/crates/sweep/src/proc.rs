//! Finding and running other programs. launchd starts jobs with a bare PATH, so the Homebrew folders are added.

use std::path::PathBuf;
use std::process::{Command, Stdio};

pub fn search_path() -> String {
    let mut path = std::env::var("PATH").unwrap_or_default();
    for extra in ["/opt/homebrew/bin", "/usr/local/bin"] {
        if !path.split(':').any(|p| p == extra) {
            path = format!("{path}:{extra}");
        }
    }
    path
}

pub fn find(program: &str) -> Option<PathBuf> {
    search_path()
        .split(':')
        .map(|dir| PathBuf::from(dir).join(program))
        .find(|candidate| candidate.is_file())
}

/// Runs `program args…` and returns what it printed, or its error text.
pub fn output(args: &[&str]) -> Result<String, String> {
    let (program, rest) = args.split_first().ok_or("no command")?;
    let result = Command::new(program)
        .args(rest)
        .env("PATH", search_path())
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("{program}: {e}"))?;
    if result.status.success() {
        Ok(String::from_utf8_lossy(&result.stdout).into_owned())
    } else {
        Err(format!(
            "{program}: {}",
            error_summary(&String::from_utf8_lossy(&result.stderr))
        ))
    }
}

/// The part of a failed command's stderr worth showing: from the first `Error` line on (brew buries its error under
/// pages of warnings), otherwise the last line. On one line.
fn error_summary(stderr: &str) -> String {
    let lines: Vec<&str> = stderr
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect();
    let start = lines
        .iter()
        .position(|l| l.starts_with("Error"))
        .unwrap_or(lines.len().saturating_sub(1));
    lines[start..].join("; ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_and_errors_come_back() {
        assert!(search_path().contains("/opt/homebrew/bin"));
        assert_eq!(output(&["echo", "hi"]).unwrap(), "hi\n");
        assert!(
            output(&["sh", "-c", "echo bad >&2; exit 3"])
                .unwrap_err()
                .contains("bad")
        );
        assert!(output(&["definitely-not-a-program-sweep"]).is_err());
        let err = output(&[
            "sh",
            "-c",
            "echo 'Warning: noise' >&2; echo 'Error: bad kegs:' >&2; echo ' /a' >&2; exit 1",
        ])
        .unwrap_err();
        assert_eq!(err, "sh: Error: bad kegs:; /a");
        assert_eq!(error_summary("one\ntwo\n"), "two");
    }
}
