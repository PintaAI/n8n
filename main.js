#!/usr/bin/env node

const { exec, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Check for --clean flag
if (process.argv[2] === '--clean') {
  const editedDir = path.join(__dirname, 'edited');
  
  if (fs.existsSync(editedDir)) {
    fs.rmSync(editedDir, { recursive: true, force: true });
  }
  
  process.exit(0);
}

// Get URL and caption from command line
const url = process.argv[2];
const caption = process.argv[3];

if (!url || !caption) {
  console.error('Usage: node main.js <video_url> <caption_text>');
  console.error('       node main.js --clean (to remove edited folder)');
  console.error('Example: node main.js "https://youtube.com/watch?v=..." "My awesome video"');
  process.exit(1);
}


// Step 1: Download the video
function downloadVideo(videoUrl) {
  return new Promise((resolve, reject) => {
    const now = new Date();
    const pad = n => n.toString().padStart(2, '0');
    const datetime = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const outputPath = path.join(__dirname, `${datetime}.%(ext)s`);

    exec(`yt-dlp -o "${outputPath}" "${videoUrl}"`, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }
      
      // Extract the actual output path with correct extension
      const extMatch = stdout.match(/Merging formats into "(.+\.\w+)"/) || stdout.match(/Destination: (.+\.\w+)/);
      let downloadedFile;
      
      if (extMatch && extMatch[1]) {
        downloadedFile = path.resolve(extMatch[1].trim());
      } else {
        downloadedFile = path.resolve(`${outputPath.replace('%(ext)s', 'mp4')}`);
      }
      
      resolve(downloadedFile);
    });
  });
}

// Step 2: Edit the video with captions
function editVideo(inputFile, captionText) {
  return new Promise((resolve, reject) => {
    // Check if input file exists
    if (!fs.existsSync(inputFile)) {
      reject(new Error('Downloaded file does not exist.'));
      return;
    }

    // Font rules for dynamic sizing based on caption length
    const FONT_RULES = [
      { maxLen: 50, size: 'h/25', maxChars: 20 },
      { maxLen: 80, size: 'h/32', maxChars: 27 },
      { maxLen: 150, size: 'h/38', maxChars:35 },
      { maxLen: Infinity, size: 'h/64', maxChars: 35 },
    ];

    function pickFontRule(len) {
      return FONT_RULES.find(r => len <= r.maxLen);
    }

    // Simple text wrapping function
    const wrapText = (text, maxLength) => {
      if (text.length <= maxLength) return text;
      
      const words = text.split(' ');
      const lines = [];
      let currentLine = '';
      
      for (const word of words) {
        if ((currentLine + word).length <= maxLength) {
          currentLine += (currentLine ? ' ' : '') + word;
        } else {
          if (currentLine) lines.push(currentLine);
          currentLine = word;
        }
      }
      if (currentLine) lines.push(currentLine);
      
      return lines.join('\n');
    };

    const rule = pickFontRule(captionText.length);
    const fontSize = rule.size;
    const maxCharsPerLine = rule.maxChars;
    const wrappedCaption = wrapText(captionText, maxCharsPerLine);

    // Generate output filename based on file creation time
    const stat = fs.statSync(inputFile);
    const created = new Date(stat.birthtimeMs || stat.ctimeMs);
    const pad = n => n.toString().padStart(2, '0');
    const datetime = `${created.getFullYear()}${pad(created.getMonth() + 1)}${pad(created.getDate())}_${pad(created.getHours())}${pad(created.getMinutes())}${pad(created.getSeconds())}`;

    // Ensure output directory exists
    const outDir = path.join(__dirname, 'edited');
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    const output = path.join(outDir, `editedvid_${datetime}.mp4`);

    // Get the font file path
    const fontFile = path.join(__dirname, 'font.otf');

    // FFmpeg command with gradient overlay, safe area box, text wrapping, and custom font
    const filterComplex = 
      'split[v0][mask];' +
      '[mask]crop=iw:ih/2:0:ih/2,format=rgba,' +
      'geq=r=0:g=0:b=0:a=\'255*0.90*pow(Y/H,0.6)\'[grad];' +
      '[v0][grad]overlay=0:H-h:format=auto,' +
      `drawtext=text='${wrappedCaption.replace(/'/g, "\\'")}':fontfile='${fontFile}':fontcolor=white:fontsize=${fontSize}:x=w*0.12:y=h*0.65:line_spacing=5`;

    const ffmpeg = spawn('ffmpeg', [
      '-i', inputFile,
      '-vf', filterComplex,
      '-c:a', 'aac',
      '-loglevel', 'error',
      '-y',
      output
    ]);

    ffmpeg.on('error', (error) => {
      reject(error);
    });

    ffmpeg.on('exit', (code) => {
      if (code === 0) {
        resolve(path.resolve(output));
      } else {
        reject(new Error(`FFmpeg failed with exit code: ${code}`));
      }
    });
  });
}

// Main execution flow
async function main() {
  try {
    // Step 1: Download the video
    const downloadedFile = await downloadVideo(url);
    
    // Step 2: Edit the video with captions
    const editedFile = await editVideo(downloadedFile, caption);
    
    // Clean up the original downloaded file
    try {
      fs.unlinkSync(downloadedFile);
    } catch (err) {
      // Ignore cleanup errors
    }
    
    // Output only the final file path
    console.log(editedFile);
    
  } catch (error) {
    process.exit(1);
  }
}

// Run the main function
main();
