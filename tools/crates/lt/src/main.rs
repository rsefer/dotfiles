//! lt - log time
//!
//! Track time spent on client projects in a CSV file.
//!
//!   lt                       summary of every client
//!   lt s [-i ID]             summary (with the individual entries for one client)
//!   lt v                     every logged entry, grouped by day
//!   lt ct -i ID              total minutes for a client (script friendly)
//!   lt add -i ID -n NAME -t TIME
//!                             log time; TIME is minutes (30, -15) or 30m, 1.5h, 1h30m
//!   lt clear -i ID [-y]      remove all of a client's entries (a backup is kept)
//!   lt o                     open the hours file in a text editor
//!
//! The hours file can be overridden with the LT_HOURS_FILE environment variable.

use std::env;
use std::fs::{self, File, OpenOptions};
use std::io::{self, IsTerminal, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::{self, Command};
use std::sync::OnceLock;

use chrono::{Local, NaiveDate};
use clap::{Parser, Subcommand};

const HEADER: [&str; 5] = ["client id", "client name", "minutes", "timestamp", "date"];

// ---------------------------------------------------------------- output ----

fn use_color() -> bool {
    static COLOR: OnceLock<bool> = OnceLock::new();
    *COLOR.get_or_init(|| io::stdout().is_terminal() && env::var_os("NO_COLOR").is_none())
}

fn style(text: &str, code: &str) -> String {
    if use_color() {
        format!("\x1b[{code}m{text}\x1b[0m")
    } else {
        text.to_string()
    }
}

fn bold(t: &str) -> String {
    style(t, "1")
}
fn dim(t: &str) -> String {
    style(t, "2")
}
fn green(t: &str) -> String {
    style(t, "32")
}

/// println! panics on a closed pipe (`lt v | head`); this just stops caring.
fn out(text: &str) {
    let _ = writeln!(io::stdout(), "{text}");
}

fn warn(message: &str) {
    eprintln!("lt: {message}");
}

fn die(message: &str) -> ! {
    warn(message);
    process::exit(1);
}

// ----------------------------------------------------------------- table ----

enum Row {
    Cells(Vec<String>),
    Rule,
}

struct Column {
    title: &'static str,
    right: bool,
}

const fn left(title: &'static str) -> Column {
    Column {
        title,
        right: false,
    }
}
const fn right(title: &'static str) -> Column {
    Column { title, right: true }
}

fn width(s: &str) -> usize {
    s.chars().count()
}

fn render_table(columns: &[Column], rows: &[Row], footer: Option<Vec<String>>) -> String {
    let mut widths: Vec<usize> = columns.iter().map(|c| width(c.title)).collect();
    let body = rows.iter().filter_map(|r| match r {
        Row::Cells(c) => Some(c),
        Row::Rule => None,
    });
    for cells in body.chain(footer.iter()) {
        for (i, cell) in cells.iter().enumerate() {
            widths[i] = widths[i].max(width(cell));
        }
    }

    let line = |cells: &[String]| -> String {
        let padded: Vec<String> = columns
            .iter()
            .zip(&widths)
            .zip(cells)
            .map(|((col, &w), cell)| {
                let fill = " ".repeat(w - width(cell));
                if col.right {
                    format!("{fill}{cell}")
                } else {
                    format!("{cell}{fill}")
                }
            })
            .collect();
        padded.join("  ").trim_end().to_string()
    };
    let rule = dim(&widths
        .iter()
        .map(|&w| "─".repeat(w))
        .collect::<Vec<_>>()
        .join("  "));

    let titles: Vec<String> = columns.iter().map(|c| c.title.to_string()).collect();
    let mut lines = vec![bold(&line(&titles)), rule.clone()];
    for row in rows {
        lines.push(match row {
            Row::Rule => rule.clone(),
            Row::Cells(cells) => line(cells),
        });
    }
    if let Some(footer) = footer {
        lines.push(rule);
        lines.push(bold(&line(&footer)));
    }
    lines.join("\n")
}

fn format_hours(minutes: i64) -> String {
    format!("{:.2}", minutes as f64 / 60.0)
}

fn format_day(day: NaiveDate) -> String {
    day.format("%Y-%m-%d %a").to_string()
}

fn relative_day(day: NaiveDate) -> String {
    let delta = Local::now()
        .date_naive()
        .signed_duration_since(day)
        .num_days();
    match delta {
        0 => "today".into(),
        1 => "yesterday".into(),
        d if d < 0 => format!("in {} days", -d),
        d if d < 60 => format!("{d} days ago"),
        d if d < 365 => format!("{} months ago", d / 30),
        d => format!("{} year{} ago", d / 365, if d >= 730 { "s" } else { "" }),
    }
}

// ------------------------------------------------------------------ data ----

#[derive(Clone)]
struct Entry {
    id: String,
    name: String,
    minutes: i64,
    time: String,
    date: NaiveDate,
}

struct Client {
    id: String,
    name: String,
    minutes: i64,
    last: NaiveDate,
}

fn hours_file() -> PathBuf {
    match env::var_os("LT_HOURS_FILE") {
        Some(p) if !p.is_empty() => PathBuf::from(p),
        _ => PathBuf::from(env::var_os("HOME").unwrap_or_default()).join("Documents/hours.csv"),
    }
}

fn io_message(e: &io::Error) -> String {
    e.to_string()
}

fn csv_reader(file: File) -> csv::Reader<File> {
    csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .from_reader(file)
}

fn csv_writer<W: Write>(w: W) -> csv::Writer<W> {
    // Matches the CRLF endings the existing file already uses
    csv::WriterBuilder::new()
        .terminator(csv::Terminator::CRLF)
        .flexible(true)
        .from_writer(w)
}

fn is_header(record: &csv::StringRecord) -> bool {
    record
        .get(0)
        .is_some_and(|c| c.trim().eq_ignore_ascii_case(HEADER[0]))
}

fn parse_entry(record: &csv::StringRecord) -> Result<Entry, String> {
    if record.len() < 5 {
        return Err("expected 5 columns".into());
    }
    let minutes = record[2]
        .trim()
        .parse::<i64>()
        .map_err(|e| format!("bad minutes {:?}: {e}", &record[2]))?;
    let date = NaiveDate::parse_from_str(record[4].trim(), "%Y-%m-%d")
        .map_err(|e| format!("bad date {:?}: {e}", &record[4]))?;
    Ok(Entry {
        id: record[0].trim().to_string(),
        name: record[1].trim().to_string(),
        minutes,
        time: record[3].trim().to_string(),
        date,
    })
}

/// Read the hours file, sorted chronologically. Malformed rows are reported
/// on stderr and skipped, never fatal.
fn load_entries(client_id: Option<&str>) -> Vec<Entry> {
    let path = hours_file();
    let file = match File::open(&path) {
        Ok(f) => f,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return vec![],
        Err(e) => die(&format!(
            "cannot read {}: {}",
            path.display(),
            io_message(&e)
        )),
    };

    let mut entries = Vec::new();
    for (index, result) in csv_reader(file).records().enumerate() {
        let record = match result {
            Ok(r) => r,
            Err(e) => {
                warn(&format!(
                    "skipping unreadable row in {}: {e}",
                    path.display()
                ));
                continue;
            }
        };
        let line = record.position().map_or(index + 1, |p| p.line() as usize);
        if record.iter().all(|c| c.trim().is_empty()) || (index == 0 && is_header(&record)) {
            continue;
        }
        match parse_entry(&record) {
            Ok(entry) if client_id.is_none_or(|id| entry.id == id) => entries.push(entry),
            Ok(_) => {}
            Err(e) => warn(&format!("skipping line {line} of {}: {e}", path.display())),
        }
    }
    // Stable sort keeps file order for entries logged in the same second
    entries.sort_by(|a, b| (a.date, &a.time).cmp(&(b.date, &b.time)));
    entries
}

fn group_by_client(entries: &[Entry]) -> Vec<Client> {
    let mut clients: Vec<Client> = Vec::new();
    for e in entries {
        match clients.iter_mut().find(|c| c.id == e.id) {
            Some(c) => {
                if !e.name.is_empty() {
                    c.name = e.name.clone(); // latest non-empty name wins
                }
                c.minutes += e.minutes;
                c.last = c.last.max(e.date);
            }
            None => clients.push(Client {
                id: e.id.clone(),
                name: e.name.clone(),
                minutes: e.minutes,
                last: e.date,
            }),
        }
    }
    clients
}

// -------------------------------------------------------------- commands ----

fn entries_table(entries: &[Entry], single_client: bool) -> String {
    let mut columns = vec![left("date"), left("time")];
    if !single_client {
        columns.extend([left("id"), left("client")]);
    }
    columns.extend([right("minutes"), right("hours")]);

    let mut rows = Vec::new();
    let mut last_day: Option<NaiveDate> = None;
    for e in entries {
        if last_day.is_some_and(|d| d != e.date) {
            rows.push(Row::Rule);
        }
        let day = if last_day == Some(e.date) {
            String::new()
        } else {
            format_day(e.date)
        };
        last_day = Some(e.date);

        let mut cells = vec![day, e.time.clone()];
        if !single_client {
            cells.extend([e.id.clone(), e.name.clone()]);
        }
        cells.extend([e.minutes.to_string(), format_hours(e.minutes)]);
        rows.push(Row::Cells(cells));
    }

    let total: i64 = entries.iter().map(|e| e.minutes).sum();
    let mut footer = vec!["total".to_string(), String::new()];
    if !single_client {
        footer.extend([String::new(), String::new()]);
    }
    footer.extend([total.to_string(), format_hours(total)]);
    render_table(&columns, &rows, Some(footer))
}

fn summary_table(mut clients: Vec<Client>) -> String {
    // Most recently worked on first (stable, so ties keep file order)
    clients.sort_by_key(|c| std::cmp::Reverse(c.last));
    let columns = [
        left("id"),
        left("client"),
        right("hours"),
        left("last tracked"),
    ];
    let rows: Vec<Row> = clients
        .iter()
        .map(|c| {
            Row::Cells(vec![
                c.id.clone(),
                c.name.clone(),
                format_hours(c.minutes),
                format!("{}  ({})", format_day(c.last), relative_day(c.last)),
            ])
        })
        .collect();
    let total: i64 = clients.iter().map(|c| c.minutes).sum();
    let footer = vec![
        String::new(),
        "total".into(),
        format_hours(total),
        String::new(),
    ];
    render_table(&columns, &rows, Some(footer))
}

fn summarize(client_id: Option<&str>, detail: bool) {
    let entries = load_entries(client_id);
    if entries.is_empty() {
        match client_id {
            Some(id) => die(&format!("no entries for client #{id}")),
            None => return out("No time logged yet."),
        }
    }
    out("");
    out(&summary_table(group_by_client(&entries)));
    if detail {
        out("");
        out(&entries_table(&entries, client_id.is_some()));
    }
    out("");
}

fn view_all() {
    let entries = load_entries(None);
    if entries.is_empty() {
        return out("No time logged yet.");
    }
    out("");
    out(&entries_table(&entries, false));
    out("");
}

fn client_time(client_id: &str) {
    out(&load_entries(Some(client_id))
        .iter()
        .map(|e| e.minutes)
        .sum::<i64>()
        .to_string());
}

/// '30', '-15', '30m', '1.5h', '1h30m' -> integer minutes
fn parse_minutes(value: &str) -> Result<i64, String> {
    let err = || format!("cannot understand time {value:?} (try 30, -15, 45m, 1.5h or 1h30m)");
    let text: String = value
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect::<String>()
        .to_lowercase();
    let (negative, rest) = match text.as_bytes().first() {
        Some(b'-') => (true, &text[1..]),
        Some(b'+') => (false, &text[1..]),
        _ => (false, text.as_str()),
    };
    if rest.is_empty() {
        return Err(err());
    }

    let all_digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    let total: f64 = if all_digits(rest) {
        rest.parse::<f64>().map_err(|_| err())?
    } else {
        let (hours, mins) = match rest.split_once('h') {
            Some((h, m)) => (Some(h), m),
            None => (None, rest),
        };
        let mut total = 0.0;
        if let Some(h) = hours {
            let valid = !h.is_empty()
                && h.bytes().all(|b| b.is_ascii_digit() || b == b'.')
                && h.matches('.').count() <= 1;
            if !valid {
                return Err(err());
            }
            total += h.parse::<f64>().map_err(|_| err())? * 60.0;
        }
        if !mins.is_empty() {
            let digits = mins
                .trim_end_matches("ins")
                .trim_end_matches("in")
                .trim_end_matches('m');
            if !all_digits(digits) || !mins.starts_with(digits) || mins.len() == digits.len() {
                return Err(err());
            }
            total += digits.parse::<f64>().map_err(|_| err())?;
        }
        total
    };

    let minutes = total.round() as i64;
    Ok(if negative { -minutes } else { minutes })
}

fn add_row(client_id: &str, client_name: &str, time_value: &str) {
    let (client_id, client_name) = (client_id.trim(), client_name.trim());
    if client_id.is_empty() || client_name.is_empty() {
        die("client id and name cannot be empty");
    }
    if client_id.contains(['\r', '\n']) || client_name.contains(['\r', '\n']) {
        die("client id and name must be a single line");
    }
    let minutes = parse_minutes(time_value).unwrap_or_else(|e| die(&e));
    if minutes == 0 {
        die("time must not be zero");
    }

    let path = hours_file();
    let now = Local::now();
    let write = || -> io::Result<()> {
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            fs::create_dir_all(parent)?;
        }
        let mut file = OpenOptions::new()
            .read(true)
            .append(true)
            .create(true)
            .open(&path)?;
        file.lock()?; // released when the file is dropped

        let size = file.metadata()?.len();
        let mut buffer = Vec::new();
        if size == 0 {
            let mut w = csv_writer(&mut buffer);
            w.write_record(HEADER)?;
            w.flush()?;
        } else {
            // Don't glue the new row onto an unterminated last line
            file.seek(SeekFrom::Start(size - 1))?;
            let mut last = [0u8; 1];
            file.read_exact(&mut last)?;
            if last[0] != b'\n' && last[0] != b'\r' {
                buffer.extend_from_slice(b"\r\n");
            }
        }
        {
            let mut w = csv_writer(&mut buffer);
            w.write_record([
                client_id,
                client_name,
                &minutes.to_string(),
                &now.format("%H:%M:%S").to_string(),
                &now.format("%Y-%m-%d").to_string(),
            ])?;
            w.flush()?;
        }
        // One write call: an append-mode write lands at the end atomically
        file.write_all(&buffer)
    };
    if let Err(e) = write() {
        die(&format!(
            "cannot write {}: {}",
            path.display(),
            io_message(&e)
        ));
    }

    let total: i64 = load_entries(Some(client_id))
        .iter()
        .map(|e| e.minutes)
        .sum();
    let abs = minutes.abs();
    out(&format!(
        "{} {abs} minute{} {} {client_name} {}",
        if minutes > 0 { "Added" } else { "Removed" },
        if abs == 1 { "" } else { "s" },
        if minutes > 0 { "to" } else { "from" },
        dim(&format!("(client total: {} hours)", format_hours(total))),
    ));
}

