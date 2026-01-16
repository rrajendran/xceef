const Datastore = require('nedb');
const path = require('path');
const { app } = require('electron');

class ConfigService {
  constructor() {
    const dbPath = path.join(app.getPath('userData'), 'config.db');
    this.db = new Datastore({ filename: dbPath, autoload: true });
  }

  async getConfig() {
    return new Promise((resolve) => {
      this.db.find({}, (err, docs) => {
        if (err) {
          resolve({});
        } else {
          const config = {};
          docs.forEach(doc => {
            config[doc.key] = doc.value;
          });
          resolve(config);
        }
      });
    });
  }

  async setConfig(key, value) {
    return new Promise((resolve, reject) => {
      this.db.update({ key }, { key, value }, { upsert: true }, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  async getImageExtensions() {
    const config = await this.getConfig();
    return config.imageExtensions ? JSON.parse(config.imageExtensions) : [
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
  }

  async setImageExtensions(extensions) {
    await this.setConfig('imageExtensions', JSON.stringify(extensions));
  }

  async getVideoExtensions() {
    const config = await this.getConfig();
    return config.videoExtensions ? JSON.parse(config.videoExtensions) : [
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
  }

  async setVideoExtensions(extensions) {
    await this.setConfig('videoExtensions', JSON.stringify(extensions));
  }

  async getAudioExtensions() {
    const config = await this.getConfig();
    return config.audioExtensions ? JSON.parse(config.audioExtensions) : [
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
  }

  async setAudioExtensions(extensions) {
    await this.setConfig('audioExtensions', JSON.stringify(extensions));
  }

  async getCategories() {
    const config = await this.getConfig();
    return config.categories ? JSON.parse(config.categories) : {
      'File System Info': ['SourceFile', 'FileName', 'Directory', 'FileSize', 'FilePermissions', 'FileModifyDate', 'FileAccessDate', 'FileInodeChangeDate'],
      'File & Container Format': ['FileType', 'FileTypeExtension', 'MIMEType', 'MajorBrand', 'MinorVersion', 'CompatibleBrands'],
      'Media Timing & Duration': ['TimeScale', 'Duration', 'MediaDuration', 'TrackDuration', 'MediaTimeScale', 'PlaybackFrameRate'],
      'Creation & Modification Dates': ['CreateDate', 'ModifyDate', 'TrackCreateDate', 'TrackModifyDate', 'MediaCreateDate', 'MediaModifyDate'],
      'Video Properties': ['ImageWidth', 'ImageHeight', 'SourceImageWidth', 'SourceImageHeight', 'ImageSize', 'Megapixels', 'VideoFrameRate', 'AvgBitrate', 'CompressorID', 'Encoder', 'Rotation'],
      'Color & Color Science': ['ColorPrimaries', 'TransferCharacteristics', 'MatrixCoefficients', 'VideoFullRangeFlag', 'ColorProfiles', 'BitDepth'],
      'Audio Properties': ['AudioFormat', 'AudioChannels', 'AudioBitsPerSample', 'AudioSampleRate'],
      'Track & Timecode Info': ['TrackID', 'TrackLayer', 'TrackVolume', 'TimecodeTrack', 'HandlerDescription', 'HandlerVendorID'],
      'Embedded Media': ['CoverArt', 'PreviewImage', 'ThumbnailImage'],
      'Camera & Device Metadata': ['Make', 'Model', 'Encoder', 'OriginalFilePath', 'Category', 'HighlightMarkers'],
      'Image Processing / Beauty Settings': ['BeautyEnable', 'Smoother', 'Whitening', 'FaceSlimming', 'EyeEnlarge', 'NoseSlimming', 'MouthModify', 'TeethWhitening', 'LegLonger', 'HeadShrinking', 'Lipstick', 'Blush', 'DarkCircle', 'AcneSpotRemoval', 'Eyebrows'],
      'Misc / Warnings': ['Warning']
    };
  }

  async setCategories(categories) {
    await this.setConfig('categories', JSON.stringify(categories));
  }

  async getCategoryOrder() {
    const config = await this.getConfig();
    return config.categoryOrder ? JSON.parse(config.categoryOrder) : [
      'File System Info',
      'File & Container Format',
      'Media Timing & Duration',
      'Creation & Modification Dates',
      'Video Properties',
      'Color & Color Science',
      'Audio Properties',
      'Track & Timecode Info',
      'Embedded Media',
      'Camera & Device Metadata',
      'Image Processing / Beauty Settings',
      'Misc / Warnings'
    ];
  }

  async setCategoryOrder(order) {
    await this.setConfig('categoryOrder', JSON.stringify(order));
  }

  async getInspectElement() {
    const config = await this.getConfig();
    return config.inspectElement === 'true' || config.inspectElement === true;
  }

  async setInspectElement(enabled) {
    await this.setConfig('inspectElement', enabled);
  }

  async getShowDevTools() {
    const config = await this.getConfig();
    return config.showDevTools === 'true' || config.showDevTools === true;
  }

  async setShowDevTools(enabled) {
    await this.setConfig('showDevTools', enabled);
  }

  async getShowHiddenFiles() {
    const config = await this.getConfig();
    return config.showHiddenFiles !== 'false' && config.showHiddenFiles !== false; // Default to true
  }

  async setShowHiddenFiles(enabled) {
    await this.setConfig('showHiddenFiles', enabled);
  }
}

module.exports = ConfigService;