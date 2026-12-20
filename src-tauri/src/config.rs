//! Persistent settings (replaces electron-store / nedb). One JSON file in the app config dir.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Category {
    pub name: String,
    pub fields: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// `"system"` follows the OS appearance, otherwise one of [`THEMES`].
    pub theme: String,
    /// Custom ExifTool executable/script; empty means "use the bundled copy, then the system one".
    pub exiftool_path: String,
    pub image_extensions: Vec<String>,
    pub video_extensions: Vec<String>,
    pub audio_extensions: Vec<String>,
    /// Display order is the vector order.
    pub categories: Vec<Category>,
    pub show_hidden_files: bool,
    /// Menu-bar / tray mode: closing the window hides it instead of quitting.
    pub tray_mode: bool,
    pub check_updates_on_launch: bool,
    /// Allow the webview inspector (right-click > Inspect, toggle from View menu).
    pub dev_tools: bool,
}

pub const THEMES: &[(&str, &str, bool)] = &[
    ("light", "Light", false),
    ("dark", "Dark", true),
    ("classic-blue", "Classic Blue", true),
    ("tech-neon", "Tech Neon", true),
    ("elegant-purple", "Elegant Purple", true),
    ("warm-intelligence", "Warm Intelligence", false),
    ("ocean", "Ocean", true),
    ("forest", "Forest", true),
    ("sunset", "Sunset", false),
    ("rose-quartz", "Rose Quartz", false),
    ("graphite", "Graphite", true),
    ("nord", "Nord", true),
];

pub fn is_valid_theme(id: &str) -> bool {
    id == "system" || THEMES.iter().any(|(t, _, _)| *t == id)
}

