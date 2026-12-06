//! split-csv - split a CSV into several files of N data rows each.
//!
//!   split-csv FILE [ROWS]          writes Part1.csv, Part2.csv, ... (ROWS defaults to 1000)
//!
//! Every output file starts with the original header. Splitting happens on real
//! CSV records, so a quoted field containing a line break is never cut in half,
//! and the original bytes (quoting, line endings, BOM) are copied through untouched.

use std::fs::{self, File, OpenOptions};
use std::io::{self, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process;

use clap::Parser;

#[derive(Parser)]
#[command(
    name = "split-csv",
    about = "Split a CSV into files of N data rows, repeating the header in each"
)]
struct Cli {
    /// CSV file to split
    file: PathBuf,

    /// Data rows per output file (the header is not counted)
    #[arg(default_value_t = 1000, value_parser = clap::value_parser!(u64).range(1..))]
    rows: u64,

    /// Directory for the output files (created if missing)
    #[arg(short, long, default_value = ".")]
    output_dir: PathBuf,

    /// Output files are named <prefix>1.csv, <prefix>2.csv, ...
    #[arg(short, long, default_value = "Part")]
    prefix: String,

    /// Overwrite output files that already exist
    #[arg(short, long)]
    force: bool,
}

/// Where each output file's data rows live inside the input.
struct Plan {
    /// Bytes [0, header_end) are the header, including any BOM.
    header_end: u64,
    /// Start offset of each part's first row, followed by the end of the file.
    boundaries: Vec<u64>,
    data_rows: u64,
}

fn csv_err(e: csv::Error) -> io::Error {
    io::Error::other(e)
}

/// The csv crate can report a record's start one byte early when the previous
/// line ended in CRLF (it points at the `\n`). A record never begins with a
/// line-break byte (blank lines are skipped), so step forward past any.
fn settle(file: &mut File, mut offset: u64, len: u64) -> io::Result<u64> {
    let mut byte = [0u8; 1];
    while offset < len {
        file.seek(SeekFrom::Start(offset))?;
        file.read_exact(&mut byte)?;
        if byte[0] != b'\n' && byte[0] != b'\r' {
            break;
        }
        offset += 1;
    }
    Ok(offset)
}

/// One pass over the file, recording the byte offset of every `rows`-th record.
fn plan(path: &Path, rows: u64) -> io::Result<Plan> {
    let file = File::open(path)?;
    let len = file.metadata()?.len();
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .from_reader(file);

    let mut record = csv::ByteRecord::new();
    let mut header_end = None;
    let mut boundaries = Vec::new();
    let mut index = 0u64; // records read so far, header included
    let mut data_rows = 0u64;

    while reader.read_byte_record(&mut record).map_err(csv_err)? {
        let start = record.position().map_or(0, |p| p.byte());
        if index > 0 {
            header_end.get_or_insert(start);
            if data_rows.is_multiple_of(rows) {
                boundaries.push(start);
            }
            data_rows += 1;
        }
        index += 1;
    }

    if index == 0 {
        return Err(io::Error::other("file is empty"));
    }
    let Some(header_end) = header_end else {
        return Err(io::Error::other("file has a header but no data rows"));
    };

    let mut probe = File::open(path)?;
    let header_end = settle(&mut probe, header_end, len)?;
    for offset in &mut boundaries {
        *offset = settle(&mut probe, *offset, len)?;
    }
    boundaries.push(len);
    Ok(Plan {
        header_end,
        boundaries,
        data_rows,
    })
}

fn part_path(cli: &Cli, number: usize) -> PathBuf {
    cli.output_dir.join(format!("{}{number}.csv", cli.prefix))
}

