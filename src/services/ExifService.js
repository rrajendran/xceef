const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const path = require('path');
const fs = require('fs').promises;

class ExifService {
  constructor() {
    // Will be set from config
    this.exiftoolPath = null;
  }

  setExiftoolPath(path) {
    this.exiftoolPath = path;
  }

  async extractExifData(filePath) {
    if (!this.exiftoolPath) {
      throw new Error('ExifTool path not set');
    }

    try {
      const { stdout } = await execAsync(`"${this.exiftoolPath}" -json "${filePath}"`);
      const tagsArray = JSON.parse(stdout);
      const tags = tagsArray[0]; // exiftool -json outputs an array
      return tags || {};
    } catch (error) {
      console.error('Error extracting EXIF data:', error);
      return {};
    }
  }

  async getFileStats(filePath) {
    try {
      const stats = await fs.stat(filePath);
      return {
        size: stats.size,
        modified: stats.mtime,
        created: stats.birthtime,
        accessed: stats.atime
      };
    } catch (error) {
      console.error('Error getting file stats:', error);
      return {};
    }
  }

  async processFile(filePath) {
    const [exifData, fileStats] = await Promise.all([
      this.extractExifData(filePath),
      this.getFileStats(filePath)
    ]);

    return {
      filePath,
      fileName: path.basename(filePath),
      directory: path.dirname(filePath),
      exifData,
      fileStats
    };
  }

  categorizeMetadata(metadata, categories) {
    const categorized = {};
    const uncategorized = {};

    Object.keys(metadata).forEach(key => {
      let found = false;
      for (const [category, fields] of Object.entries(categories)) {
        if (fields.includes(key)) {
          if (!categorized[category]) {
            categorized[category] = {};
          }
          categorized[category][key] = metadata[key];
          found = true;
          break;
        }
      }
      if (!found) {
        uncategorized[key] = metadata[key];
      }
    });

    return { categorized, uncategorized };
  }

  formatValue(value) {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  }

  getFileType(filePath) {
    const ext = path.extname(filePath).toLowerCase().slice(1);
    const imageExtensions = [
      "jpg", "jpeg", "jpe",
      "png",
      "gif",
      "webp",
      "bmp",
      "tiff", "tif",
      "ico",
      "heic", "heif",
      "avif",
      "jp2", "j2k", "jpf", "jpx",

      "raw",
      "cr2", "cr3",
      "nef",
      "arw",
      "orf",
      "rw2",
      "srw",
      "raf",
      "dng",

      "svg", "svgz",
      "eps",
      "ai",
      "pdf",

      "psd",
      "xcf",
      "tga",
      "pcx",
      "ppm", "pgm", "pbm",
      "hdr", "exr"
    ];
    const videoExtensions = [
      "mp4", "m4v",
      "mov",
      "mkv",
      "avi",
      "webm",
      "wmv",
      "flv",
      "f4v",
      "3gp", "3g2",

      "mpg", "mpeg",
      "mpe",
      "mts", "m2ts", "ts",
      "vob",

      "prores",
      "mx",
      "xf",
      "r3d",
      "braw",

      "asf",
      "ogv",
      "rm", "rmvb",
      "divx",
      "dv",
      "amv",

      "dpx",
      "cin"
    ];
    const audioExtensions = [
      "mp3",
      "wav",
      "aiff", "aif", "aifc",
      "aac",
      "m4a",
      "ogg",
      "oga",
      "opus",
      "flac",
      "alac",

      "wma",
      "ra",
      "amr",
      "gsm",
      "vox",

      "pcm",
      "dsd",
      "dff",
      "dsf",

      "mod",
      "xm",
      "s3m",
      "it",

      "mid", "midi",
      "kar"
    ];

    if (imageExtensions.includes(ext)) {
      return 'image';
    } else if (videoExtensions.includes(ext)) {
      return 'video';
    } else if (audioExtensions.includes(ext)) {
      return 'audio';
    }
    return 'unknown';
  }
}

module.exports = ExifService;