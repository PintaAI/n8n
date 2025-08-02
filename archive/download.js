// success.js
// Usage: node success.js <video_url>

const { exec } = require('child_process');
const path = require('path');

const url = process.argv[2];
if (!url) {
  console.error('Usage: node success.js <video_url>');
  process.exit(1);
}

const now = new Date();
const pad = n => n.toString().padStart(2, '0');
const datetime = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const outputPath = path.join(__dirname, `${datetime}.%(ext)s`);

exec(`yt-dlp -o "${outputPath}" "${url}"`, (error, stdout, stderr) => {
  if (error) {
    console.error('Download failed:', stderr.trim());
    process.exit(1);
  }
  // Print the resolved output path with the correct extension
  const extMatch = stdout.match(/Merging formats into "(.+\.\w+)"/) || stdout.match(/Destination: (.+\.\w+)/);
  if (extMatch && extMatch[1]) {
    console.log(path.resolve(extMatch[1].trim()));
  } else {
    // Fallback: print the expected output path with .mp4 extension
    console.log(path.resolve(`${outputPath.replace('%(ext)s', 'mp4')}`));
  }
});
