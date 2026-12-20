//! File classification, directory listing and recursive scanning.

use crate::config::Settings;
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
};

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Image,
    Video,
    Audio,
    Unknown,
}

pub fn classify(path: &Path, s: &Settings) -> Kind {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return Kind::Unknown;
    };
    let ext = ext.to_ascii_lowercase();
    if s.image_extensions.contains(&ext) {
        Kind::Image
    } else if s.video_extensions.contains(&ext) {
        Kind::Video
    } else if s.audio_extensions.contains(&ext) {
        Kind::Audio
    } else {
        Kind::Unknown
    }
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Entry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub kind: Kind,
}

fn is_hidden(name: &str) -> bool {
    name.starts_with('.')
}

/// Immediate children: folders and supported media only. Folders first, then case-insensitive name order.
pub fn list_dir(dir: &Path, s: &Settings) -> Result<Vec<Entry>, String> {
    let mut out = Vec::new();
    for item in fs::read_dir(dir).map_err(|e| format!("{}: {e}", dir.display()))? {
        let Ok(item) = item else { continue };
        let name = item.file_name().to_string_lossy().into_owned();
        if !s.show_hidden_files && is_hidden(&name) {
            continue;
        }
        let path = item.path();
        // `metadata` follows symlinks, so a link to a folder is browsable but a broken link is skipped.
        let Ok(meta) = fs::metadata(&path) else {
            continue;
        };
        if meta.is_dir() {
            out.push(Entry {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: true,
                kind: Kind::Unknown,
            });
        } else {
            let kind = classify(&path, s);
            if kind != Kind::Unknown {
                out.push(Entry {
                    name,
                    path: path.to_string_lossy().into_owned(),
                    is_dir: false,
                    kind,
                });
            }
        }
    }
    out.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(out)
}

pub const SCAN_LIMIT: usize = 50_000;

/// Every supported media file under `root` (iterative, does not follow symlinked folders).
pub fn scan(root: &Path, s: &Settings) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for item in rd.flatten() {
            let name = item.file_name().to_string_lossy().into_owned();
            if !s.show_hidden_files && is_hidden(&name) {
                continue;
            }
            let Ok(ft) = item.file_type() else { continue };
            let path = item.path();
            if ft.is_dir() {
                stack.push(path);
            } else if ft.is_file() && classify(&path, s) != Kind::Unknown {
                found.push(path);
                if found.len() >= SCAN_LIMIT {
                    return found;
                }
            }
        }
    }
    found.sort();
    found
}

#[derive(Serialize, Debug, Default, PartialEq)]
pub struct Resolved {
    pub files: Vec<String>,
    pub folders: Vec<String>,
}

/// Split dropped / launched paths into supported files and folders; everything else is ignored.
pub fn resolve_paths(paths: &[String], s: &Settings) -> Resolved {
    let mut r = Resolved::default();
    for p in paths {
        let path = Path::new(p);
        match fs::metadata(path) {
            Ok(m) if m.is_dir() => r.folders.push(p.clone()),
            Ok(m) if m.is_file() && classify(path, s) != Kind::Unknown => r.files.push(p.clone()),
            _ => {}
        }
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tree() -> tempfile::TempDir {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir_all(d.path().join("b/sub")).unwrap();
        fs::create_dir_all(d.path().join(".hidden")).unwrap();
        for f in [
            "z.jpg",
            "A.PNG",
            "notes.txt",
            "b/clip.mp4",
            "b/sub/deep.heic",
            ".hidden/x.jpg",
            ".dot.jpg",
        ] {
            fs::write(d.path().join(f), b"x").unwrap();
        }
        d
    }

    #[test]
    fn classifies_by_extension_case_insensitively() {
        let s = Settings::default();
        assert_eq!(classify(Path::new("a.JPG"), &s), Kind::Image);
        assert_eq!(classify(Path::new("a.mov"), &s), Kind::Video);
        assert_eq!(classify(Path::new("a.flac"), &s), Kind::Audio);
        assert_eq!(classify(Path::new("a.txt"), &s), Kind::Unknown);
        assert_eq!(classify(Path::new("noext"), &s), Kind::Unknown);
    }

    #[test]
    fn list_dir_orders_folders_first_and_hides_dotfiles() {
        let d = tree();
        let names: Vec<_> = list_dir(d.path(), &Settings::default())
            .unwrap()
            .into_iter()
            .map(|e| e.name)
            .collect();
        assert_eq!(names, vec!["b", "A.PNG", "z.jpg"]);
        let s = Settings {
            show_hidden_files: true,
            ..Settings::default()
        };
        let names: Vec<_> = list_dir(d.path(), &s)
            .unwrap()
            .into_iter()
            .map(|e| e.name)
            .collect();
        assert_eq!(names, vec![".hidden", "b", ".dot.jpg", "A.PNG", "z.jpg"]);
    }

    #[test]
    fn scan_is_recursive_and_skips_hidden() {
        let d = tree();
        let found = scan(d.path(), &Settings::default());
        assert_eq!(found.len(), 4);
        assert!(found
            .iter()
            .all(|p| !p.to_string_lossy().contains(".hidden")));
    }

    #[test]
    fn resolve_paths_splits_files_and_folders() {
        let d = tree();
        let p = |s: &str| d.path().join(s).to_string_lossy().into_owned();
        let r = resolve_paths(
            &[p("z.jpg"), p("notes.txt"), p("b"), p("missing.jpg")],
            &Settings::default(),
        );
        assert_eq!(r.files, vec![p("z.jpg")]);
        assert_eq!(r.folders, vec![p("b")]);
    }
}
