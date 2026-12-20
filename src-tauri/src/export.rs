//! Export metadata as JSON, CSV, Excel (.xlsx) or plain text.

use crate::config::Category;
use crate::exif::categorize;
use rust_xlsxwriter::{Format as Style, Workbook, Worksheet, XlsxError};
use serde_json::{Map, Value};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Format {
    Json,
    Csv,
    Xlsx,
    Txt,
}

impl Format {
    pub fn parse(s: &str) -> Option<Format> {
        match s.to_ascii_lowercase().as_str() {
            "json" => Some(Format::Json),
            "csv" => Some(Format::Csv),
            "xlsx" => Some(Format::Xlsx),
            "txt" => Some(Format::Txt),
            _ => None,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Format::Json => "JSON",
            Format::Csv => "CSV",
            Format::Xlsx => "Excel",
            Format::Txt => "Text",
        }
    }
    pub fn extension(self) -> &'static str {
        match self {
            Format::Json => "json",
            Format::Csv => "csv",
            Format::Xlsx => "xlsx",
            Format::Txt => "txt",
        }
    }
}

/// Human-readable form of a JSON value as ExifTool reports it.
pub fn display(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::Array(a) if a.iter().all(|x| !x.is_array() && !x.is_object()) => {
            a.iter().map(display).collect::<Vec<_>>().join(", ")
        }
        other => other.to_string(),
    }
}

fn csv_cell(s: &str) -> String {
    // Neutralise spreadsheet formula injection from hostile metadata, then quote per RFC 4180.
    let guarded = if s.starts_with(['=', '@', '\t', '\r']) {
        format!("'{s}")
    } else {
        s.to_string()
    };
    format!("\"{}\"", guarded.replace('"', "\"\""))
}

/// `files` is `(path, metadata)` pairs. One file exports its bare metadata; several are keyed by path.
pub fn render(files: &[(String, Map<String, Value>)], fmt: Format) -> String {
    let single = files.len() == 1;
    match fmt {
        Format::Json => {
            if single {
                serde_json::to_string_pretty(&files[0].1).unwrap_or_default()
            } else {
                let arr: Vec<Value> = files
                    .iter()
                    .map(|(p, m)| {
                        let mut o = Map::new();
                        o.insert("file".into(), Value::String(p.clone()));
                        o.insert("metadata".into(), Value::Object(m.clone()));
                        Value::Object(o)
                    })
                    .collect();
                serde_json::to_string_pretty(&arr).unwrap_or_default()
            }
        }
        Format::Csv => {
            let mut out = String::from(if single {
                "Key,Value\n"
            } else {
                "File,Key,Value\n"
            });
            for (p, m) in files {
                for (k, v) in m {
                    if !single {
                        out.push_str(&csv_cell(p));
                        out.push(',');
                    }
                    out.push_str(&csv_cell(k));
                    out.push(',');
                    out.push_str(&csv_cell(&display(v)));
                    out.push('\n');
                }
            }
            out
        }
        // Excel is binary: see `render_xlsx`.
        Format::Xlsx => String::new(),
        Format::Txt => {
            let mut out = String::new();
            for (p, m) in files {
                if !single {
                    out.push_str(&format!("=== {p} ===\n"));
                }
                for (k, v) in m {
                    out.push_str(&format!("{k}: {}\n", display(v)));
                }
                if !single {
                    out.push('\n');
                }
            }
            out
        }
    }
}

/// Excel limits: 31 characters per sheet name, none of `[]:*?/\`, unique, not empty.
fn sheet_name(raw: &str, used: &mut Vec<String>) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| if "[]:*?/\\".contains(c) { '-' } else { c })
        .collect();
    let base: String = cleaned.trim().trim_matches('\'').chars().take(31).collect();
    let base = if base.is_empty() {
        "Sheet".to_string()
    } else {
        base
    };
    let mut name = base.clone();
    let mut n = 2;
    while used.iter().any(|u| u.eq_ignore_ascii_case(&name)) {
        let suffix = format!(" ({n})");
        name = format!(
            "{}{suffix}",
            base.chars().take(31 - suffix.len()).collect::<String>()
        );
        n += 1;
    }
    used.push(name.clone());
    name
}

/// A cell must stay under Excel's 32,767-character limit.
fn cell(s: &str) -> String {
    s.chars().take(32_000).collect()
}

fn fill(
    ws: &mut Worksheet,
    head: &Style,
    multi: bool,
    rows: &[(&str, &str, &str, &str)],
    with_category: bool,
) -> Result<(), XlsxError> {
    let mut cols: Vec<&str> = Vec::new();
    if multi {
        cols.push("File");
    }
    if with_category {
        cols.push("Category");
    }
    cols.extend(["Key", "Value"]);
    for (c, name) in cols.iter().enumerate() {
        ws.write_string_with_format(0, c as u16, *name, head)?;
    }
    for (r, (file, cat, key, value)) in rows.iter().enumerate() {
        let r = r as u32 + 1;
        let mut c = 0u16;
        let mut put = |ws: &mut Worksheet, text: &str| -> Result<(), XlsxError> {
            ws.write_string(r, c, cell(text))?;
            c += 1;
            Ok(())
        };
        if multi {
            put(ws, file)?;
        }
        if with_category {
            put(ws, cat)?;
        }
        put(ws, key)?;
        put(ws, value)?;
    }
    ws.set_freeze_panes(1, 0)?;
    let first = u16::from(multi) + u16::from(with_category);
    if multi {
        ws.set_column_width(0, 40)?;
    }
    if with_category {
        ws.set_column_width(u16::from(multi), 22)?;
    }
    ws.set_column_width(first, 34)?;
    ws.set_column_width(first + 1, 70)?;
    ws.autofilter(0, 0, rows.len() as u32, first + 1)?;
    Ok(())
}