fn clear_client(client_id: &str, assume_yes: bool) {
    let entries = load_entries(Some(client_id));
    let Some(last) = entries.last() else {
        die(&format!("client #{client_id} not found"))
    };

    out("");
    out(&bold(&format!(
        "Clearing client #{client_id} - {}",
        last.name
    )));
    out("");
    out(&entries_table(&entries, true));
    out("");

    if !assume_yes {
        if !io::stdin().is_terminal() {
            die("refusing to clear without confirmation (pass -y to skip the prompt)");
        }
        print!("Remove these {} entries? [y/N] ", entries.len());
        let _ = io::stdout().flush();
        let mut answer = String::new();
        let _ = io::stdin().read_line(&mut answer);
        if !matches!(answer.trim().to_lowercase().as_str(), "y" | "yes") {
            out("Cancelled.");
            process::exit(1);
        }
    }

    let path = hours_file();
    let fail = |e: io::Error| -> ! {
        die(&format!(
            "cannot update {}: {}",
            path.display(),
            io_message(&e)
        ))
    };

    // Work on raw rows so every unrelated line is preserved exactly as it was
    let mut kept: Vec<csv::StringRecord> = Vec::new();
    let file = File::open(&path).unwrap_or_else(|e| fail(e));
    for (index, result) in csv_reader(file).records().enumerate() {
        let record = result.unwrap_or_else(|e| fail(e.into()));
        if record.iter().all(|c| c.trim().is_empty()) {
            continue;
        }
        let header_row = index == 0 && is_header(&record);
        if header_row || record.get(0).map(str::trim) != Some(client_id) {
            kept.push(record);
        }
    }
    if !kept.first().is_some_and(is_header) {
        kept.insert(0, csv::StringRecord::from(HEADER.to_vec()));
    }

    let backup = backup_path(&path);
    fs::copy(&path, &backup).unwrap_or_else(|e| fail(e));

    // Write a temp file and rename it into place so a crash can't truncate the log
    let tmp = path.with_file_name(format!(".hours-{}.tmp", process::id()));
    let result = (|| -> io::Result<()> {
        let mut w = csv_writer(File::create(&tmp)?);
        for record in &kept {
            w.write_record(record)?;
        }
        w.flush()?;
        drop(w);
        fs::set_permissions(&tmp, fs::metadata(&path)?.permissions())?;
        fs::rename(&tmp, &path)
    })();
    if let Err(e) = result {
        let _ = fs::remove_file(&tmp);
        fail(e);
    }

    let n = entries.len();
    out(&format!(
        "{}{}",
        green(&format!(
            "Removed {n} {}.",
            if n == 1 { "entry" } else { "entries" }
        )),
        dim(&format!(" Backup: {}", backup.display())),
    ));
}

