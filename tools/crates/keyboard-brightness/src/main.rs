//! keyboard-brightness - change the keyboard backlight.
//!
//!   keyboard-brightness [up]       raise by 10%
//!   keyboard-brightness down       lower by 10%
//!   keyboard-brightness 40         set to 40%  (0.4 works too)
//!
//! Needs https://github.com/rakalex/mac-brightnessctl on PATH.

use std::io::ErrorKind;
use std::process::{self, Command};

use clap::Parser;

const TOOL: &str = "mac-brightnessctl";
const STEP: f64 = 0.1;
const BAR_CELLS: u32 = 10;

#[derive(Parser)]
#[command(
    name = "keyboard-brightness",
    about = "Change the keyboard backlight brightness"
)]
struct Cli {
    /// `up`, `down`, or a level: 0-1 (0.4) or a percentage above 1 (40)
    #[arg(default_value = "up", value_name = "up|down|LEVEL")]
    action: String,
}

enum Action {
    Up,
    Down,
    Set(f64),
}

fn parse_action(text: &str) -> Option<Action> {
    match text {
        "up" => Some(Action::Up),
        "down" => Some(Action::Down),
        _ => {
            // Digits and dots only, as before: no signs, no exponents, no "nan"
            if text.is_empty() || !text.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
                return None;
            }
            let value: f64 = text.parse().ok()?;
            Some(Action::Set(normalize(value)))
        }
    }
}

/// Anything above 1 is read as a percentage; the result is clamped to 0..=1.
fn normalize(value: f64) -> f64 {
    let level = if value > 1.0 { value / 100.0 } else { value };
    level.clamp(0.0, 1.0)
}

/// What mac-brightnessctl is given: two decimals, like `0.40`.
fn format_level(level: f64) -> String {
    format!("{level:.2}")
}

/// `Current brightness: 0.10` -> 0.10
fn parse_current(output: &str) -> Option<f64> {
    output
        .lines()
        .find(|l| l.contains("Current brightness:"))?
        .split_whitespace()
        .nth(2)?
        .parse()
        .ok()
}

/// `Brightness set to: 0.20` -> 0.20
fn parse_set(output: &str) -> Option<f64> {
    output
        .split_once(": ")?
        .1
        .split_whitespace()
        .next()?
        .parse()
        .ok()
}

fn bar(percent: u32) -> String {
    (0..BAR_CELLS)
        .map(|i| if i * 10 < percent { '■' } else { '□' })
        .collect()
}

fn die(message: &str) -> ! {
    eprintln!("keyboard-brightness: {message}");
    process::exit(1);
}

/// Run mac-brightnessctl and return its stdout.
fn brightnessctl(args: &[&str]) -> String {
    let output = Command::new(TOOL)
        .args(args)
        .output()
        .unwrap_or_else(|e| match e.kind() {
            ErrorKind::NotFound => die(&format!("{TOOL} not found in PATH")),
            _ => die(&format!("cannot run {TOOL}: {e}")),
        });
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        die(&format!("{TOOL} failed: {}", stderr.trim()));
    }
    String::from_utf8_lossy(&output.stdout).into_owned()
}

fn main() {
    let cli = Cli::parse();
    let Some(action) = parse_action(&cli.action) else {
        die("usage: keyboard-brightness [up|down|number]");
    };

    let direction = match action {
        Action::Set(level) => {
            // Setting an explicit level just shows the tool's own confirmation
            print!("{}", brightnessctl(&[&format_level(level)]));
            return;
        }
        Action::Up => STEP,
        Action::Down => -STEP,
    };

    let current = parse_current(&brightnessctl(&[]))
        .unwrap_or_else(|| die("unable to read current keyboard brightness"));
    let target = (current + direction).clamp(0.0, 1.0);

    let output = brightnessctl(&[&format_level(target)]);
    let level = parse_set(&output).unwrap_or(target);
    let percent = (level * 100.0).round() as u32;

    println!("🔅 {} 🔆", bar(percent));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_actions() {
        assert!(matches!(parse_action("up"), Some(Action::Up)));
        assert!(matches!(parse_action("down"), Some(Action::Down)));
        for bad in ["", "sideways", "-5", "1e2", "nan", "1.2.3", "50%"] {
            assert!(parse_action(bad).is_none(), "{bad:?} should be rejected");
        }
    }

    #[test]
    fn normalizes_levels() {
        let level = |s: &str| match parse_action(s) {
            Some(Action::Set(l)) => format_level(l),
            _ => panic!("not a level: {s}"),
        };
        assert_eq!(level("0.4"), "0.40");
        assert_eq!(level("40"), "0.40");
        assert_eq!(level("1"), "1.00"); // 1 means full, not 1%
        assert_eq!(level("0"), "0.00");
        assert_eq!(level("250"), "1.00"); // clamped
    }

    #[test]
    fn reads_tool_output() {
        assert_eq!(parse_current("Current brightness: 0.10\n"), Some(0.10));
        assert_eq!(parse_current("nonsense"), None);
        assert_eq!(parse_set("Brightness set to: 0.20\n"), Some(0.20));
    }

    #[test]
    fn draws_the_bar() {
        assert_eq!(bar(0), "□□□□□□□□□□");
        assert_eq!(bar(10), "■□□□□□□□□□");
        assert_eq!(bar(15), "■■□□□□□□□□");
        assert_eq!(bar(100), "■■■■■■■■■■");
    }
}