fn exts(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

fn cat(name: &str, fields: &[&str]) -> Category {
    Category {
        name: name.into(),
        fields: exts(fields),
    }
}

pub fn default_categories() -> Vec<Category> {
    vec![
        cat(
            "File System Info",
            &[
                "SourceFile",
                "FileName",
                "Directory",
                "FileSize",
                "FilePermissions",
                "FileModifyDate",
                "FileAccessDate",
                "FileInodeChangeDate",
                "FileCreateDate",
            ],
        ),
        cat(
            "File & Container Format",
            &[
                "FileType",
                "FileTypeExtension",
                "MIMEType",
                "MajorBrand",
                "MinorVersion",
                "CompatibleBrands",
                "ExifByteOrder",
            ],
        ),
        cat(
            "Image Properties",
            &[
                "ImageWidth",
                "ImageHeight",
                "ImageSize",
                "Megapixels",
                "Orientation",
                "XResolution",
                "YResolution",
                "ResolutionUnit",
                "ColorSpace",
                "BitsPerSample",
                "Compression",
                "YCbCrSubSampling",
                "EncodingProcess",
                "ColorComponents",
            ],
        ),
        cat(
            "Camera & Device Metadata",
            &[
                "Make",
                "Model",
                "LensModel",
                "LensMake",
                "LensInfo",
                "LensID",
                "Software",
                "SerialNumber",
                "BodySerialNumber",
                "OriginalFilePath",
                "Category",
                "HighlightMarkers",
            ],
        ),
        cat(
            "Exposure & Capture",
            &[
                "ExposureTime",
                "FNumber",
                "ISO",
                "ExposureProgram",
                "ExposureCompensation",
                "MeteringMode",
                "Flash",
                "FocalLength",
                "FocalLengthIn35mmFormat",
                "WhiteBalance",
                "ShutterSpeedValue",
                "ApertureValue",
                "BrightnessValue",
                "ExposureMode",
                "SceneCaptureType",
                "SensitivityType",
                "DigitalZoomRatio",
            ],
        ),
        cat(
            "Creation & Modification Dates",
            &[
                "DateTimeOriginal",
                "CreateDate",
                "ModifyDate",
                "TrackCreateDate",
                "TrackModifyDate",
                "MediaCreateDate",
                "MediaModifyDate",
                "OffsetTime",
                "OffsetTimeOriginal",
                "SubSecTimeOriginal",
            ],
        ),
        cat(
            "GPS & Location",
            &[
                "GPSLatitude",
                "GPSLongitude",
                "GPSAltitude",
                "GPSPosition",
                "GPSLatitudeRef",
                "GPSLongitudeRef",
                "GPSAltitudeRef",
                "GPSDateStamp",
                "GPSTimeStamp",
                "GPSSpeed",
                "GPSImgDirection",
                "City",
                "State",
                "Country",
                "Location",
            ],
        ),
        cat(
            "Descriptive (IPTC / XMP)",
            &[
                "Title",
                "Description",
                "ImageDescription",
                "Caption-Abstract",
                "Headline",
                "Keywords",
                "Subject",
                "Creator",
                "Artist",
                "By-line",
                "Copyright",
                "CopyrightNotice",
                "Rights",
                "Credit",
                "Source",
                "Rating",
                "Label",
                "UserComment",
                "Comment",
            ],
        ),
        cat(
            "Media Timing & Duration",
            &[
                "TimeScale",
                "Duration",
                "MediaDuration",
                "TrackDuration",
                "MediaTimeScale",
                "PlaybackFrameRate",
            ],
        ),
        cat(
            "Video Properties",
            &[
                "SourceImageWidth",
                "SourceImageHeight",
                "VideoFrameRate",
                "AvgBitrate",
                "CompressorID",
                "Encoder",
                "Rotation",
                "VideoCodec",
            ],
        ),
        cat(
            "Color & Color Science",
            &[
                "ColorPrimaries",
                "TransferCharacteristics",
                "MatrixCoefficients",
                "VideoFullRangeFlag",
                "ColorProfiles",
                "BitDepth",
                "ProfileDescription",
            ],
        ),
        cat(
            "Audio Properties",
            &[
                "AudioFormat",
                "AudioChannels",
                "AudioBitsPerSample",
                "AudioSampleRate",
            ],
        ),
        cat(
            "Track & Timecode Info",
            &[
                "TrackID",
                "TrackLayer",
                "TrackVolume",
                "TimecodeTrack",
                "HandlerDescription",
                "HandlerVendorID",
            ],
        ),
        cat(
            "Embedded Media",
            &[
                "CoverArt",
                "PreviewImage",
                "ThumbnailImage",
                "ThumbnailOffset",
                "ThumbnailLength",
            ],
        ),
        cat(
            "Image Processing / Beauty Settings",
            &[
                "BeautyEnable",
                "Smoother",
                "Whitening",
                "FaceSlimming",
                "EyeEnlarge",
                "NoseSlimming",
                "MouthModify",
                "TeethWhitening",
                "LegLonger",
                "HeadShrinking",
                "Lipstick",
                "Blush",
                "DarkCircle",
                "AcneSpotRemoval",
                "Eyebrows",
            ],
        ),
        cat(MISC_CATEGORY, &["Warning", "Error"]),
    ]
}

/// Everything that no category claims lands here.
pub const MISC_CATEGORY: &str = "Misc / Warnings";

impl Default for Settings {
    fn default() -> Self {
        Settings {
            theme: "system".into(),
            exiftool_path: String::new(),
            image_extensions: exts(&[
                "jpg", "jpeg", "jpe", "png", "gif", "webp", "bmp", "tiff", "tif", "ico", "heic",
                "heif", "avif", "jp2", "j2k", "jpf", "jpx", "raw", "cr2", "cr3", "nef", "arw",
                "orf", "rw2", "srw", "raf", "dng", "svg", "svgz", "eps", "ai", "pdf", "psd", "xcf",
                "tga", "pcx", "ppm", "pgm", "pbm", "hdr", "exr",
            ]),
            video_extensions: exts(&[
                "mp4", "m4v", "mov", "mkv", "avi", "webm", "wmv", "flv", "f4v", "3gp", "3g2",
                "mpg", "mpeg", "mpe", "mts", "m2ts", "ts", "vob", "prores", "mx", "xf", "r3d",
                "braw", "asf", "ogv", "rm", "rmvb", "divx", "dv", "amv", "dpx", "cin",
            ]),
            audio_extensions: exts(&[
                "mp3", "wav", "aiff", "aif", "aifc", "aac", "m4a", "ogg", "oga", "opus", "flac",
                "alac", "wma", "ra", "amr", "gsm", "vox", "pcm", "dsd", "dff", "dsf", "mod", "xm",
                "s3m", "it", "mid", "midi", "kar",
            ]),
            categories: default_categories(),
            show_hidden_files: false,
            tray_mode: cfg!(target_os = "macos"),
            check_updates_on_launch: true,
            dev_tools: false,
        }
    }
}

impl Settings {
    /// Clamp/normalise anything a patch could have broken.
    fn sanitise(&mut self) {
        if !is_valid_theme(&self.theme) {
            self.theme = "system".into();
        }
        for list in [
            &mut self.image_extensions,
            &mut self.video_extensions,
            &mut self.audio_extensions,
        ] {
            for e in list.iter_mut() {
                *e = e.trim().trim_start_matches('.').to_ascii_lowercase();
            }
            list.retain(|e| !e.is_empty() && e.len() <= 16);
            list.dedup();
        }
        if self.categories.is_empty() {
            self.categories = default_categories();
        }
        self.exiftool_path = self.exiftool_path.trim().to_string();
    }
}

pub struct SettingsStore {
    path: PathBuf,
    inner: Mutex<Settings>,
}

impl SettingsStore {
    /// Load from `dir/settings.json`; a missing file gives defaults, a corrupt one is set aside as `.bad`.
    pub fn open(dir: &Path) -> SettingsStore {
        let path = dir.join("settings.json");
        let mut s = match fs::read_to_string(&path) {
            Ok(text) => serde_json::from_str::<Settings>(&text).unwrap_or_else(|e| {
                log::warn!("settings.json unreadable ({e}); using defaults");
                let _ = fs::rename(&path, dir.join("settings.json.bad"));
                Settings::default()
            }),
            Err(_) => Settings::default(),
        };
        s.sanitise();
        SettingsStore {
            path,
            inner: Mutex::new(s),
        }
    }

    pub fn get(&self) -> Settings {
        self.inner.lock().expect("settings lock").clone()
    }

    /// Merge a partial JSON object (camelCase keys) into the settings, persist, and return the result.
    pub fn patch(&self, patch: Value) -> Result<Settings, String> {
        let mut guard = self.inner.lock().expect("settings lock");
        let mut cur = serde_json::to_value(&*guard).map_err(|e| e.to_string())?;
        let (Some(obj), Some(p)) = (cur.as_object_mut(), patch.as_object()) else {
            return Err("settings patch must be an object".into());
        };
        for (k, v) in p {
            if obj.contains_key(k) {
                obj.insert(k.clone(), v.clone());
            }
        }
        let mut next: Settings =
            serde_json::from_value(cur).map_err(|e| format!("invalid settings: {e}"))?;
        next.sanitise();
        write_atomic(
            &self.path,
            &serde_json::to_vec_pretty(&next).map_err(|e| e.to_string())?,
        )?;
        *guard = next.clone();
        Ok(next)
    }

    pub fn reset(&self) -> Result<Settings, String> {
        let mut guard = self.inner.lock().expect("settings lock");
        let next = Settings::default();
        write_atomic(
            &self.path,
            &serde_json::to_vec_pretty(&next).map_err(|e| e.to_string())?,
        )?;
        *guard = next.clone();
        Ok(next)
    }
}

/// Write via a temp file and rename so a crash never leaves a half-written file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn defaults_round_trip_and_persist() {
        let dir = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(dir.path());
        assert_eq!(store.get().theme, "system");
        let s = store
            .patch(json!({"theme": "nord", "trayMode": false, "bogus": 1}))
            .unwrap();
        assert_eq!(s.theme, "nord");
        assert!(!s.tray_mode);
        let reopened = SettingsStore::open(dir.path());
        assert_eq!(reopened.get().theme, "nord");
    }

    #[test]
    fn invalid_theme_and_extensions_are_sanitised() {
        let dir = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(dir.path());
        let s = store
            .patch(json!({"theme": "../evil", "imageExtensions": [".JPG", " png ", ""]}))
            .unwrap();
        assert_eq!(s.theme, "system");
        assert_eq!(s.image_extensions, vec!["jpg", "png"]);
    }

    #[test]
    fn corrupt_file_falls_back_to_defaults() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("settings.json"), "{not json").unwrap();
        let store = SettingsStore::open(dir.path());
        assert_eq!(store.get().theme, "system");
        assert!(dir.path().join("settings.json.bad").exists());
    }

    #[test]
    fn there_are_twelve_themes() {
        assert_eq!(THEMES.len(), 12);
    }
}
