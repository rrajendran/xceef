const { exec } = require('child_process');
const { promisify } = require('util');
const config = require('./config');

const execAsync = promisify(exec);

async function testExif() {
  try {
    const filePath = '/Volumes/Youtube Backup/2023/Hiking Milton Keynes/GH010144.MP4';

    console.log('Reading EXIF metadata from:', filePath);

    // Read metadata
    const { stdout } = await execAsync(`"${config.exiftoolPath}" -json "${filePath}"`);
    const tagsArray = JSON.parse(stdout);
    const tags = tagsArray[0];

    console.log('EXIF Tags:');
    console.log(`File: ${tags.SourceFile}`);
    console.log(`Make: ${tags.Make}`);
    console.log(`Model: ${tags.Model}`);
    console.log(`Date/Time Original: ${tags.DateTimeOriginal}`);
    console.log(`Image Width: ${tags.ImageWidth}`);
    console.log(`Image Height: ${tags.ImageHeight}`);
    console.log(`Duration: ${tags.Duration}`);
    console.log(`Video Frame Rate: ${tags.VideoFrameRate}`);
    console.log(`File Size: ${tags.FileSize}`);
    console.log(`MIME Type: ${tags.MIMEType}`);

    // Log all tags
    console.log('\nAll tags:');
    console.log(JSON.stringify(tags, null, 2));

  } catch (error) {
    console.error('Error reading EXIF:', error.message);
  }
}

testExif();