//! Metadata engine: ExifTool (bundled, custom or system) for full read/write coverage, with a native
//! Rust EXIF reader as a read-only fallback. Writes are always preceded by a full-file backup.

use crate::{
    config::{Category, MISC_CATEGORY},
    export::display,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{
    collections::HashMap,
    fs,
    io::BufReader,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

// ───────────────────────── locating ExifTool ─────────────────────────

#[derive(Debug, Clone)]
pub struct ExifTool {
    program: PathBuf,
    script: Option<PathBuf>,
    pub source: &'static str,
    pub version: String,
}

fn base_command(program: &Path, script: &Option<PathBuf>) -> Command {
    let mut c = Command::new(program);
    if let Some(s) = script {
        c.arg(s);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c.stdin(Stdio::null());
    c
}

impl ExifTool {
    fn probe(program: PathBuf, script: Option<PathBuf>, source: &'static str) -> Option<ExifTool> {
        let out = base_command(&program, &script).arg("-ver").output().ok()?;
        if !out.status.success() {
            return None;
        }
        let version = String::from_utf8_lossy(&out.stdout).trim().to_string();
        // `-ver` prints a bare version such as "13.69"; anything else is not ExifTool.
        if version.is_empty() || !version.chars().all(|c| c.is_ascii_digit() || c == '.') {
            return None;
        }
        Some(ExifTool {
            program,
            script,
            source,
            version,
        })
    }

    fn command(&self) -> Command {
        base_command(&self.program, &self.script)
    }

    /// Order: user-configured path, bundled copy, then well-known system locations / PATH.
    pub fn locate(custom: &str, resource_dir: Option<&Path>) -> Option<ExifTool> {
        if !custom.is_empty() {
            let p = PathBuf::from(custom);
            if let Some(t) = ExifTool::probe(p.clone(), None, "custom") {
                return Some(t);
            }
            // A custom path may be the Perl script itself.
            if let Some(t) = ExifTool::probe(PathBuf::from("perl"), Some(p), "custom") {
                return Some(t);
            }
        }
        let mut dirs: Vec<PathBuf> = Vec::new();
        if let Some(r) = resource_dir {
            dirs.push(r.join("exiftool"));
            dirs.push(r.join("resources").join("exiftool"));
        }
        dirs.push(
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("resources")
                .join("exiftool"),
        );
        for d in dirs {
            if cfg!(windows) {
                if let Some(t) = ExifTool::probe(d.join("exiftool.exe"), None, "bundled") {
                    return Some(t);
                }
            } else if d.join("exiftool").is_file() {
                if let Some(t) =
                    ExifTool::probe(PathBuf::from("perl"), Some(d.join("exiftool")), "bundled")
                {
                    return Some(t);
                }
            }
        }
        let mut candidates: Vec<PathBuf> = vec!["exiftool".into()];
        if cfg!(target_os = "macos") {
            candidates.extend(
                [
                    "/opt/homebrew/bin/exiftool",
                    "/usr/local/bin/exiftool",
                    "/opt/local/bin/exiftool",
                    "/usr/bin/exiftool",
                ]
                .map(PathBuf::from),
            );
        } else if cfg!(windows) {
            candidates.extend(
                [
                    "C:\\exiftool\\exiftool.exe",
                    "C:\\Program Files\\ExifTool\\exiftool.exe",
                ]
                .map(PathBuf::from),
            );
        } else {
            candidates.extend(
                [
                    "/usr/bin/exiftool",
                    "/usr/local/bin/exiftool",
                    "/bin/exiftool",
                ]
                .map(PathBuf::from),
            );
        }
        candidates
            .into_iter()
            .find_map(|c| ExifTool::probe(c, None, "system"))
    }

    /// Read metadata for many files with as few ExifTool launches as possible. Keyed by input path.
    pub fn read_many(
        &self,
        paths: &[String],
    ) -> Result<HashMap<String, Map<String, Value>>, String> {
        let mut out = HashMap::new();
        for chunk in paths.chunks(200) {
            for p in chunk {
                require_absolute(p)?;
            }
            let o = self
                .command()
                .args(["-json", "-api", "largefilesupport=1"])
                .args(chunk)
                .output()
                .map_err(|e| format!("could not run ExifTool: {e}"))?;
            let items: Vec<Value> = serde_json::from_slice(&o.stdout).map_err(|_| {
                let err = String::from_utf8_lossy(&o.stderr);
                format!("ExifTool returned no metadata. {}", err.trim())
            })?;
            for item in items {
                if let Value::Object(m) = item {
                    if let Some(Value::String(src)) = m.get("SourceFile") {
                        out.insert(src.clone(), m.clone());
                    }
                }
            }
        }
        Ok(out)
    }

    pub fn read(&self, path: &str) -> Result<Map<String, Value>, String> {
        let mut all = self.read_many(&[path.to_string()])?;
        let m = all
            .remove(path)
            .or_else(|| all.into_values().next())
            .ok_or("ExifTool returned no metadata")?;
        if let Some(Value::String(e)) = m.get("Error") {
            if m.len() <= 2 {
                return Err(e.clone());
            }
        }
        Ok(m)
    }

    /// Every tag name ExifTool can write (any group), sorted and de-duplicated. Cached for the process.
    pub fn writable_tags(&self) -> Result<Vec<String>, String> {
        static CACHE: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();
        if let Some(v) = CACHE.get() {
            return Ok(v.clone());
        }
        let o = self
            .command()
            .arg("-listw")
            .output()
            .map_err(|e| format!("could not run ExifTool: {e}"))?;
        let list = parse_tag_list(&String::from_utf8_lossy(&o.stdout));
        if list.is_empty() {
            return Err("ExifTool returned no tag list".into());
        }
        Ok(CACHE.get_or_init(|| list).clone())
    }

    /// Apply edits to one file. Takes a backup first (see [`ensure_backup`]) and returns what to undo with.
    pub fn write(&self, path: &str, changes: &[Change]) -> Result<WriteOutcome, String> {
        require_absolute(path)?;
        if changes.is_empty() {
            return Err("no changes to save".into());
        }
        for c in changes {
            validate_tag(&c.tag)?;
        }
        let before = self.read(path)?;
        let backup = ensure_backup(Path::new(path))?;

        let mut cmd = self.command();
        // The full-file backup above makes ExifTool's own `_original` copy redundant. `-P` keeps the file mtime.
        cmd.args([
            "-overwrite_original",
            "-P",
            "-charset",
            "iptc=UTF8",
            "-api",
            "largefilesupport=1",
        ]);
        // Values go through a UTF-8 argument file: on Windows, command-line arguments are
        // converted to the ANSI code page and non-ASCII text would be replaced by "?".
        let mut argfile = String::new();
        for c in changes {
            for a in tag_args(c) {
                argfile.push_str(&a.replace(['\r', '\n'], " "));
                argfile.push('\n');
            }
        }
        argfile.push_str(&path.replace(['\r', '\n'], " "));
        argfile.push('\n');
        let mut tmp = tempfile::Builder::new()
            .prefix("xceef-args-")
            .suffix(".txt")
            .tempfile()
            .map_err(|e| format!("could not create a temporary file: {e}"))?;
        std::io::Write::write_all(&mut tmp, argfile.as_bytes())
            .map_err(|e| format!("could not write a temporary file: {e}"))?;
        cmd.args(["-charset", "utf8", "-charset", "filename=utf8", "-@"]);
        cmd.arg(tmp.path());
        let o = cmd
            .output()
            .map_err(|e| format!("could not run ExifTool: {e}"))?;
        let text = format!(
            "{}{}",
            String::from_utf8_lossy(&o.stdout),
            String::from_utf8_lossy(&o.stderr)
        );
        let updated = text.contains("1 image files updated");
        let warnings: Vec<String> = text
            .lines()
            .filter(|l| l.contains("Warning") || l.contains("Error"))
            .map(|l| l.trim().to_string())
            .collect();
        if !o.status.success() || !updated {
            if let Some(l) = warnings.iter().find(|l| l.contains("is not defined")) {
                return Err(format!(
                    "{l}. That is not an ExifTool tag name; pick one from the Tag suggestions."
                ));
            }
            let why = if warnings.is_empty() {
                text.trim().to_string()
            } else {
                warnings.join("; ")
            };
            return Err(format!("ExifTool could not write the changes: {why}"));
        }

        let previous = changes
            .iter()
            .map(|c| Change {
                tag: c.tag.clone(),
                value: before
                    .get(base_tag(&c.tag))
                    .filter(|v| !v.is_null())
                    .map(display),
                list: before
                    .get(base_tag(&c.tag))
                    .map(|v| v.is_array())
                    .unwrap_or(c.list),
            })
            .collect();
        Ok(WriteOutcome {
            backup: backup.to_string_lossy().into_owned(),
            previous,
            warnings,
        })
    }
}

/// Parse `exiftool -listw`: header lines ("Writable EXIF tags:") followed by indented, space-separated names.
fn parse_tag_list(text: &str) -> Vec<String> {
    let mut v: Vec<String> = text
        .lines()
        .filter(|l| l.starts_with(' '))
        .flat_map(|l| l.split_whitespace())
        .filter(|t| validate_tag(t).is_ok())
        .map(str::to_string)
        .collect();
    v.sort_unstable_by_key(|t| t.to_lowercase());
    v.dedup();
    v
}

/// `EXIF:Artist` is reported by ExifTool as `Artist`.
fn base_tag(tag: &str) -> &str {
    tag.rsplit(':').next().unwrap_or(tag)
}

fn require_absolute(p: &str) -> Result<(), String> {
    if Path::new(p).is_absolute() {
        Ok(())
    } else {
        Err(format!("path must be absolute: {p}"))
    }
}

// ───────────────────────── editing ─────────────────────────

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Change {
    pub tag: String,
    /// `None` deletes the tag.
    pub value: Option<String>,
    /// List-valued tags (Keywords, Subject…) are written as one assignment per comma-separated item.
    #[serde(default)]
    pub list: bool,
}

#[derive(Serialize, Debug)]
pub struct WriteOutcome {
    pub backup: String,
    pub previous: Vec<Change>,
    pub warnings: Vec<String>,
}

/// Tags that would rename, move or re-stamp the file itself (or are computed by ExifTool) are not editable.
const PROTECTED: &[&str] = &[
    "SourceFile",
    "FileName",
    "Directory",
    "FileSize",
    "FilePermissions",
    "FileModifyDate",
    "FileAccessDate",
    "FileInodeChangeDate",
    "FileCreateDate",
    "FileType",
    "FileTypeExtension",
    "MIMEType",
    "ExifToolVersion",
    "ImageSize",
    "Megapixels",
];
const PROTECTED_GROUPS: &[&str] = &["file", "system", "exiftool", "composite"];

pub fn is_protected(tag: &str) -> bool {
    let mut parts = tag.split(':');
    let first = parts.next().unwrap_or("");
    if tag.contains(':') && PROTECTED_GROUPS.contains(&first.to_ascii_lowercase().as_str()) {
        return true;
    }
    PROTECTED
        .iter()
        .any(|p| p.eq_ignore_ascii_case(base_tag(tag)))
}

/// Only plain tag names (optionally group-prefixed) may reach ExifTool's argument list: no operators, no leading dash.
pub fn validate_tag(tag: &str) -> Result<(), String> {
    let ok = !tag.is_empty()
        && tag.len() <= 96
        && tag
            .chars()
            .next()
            .is_some_and(|c| c.is_ascii_alphanumeric())
        && tag
            .chars()
            .last()
            .is_some_and(|c| c.is_ascii_alphanumeric() || c == '_')
        && tag
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | ':'))
        && !tag.contains("::");
    if !ok {
        return Err(format!("invalid tag name: {tag:?}"));
    }
    if is_protected(tag) {
        return Err(format!(
            "{tag} is a read-only file property and cannot be edited"
        ));
    }
    Ok(())
}

fn tag_args(c: &Change) -> Vec<String> {
    match (&c.value, c.list) {
        (None, _) => vec![format!("-{}=", c.tag)],
        (Some(v), true) => {
            let items: Vec<&str> = v
                .split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .collect();
            if items.is_empty() {
                vec![format!("-{}=", c.tag)]
            } else {
                // The first assignment clears the old list, the rest append.
                let mut a = vec![format!("-{}=", c.tag)];
                a.extend(items.iter().map(|i| format!("-{}={i}", c.tag)));
                a
            }
        }
        (Some(v), false) => vec![format!("-{}={}", c.tag, v.replace('\0', ""))],
    }
}

// ───────────────────────── backup / restore ─────────────────────────

pub fn backup_path(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".Xceef.backup");
    path.with_file_name(name)
}

