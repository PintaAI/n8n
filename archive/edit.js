#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Get input file and caption from command line
const input = process.argv[2];
const caption = process.argv[3];

if (!input || !caption) {
  console.error('Usage: node edit.js <video_path> <caption_text>');
  console.error('Example: node edit.js video.mp4 "My awesome video"');
  process.exit(1);
}

// Check if input file exists
if (!fs.existsSync(input)) {
  console.error('Input file does not exist.');
  process.exit(1);
}

// Font rules for dynamic sizing based on caption length
const FONT_RULES = [
  { maxLen: 50, size: 'h/25', maxChars: 13 },
  { maxLen: 80, size: 'h/32', maxChars: 20 },
  { maxLen: 150, size: 'h/38', maxChars: 35 },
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

const rule = pickFontRule(caption.length);
const fontSize = rule.size;
const maxCharsPerLine = rule.maxChars;
const wrappedCaption = wrapText(caption, maxCharsPerLine);

// Generate output filename based on file creation time
const stat = fs.statSync(input);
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
  '-i', input,
  '-vf', filterComplex,
  '-c:a', 'aac',
  '-loglevel', 'error',
  '-y',
  output
]);

ffmpeg.stdout.on('data', (data) => {
  console.log(`stdout: ${data}`);
});

ffmpeg.stderr.on('data', (data) => {
  console.error(`stderr: ${data}`);
});

ffmpeg.on('error', (error) => {
  console.error('FFmpeg not found. Please install FFmpeg first.');
  process.exit(1);
});

ffmpeg.on('exit', (code) => {
  if (code === 0) {
    console.log(path.resolve(output));
  } else {
    console.error('Video processing failed with exit code:', code);
    process.exit(1);
  }
});