type Row = (String, String, String, String);

fn as_refs<'a>(rows: &[&'a Row]) -> Vec<(&'a str, &'a str, &'a str, &'a str)> {
    rows.iter()
        .map(|r| (r.0.as_str(), r.1.as_str(), r.2.as_str(), r.3.as_str()))
        .collect()
}

/// One workbook: an "All" sheet with every tag, then one sheet per category.
/// Values are written as text, so metadata can never run as a formula.
pub fn render_xlsx(
    files: &[(String, Map<String, Value>)],
    categories: &[Category],
) -> Result<Vec<u8>, XlsxError> {
    let multi = files.len() > 1;
    let head = Style::new().set_bold();
    // (file, category, key, value) for every tag, in category order per file.
    let mut all: Vec<Row> = Vec::new();
    for (path, meta) in files {
        for g in categorize(meta, categories) {
            for f in g.fields {
                all.push((path.clone(), g.category.clone(), f.key, f.value));
            }
        }
    }

    let mut wb = Workbook::new();
    let mut used = Vec::new();
    let ws = wb.add_worksheet();
    ws.set_name(sheet_name("All", &mut used))?;
    let every: Vec<_> = all.iter().collect();
    fill(ws, &head, multi, &as_refs(&every), true)?;

    let mut order: Vec<&str> = Vec::new();
    for r in &all {
        if !order.contains(&r.1.as_str()) {
            order.push(&r.1);
        }
    }
    for cat in order {
        let rows: Vec<_> = all.iter().filter(|r| r.1 == cat).collect();
        let ws = wb.add_worksheet();
        ws.set_name(sheet_name(cat, &mut used))?;
        fill(ws, &head, multi, &as_refs(&rows), false)?;
    }
    wb.save_to_buffer()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn meta() -> Map<String, Value> {
        json!({"Make": "Canon", "Keywords": ["a", "b"], "Note": "say \"hi\"", "Evil": "=SUM(A1)", "ISO": 100})
            .as_object()
            .unwrap()
            .clone()
    }

    #[test]
    fn json_single_is_bare_object() {
        let out = render(&[("/a.jpg".into(), meta())], Format::Json);
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["Make"], "Canon");
    }

    #[test]
    fn json_multi_is_keyed_by_file() {
        let out = render(
            &[("/a.jpg".into(), meta()), ("/b.jpg".into(), meta())],
            Format::Json,
        );
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v[1]["file"], "/b.jpg");
        assert_eq!(v[0]["metadata"]["ISO"], 100);
    }

    #[test]
    fn csv_quotes_and_defuses_formulas() {
        let out = render(&[("/a.jpg".into(), meta())], Format::Csv);
        assert!(out.starts_with("Key,Value\n"));
        assert!(out.contains("\"Note\",\"say \"\"hi\"\"\""));
        assert!(out.contains("\"Evil\",\"'=SUM(A1)\""));
        assert!(out.contains("\"Keywords\",\"a, b\""));
    }

    #[test]
    fn csv_multi_has_file_column() {
        let out = render(
            &[("/a.jpg".into(), meta()), ("/b.jpg".into(), meta())],
            Format::Csv,
        );
        assert!(out.starts_with("File,Key,Value\n"));
        assert!(out.contains("\"/b.jpg\",\"Make\",\"Canon\""));
    }

    #[test]
    fn txt_format() {
        let out = render(&[("/a.jpg".into(), meta())], Format::Txt);
        assert!(out.contains("Make: Canon\n"));
        assert!(out.contains("ISO: 100\n"));
    }

    #[test]
    fn xlsx_has_all_sheet_and_one_per_category() {
        let cats = crate::config::default_categories();
        let bytes = render_xlsx(&[("/a.jpg".into(), meta())], &cats).unwrap();
        assert_eq!(&bytes[..2], b"PK");
        if let Ok(p) = std::env::var("XCEEF_XLSX_OUT") {
            std::fs::write(p, &bytes).unwrap();
        }
        let mut zip = std::io::Cursor::new(bytes);
        let mut raw = Vec::new();
        std::io::Read::read_to_end(&mut zip, &mut raw).unwrap();
        let text = String::from_utf8_lossy(&raw);
        assert!(text.contains("xl/worksheets/sheet1.xml"));
        assert!(text.contains("xl/worksheets/sheet2.xml"));
    }

    #[test]
    fn sheet_names_are_valid_and_unique() {
        let mut used = Vec::new();
        assert_eq!(sheet_name("Misc / Warnings", &mut used), "Misc - Warnings");
        assert_eq!(
            sheet_name("misc - warnings", &mut used),
            "misc - warnings (2)"
        );
        let long = sheet_name(&"x".repeat(50), &mut used);
        assert_eq!(long.chars().count(), 31);
    }

    #[test]
    fn parse_formats() {
        assert_eq!(Format::parse("XLSX"), Some(Format::Xlsx));
        assert_eq!(Format::parse("CSV"), Some(Format::Csv));
        assert_eq!(Format::parse("xml"), None);
    }
}