/// Copy the untouched file next to the original as `<name>.Xceef.backup`. An existing backup is kept as is, so it
/// always holds the pristine original no matter how many saves follow.
pub fn ensure_backup(path: &Path) -> Result<PathBuf, String> {
    let backup = backup_path(path);
    if backup.exists() {
        return Ok(backup);
    }
    let tmp = backup.with_extension("backup.partial");
    fs::copy(path, &tmp).map_err(|e| format!("could not create backup: {e}"))?;
    let (a, b) = (
        fs::metadata(path).map(|m| m.len()),
        fs::metadata(&tmp).map(|m| m.len()),
    );
    if a.is_err() || a.as_ref().ok() != b.as_ref().ok() {
        let _ = fs::remove_file(&tmp);
        return Err("backup verification failed (size mismatch); file left untouched".into());
    }
    fs::rename(&tmp, &backup).map_err(|e| format!("could not finalise backup: {e}"))?;
    Ok(backup)
}

/// Put the backup back over the file (the backup itself is kept).
pub fn restore_backup(path: &Path) -> Result<(), String> {
    let backup = backup_path(path);
    if !backup.is_file() {
        return Err("no backup exists for this file".into());
    }
    let tmp = path.with_extension("restore.partial");
    fs::copy(&backup, &tmp).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

// ───────────────────────── native fallback ─────────────────────────

/// Read-only EXIF via the `kamadak-exif` crate (JPEG, TIFF, HEIF, PNG, WebP). Used when ExifTool is unavailable.
pub fn read_native(path: &Path) -> Result<Map<String, Value>, String> {
    let file = fs::File::open(path).map_err(|e| e.to_string())?;
    let meta = file.metadata().map_err(|e| e.to_string())?;
    let mut m = Map::new();
    m.insert(
        "FileName".into(),
        Value::String(
            path.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
        ),
    );
    m.insert(
        "Directory".into(),
        Value::String(
            path.parent()
                .unwrap_or(Path::new(""))
                .to_string_lossy()
                .into_owned(),
        ),
    );
    m.insert(
        "FileSize".into(),
        Value::String(format!("{} bytes", meta.len())),
    );
    let exif = exif::Reader::new()
        .read_from_container(&mut BufReader::new(file))
        .map_err(|e| format!("no EXIF data could be read natively ({e}); install or bundle ExifTool for full support"))?;
    for f in exif.fields() {
        m.entry(f.tag.to_string())
            .or_insert_with(|| Value::String(f.display_value().with_unit(&exif).to_string()));
    }
    Ok(m)
}

// ───────────────────────── categorising ─────────────────────────

#[derive(Serialize, Debug, PartialEq)]
pub struct Field {
    pub key: String,
    pub value: String,
    pub editable: bool,
    pub list: bool,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Group {
    pub category: String,
    pub fields: Vec<Field>,
}

/// Group tags by category (in category order); unclaimed tags go to "Misc / Warnings". Empty groups are dropped.
pub fn categorize(meta: &Map<String, Value>, categories: &[Category]) -> Vec<Group> {
    let mut index: HashMap<&str, usize> = HashMap::new();
    for (i, c) in categories.iter().enumerate() {
        for f in &c.fields {
            index.entry(f.as_str()).or_insert(i);
        }
    }
    let misc = categories.iter().position(|c| c.name == MISC_CATEGORY);
    let mut groups: Vec<Group> = categories
        .iter()
        .map(|c| Group {
            category: c.name.clone(),
            fields: vec![],
        })
        .collect();
    let mut extra = Group {
        category: MISC_CATEGORY.into(),
        fields: vec![],
    };
    for (k, v) in meta {
        if k == "ExifToolVersion" || k == "SourceFile" {
            continue;
        }
        let text = display(v);
        let field = Field {
            key: k.clone(),
            editable: !is_protected(k)
                && !v.is_object()
                && !text.starts_with("(Binary data")
                && validate_tag(k).is_ok(),
            list: v.is_array(),
            value: text,
        };
        match index.get(k.as_str()).copied().or(misc) {
            Some(i) => groups[i].fields.push(field),
            None => extra.fields.push(field),
        }
    }
    groups.push(extra);
    groups.retain(|g| !g.fields.is_empty());
    groups
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::default_categories;
    use serde_json::json;

    #[test]
    fn tag_list_parsing() {
        let t = "Writable EXIF tags:\n  Artist Make Model\n  Artist Copyright\nWritable XMP tags:\n  Rating\n";
        assert_eq!(
            parse_tag_list(t),
            ["Artist", "Copyright", "Make", "Model", "Rating"]
        );
    }

    #[test]
    fn tag_validation() {
        for ok in [
            "Artist",
            "EXIF:Artist",
            "XMP-dc:Title",
            "Caption-Abstract",
            "By-line",
        ] {
            assert!(validate_tag(ok).is_ok(), "{ok}");
        }
        for bad in [
            "", "-Artist", "Artist=1", "Artist+", "Artist-", "a b", "A::B", "../x", "Artist<", "$x",
        ] {
            assert!(validate_tag(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn file_level_tags_are_protected() {
        for t in [
            "FileName",
            "Directory",
            "File:FileName",
            "System:FileModifyDate",
            "filename",
            "Composite:ImageSize",
            "FileModifyDate",
        ] {
            assert!(validate_tag(t).is_err(), "{t}");
        }
        assert!(validate_tag("Artist").is_ok());
    }

    #[test]
    fn tag_arguments() {
        let c = |v: Option<&str>, list| Change {
            tag: "Keywords".into(),
            value: v.map(Into::into),
            list,
        };
        assert_eq!(tag_args(&c(None, false)), vec!["-Keywords="]);
        assert_eq!(tag_args(&c(Some("a"), false)), vec!["-Keywords=a"]);
        assert_eq!(
            tag_args(&c(Some("a, b ,,c"), true)),
            vec!["-Keywords=", "-Keywords=a", "-Keywords=b", "-Keywords=c"]
        );
        assert_eq!(tag_args(&c(Some(" "), true)), vec!["-Keywords="]);
        // A value that looks like an option or an operator stays inside its own argument.
        assert_eq!(
            tag_args(&c(Some("-overwrite_original"), false)),
            vec!["-Keywords=-overwrite_original"]
        );
    }

    #[test]
    fn categorize_orders_groups_and_routes_unknown_to_misc() {
        let m = json!({"SourceFile": "/x", "Make": "Canon", "ISO": 200, "WeirdTag": "1", "Keywords": ["a", "b"], "FileName": "x.jpg", "Blob": "(Binary data 5 bytes)"});
        let g = categorize(m.as_object().unwrap(), &default_categories());
        let names: Vec<_> = g.iter().map(|g| g.category.as_str()).collect();
        assert_eq!(
            names,
            vec![
                "File System Info",
                "Camera & Device Metadata",
                "Exposure & Capture",
                "Descriptive (IPTC / XMP)",
                MISC_CATEGORY
            ]
        );
        let fname = &g[0].fields[0];
        assert!(!fname.editable, "file name must not be editable");
        let kw = g[3].fields.iter().find(|f| f.key == "Keywords").unwrap();
        assert!(kw.list && kw.editable);
        assert_eq!(kw.value, "a, b");
        let blob = g[4].fields.iter().find(|f| f.key == "Blob").unwrap();
        assert!(!blob.editable);
    }

    #[test]
    fn backup_keeps_first_original() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("a.jpg");
        fs::write(&f, b"original").unwrap();
        let b = ensure_backup(&f).unwrap();
        assert_eq!(b.file_name().unwrap(), "a.jpg.Xceef.backup");
        fs::write(&f, b"edited").unwrap();
        ensure_backup(&f).unwrap();
        assert_eq!(fs::read(&b).unwrap(), b"original");
        restore_backup(&f).unwrap();
        assert_eq!(fs::read(&f).unwrap(), b"original");
        assert!(b.exists());
    }

    #[test]
    fn restore_without_backup_errors() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("a.jpg");
        fs::write(&f, b"x").unwrap();
        assert!(restore_backup(&f).is_err());
    }

    #[test]
    fn relative_paths_rejected() {
        assert!(require_absolute("-evil.jpg").is_err());
        assert!(require_absolute(if cfg!(windows) { "C:\\a.jpg" } else { "/a.jpg" }).is_ok());
    }

    /// End-to-end against a real ExifTool when one is installed; skipped otherwise.
    #[test]
    fn exiftool_round_trip_with_undo() {
        let Some(tool) = ExifTool::locate("", None) else {
            eprintln!("ExifTool not available; skipping");
            return;
        };
        // Smallest valid JPEG.
        const JPEG: &[u8] = &[
            0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, b'J', b'F', b'I', b'F', 0, 1, 1, 0, 0, 1, 0, 1, 0,
            0, 0xFF, 0xDB, 0x00, 0x43, 0, 8, 6, 6, 7, 6, 5, 8, 7, 7, 7, 9, 9, 8, 10, 12, 20, 13,
            12, 11, 11, 12, 25, 18, 19, 15, 20, 29, 26, 31, 30, 29, 26, 28, 28, 32, 36, 46, 39, 32,
            34, 44, 35, 28, 28, 40, 55, 41, 44, 48, 49, 52, 52, 52, 31, 39, 57, 61, 56, 50, 60, 46,
            51, 52, 50, 0xFF, 0xC0, 0x00, 0x0B, 8, 0, 1, 0, 1, 1, 1, 0x11, 0, 0xFF, 0xC4, 0x00,
            0x14, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xFF, 0xC4, 0x00, 0x14,
            0x10, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xFF, 0xDA, 0x00, 0x08, 1, 1,
            0, 0, 0x3F, 0, 0x7F, 0xFF, 0xD9,
        ];
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("t.jpg");
        fs::write(&f, JPEG).unwrap();
        let p = f.to_string_lossy().into_owned();

        let ch = |tag: &str, v: Option<&str>, list| Change {
            tag: tag.into(),
            value: v.map(Into::into),
            list,
        };
        let out = tool
            .write(
                &p,
                &[
                    ch("Artist", Some("Ada Ünïcode"), false),
                    ch("Keywords", Some("one, two"), true),
                ],
            )
            .unwrap();
        assert!(Path::new(&out.backup).exists());
        let m = tool.read(&p).unwrap();
        assert_eq!(m["Artist"], "Ada Ünïcode");
        assert_eq!(m["Keywords"], json!(["one", "two"]));
        assert_eq!(out.previous[0].value, None, "Artist did not exist before");

        // Undo: write the previous values back (None deletes).
        tool.write(&p, &out.previous).unwrap();
        let m = tool.read(&p).unwrap();
        assert!(m.get("Artist").is_none());
        assert!(m.get("Keywords").is_none());

        // Redo: write the saved changes again, then export what is on disk.
        let after = [
            ch("Artist", Some("Ada Ünïcode"), false),
            ch("Keywords", Some("one, two"), true),
        ];
        tool.write(&p, &after).unwrap();
        let m = tool.read(&p).unwrap();
        assert_eq!(m["Artist"], "Ada Ünïcode");
        assert_eq!(m["Keywords"], json!(["one", "two"]));
        let files = vec![(p.clone(), m)];
        for fmt in ["json", "csv", "txt"] {
            let text = crate::export::render(&files, crate::export::Format::parse(fmt).unwrap());
            assert!(text.contains("Ada Ünïcode"), "{fmt} export lacks Artist");
            assert!(text.contains("one"), "{fmt} export lacks Keywords");
        }

        // Read-only file tags are refused before ExifTool runs.
        assert!(tool
            .write(&p, &[ch("FileName", Some("evil.jpg"), false)])
            .is_err());
        assert!(f.exists());

        // Pristine original is still restorable.
        restore_backup(&f).unwrap();
        assert_eq!(fs::read(&f).unwrap(), JPEG);
    }
}