fn backup_path(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".bak");
    path.with_file_name(name)
}

fn open_file() {
    let path = hours_file();
    if !path.exists() {
        die(&format!(
            "{} does not exist yet (log some time with \"lt add\")",
            path.display()
        ));
    }
    if let Err(e) = Command::new("open").arg("-e").arg(&path).status() {
        die(&format!("cannot run open: {e}"));
    }
}

// ------------------------------------------------------------------ main ----

#[derive(Parser)]
#[command(name = "lt", about = "Log time", disable_help_subcommand = true)]
struct Cli {
    #[command(subcommand)]
    command: Option<Cmd>,
}

#[derive(Subcommand)]
enum Cmd {
    /// open the hours file
    #[command(name = "o")]
    Open,
    /// view every entry
    #[command(name = "v")]
    View,
    /// summarize (add -i for one client's entries)
    #[command(name = "s")]
    Summarize {
        /// client id
        #[arg(short, long)]
        id: Option<String>,
    },
    /// total minutes for a client
    #[command(name = "ct")]
    ClientTime {
        /// client id
        #[arg(short, long)]
        id: String,
    },
    /// add time
    Add {
        /// client id
        #[arg(short, long)]
        id: String,
        /// client name
        #[arg(short, long)]
        name: String,
        /// time: minutes (30, -15) or 45m, 1.5h, 1h30m
        #[arg(short, long, allow_hyphen_values = true)]
        time: String,
    },
    /// clear a client's entries
    Clear {
        /// client id
        #[arg(short, long)]
        id: String,
        /// skip the confirmation prompt
        #[arg(short, long)]
        yes: bool,
    },
}

fn main() {
    match Cli::parse().command {
        Some(Cmd::Open) => open_file(),
        Some(Cmd::View) => view_all(),
        Some(Cmd::Summarize { id }) => summarize(id.as_deref(), id.is_some()),
        Some(Cmd::ClientTime { id }) => client_time(&id),
        Some(Cmd::Add { id, name, time }) => add_row(&id, &name, &time),
        Some(Cmd::Clear { id, yes }) => clear_client(&id, yes),
        None => summarize(None, false),
    }
}
