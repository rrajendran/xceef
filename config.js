// Configuration for EXIF Viewer
module.exports = {
  exiftoolPath: process.env.EXIFTOOL_PATH || '/usr/local/bin/exiftool' // Default to 'exiftool' in PATH, or set EXIFTOOL_PATH env var
};