fn write_parts(cli: &Cli, plan: &Plan) -> io::Result<()> {
    let mut input = File::open(&cli.file)?;
    let mut header = vec![0u8; plan.header_end as usize];
    input.read_exact(&mut header)?;

    for (i, range) in plan.boundaries.windows(2).enumerate() {
        let path = part_path(cli, i + 1);
        let file = if cli.force {
            File::create(&path)?
        } else {
            OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&path)?
        };
        let mut out = BufWriter::new(file);
        out.write_all(&header)?;
        input.seek(SeekFrom::Start(range[0]))?;
        io::copy(&mut (&mut input).take(range[1] - range[0]), &mut out)?;
        out.flush()?;
    }
    Ok(())
}

fn die(message: &str) -> ! {
    eprintln!("split-csv: {message}");
    process::exit(1);
}

fn main() {
    let cli = Cli::parse();

    let plan = plan(&cli.file, cli.rows)
        .unwrap_or_else(|e| die(&format!("cannot read {}: {e}", cli.file.display())));
    let parts = plan.boundaries.len() - 1;

    // Check every target up front so a collision can't leave a half-written set
    if !cli.force
        && let Some(existing) = (1..=parts).map(|n| part_path(&cli, n)).find(|p| p.exists())
    {
        die(&format!(
            "{} already exists (use --force to overwrite)",
            existing.display()
        ));
    }

    if let Err(e) = fs::create_dir_all(&cli.output_dir).and_then(|()| write_parts(&cli, &plan)) {
        die(&format!("cannot write output: {e}"));
    }

    println!(
        "Split {} data rows into {parts} file{}:",
        plan.data_rows,
        if parts == 1 { "" } else { "s" }
    );
    for n in 1..=parts {
        let rows = if n < parts {
            cli.rows
        } else {
            plan.data_rows - cli.rows * (parts as u64 - 1)
        };
        println!("  {}  {rows} rows", part_path(&cli, n).display());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn split(name: &str, input: &[u8], rows: u64) -> Vec<Vec<u8>> {
        let dir = std::env::temp_dir().join(format!("split-csv-test-{name}-{}", process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("in.csv");
        fs::write(&file, input).unwrap();

        let cli = Cli {
            file,
            rows,
            output_dir: dir.join("out"),
            prefix: "Part".into(),
            force: false,
        };
        let plan = plan(&cli.file, rows).unwrap();
        fs::create_dir_all(&cli.output_dir).unwrap();
        write_parts(&cli, &plan).unwrap();

        let parts = (1..plan.boundaries.len())
            .map(|n| fs::read(part_path(&cli, n)).unwrap())
            .collect();
        fs::remove_dir_all(&dir).unwrap();
        parts
    }

    #[test]
    fn repeats_header_and_splits_evenly() {
        let parts = split("even", b"a,b\n1,x\n2,y\n3,z\n4,w\n", 2);
        assert_eq!(
            parts,
            vec![b"a,b\n1,x\n2,y\n".to_vec(), b"a,b\n3,z\n4,w\n".to_vec()]
        );
    }

    #[test]
    fn keeps_remainder_and_missing_final_newline() {
        let parts = split("rem", b"a,b\n1,x\n2,y\n3,z", 2);
        assert_eq!(
            parts,
            vec![b"a,b\n1,x\n2,y\n".to_vec(), b"a,b\n3,z".to_vec()]
        );
    }

    #[test]
    fn never_splits_inside_a_quoted_newline() {
        let input = b"a,b\r\n1,\"line one\r\nline two\"\r\n2,y\r\n3,z\r\n";
        let parts = split("quoted", input, 1);
        assert_eq!(parts.len(), 3);
        assert_eq!(parts[0], b"a,b\r\n1,\"line one\r\nline two\"\r\n".to_vec());
        assert_eq!(parts[2], b"a,b\r\n3,z\r\n".to_vec());
    }

    #[test]
    fn header_only_and_empty_files_are_errors() {
        let dir = std::env::temp_dir().join(format!("split-csv-test-err-{}", process::id()));
        fs::create_dir_all(&dir).unwrap();
        let f = dir.join("h.csv");
        fs::write(&f, "a,b\n").unwrap();
        assert!(plan(&f, 10).is_err());
        fs::write(&f, "").unwrap();
        assert!(plan(&f, 10).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }
}
