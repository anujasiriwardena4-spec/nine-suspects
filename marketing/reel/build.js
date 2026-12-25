/* Builds the 1080x1920 reel: one H.264 file per scene (same settings), joined with -c copy, then the soundtrack is muxed in.
 *   node marketing/reel/build.js <workdir>      (expects stills/, cards/, audio.wav made by capture.js, cards.js, audio.py) */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DIR = process.argv[2];
const S = n => path.join(DIR, 'stills', n + '.jpg');
const C = n => path.join(DIR, 'cards', n + '.png');
const SCENES = path.join(DIR, 'scenes');
fs.mkdirSync(SCENES, { recursive: true });

const ENC = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30', '-an'];
const run = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const still = (f, d) => ['-loop', '1', '-framerate', '30', '-t', String(d), '-i', f];

// slow push-in on a 1440x2560 still, output 1080x1920
const push = (d, zr, fx = '0.5', fy = '0.5') =>
  `zoompan=z='1+${zr}*on/${Math.round(d * 30)}':x='(iw-iw/zoom)*${fx}':y='(ih-ih/zoom)*${fy}':d=1:s=1080x1920:fps=30`;
// caption plates slide up and fade in
const capIn = (label) => `format=rgba,fade=t=in:st=0.12:d=0.3:alpha=1[${label}]`;
const capY = `'34*pow(1-min(max((t-0.12)/0.3,0),1),2)'`;

function scene(name, args, filter, d) {
  const tmp = path.join(SCENES, name + '.tmp.mp4');
  const dst = path.join(SCENES, name + '.mp4');
  run([...args, '-filter_complex', filter, '-map', '[v]', '-t', String(d), ...ENC, tmp]);
  fs.renameSync(tmp, dst);
  return dst;
}

const D = { s1: 3.2, s2: 5.4, s3: 3.4, s4: 3.6, s5: 3.6, s6: 3.8, s7: 3.6 };
const files = [];

files.push(scene('s1', [...still(S('s1'), D.s1), ...still(C('c1'), D.s1)],
  `[0:v]${push(D.s1, 0.07, '0.5', '0.45')},fade=t=in:st=0:d=0.15[bg];[1:v]${capIn('cap')};[bg][cap]overlay=x=0:y=${capY}:eval=frame:format=auto,format=yuv420p[v]`, D.s1));

// statements: slow eased pan down a tall capture; the panel header starts 172px (css) from the top
const Y0 = 72, Y1 = 72 + 2400;
files.push(scene('s2', [...still(S('s2tall'), D.s2), ...still(C('c2'), D.s2)],
  `[0:v]crop=1440:2560:0:'${Y0}+(${Y1 - Y0})*(pow(min(t/${D.s2},1),2)*(3-2*min(t/${D.s2},1)))',scale=1080:1920:flags=lanczos[bg];[1:v]${capIn('cap')};[bg][cap]overlay=x=0:y=${capY}:eval=frame:format=auto,format=yuv420p[v]`, D.s2));

files.push(scene('s3', [...still(S('s3'), D.s3), ...still(C('c3'), D.s3)],
  `[0:v]${push(D.s3, 0.05, '0.5', '0.3')}[bg];[1:v]${capIn('cap')};[bg][cap]overlay=x=0:y=${capY}:eval=frame:format=auto,format=yuv420p[v]`, D.s3));

files.push(scene('s4', [...still(S('s4'), D.s4), ...still(C('c4'), D.s4)],
  `[0:v]${push(D.s4, 0.07, '0.2', '0.4')}[bg];[1:v]${capIn('cap')};[bg][cap]overlay=x=0:y=${capY}:eval=frame:format=auto,format=yuv420p[v]`, D.s4));

// accusation: confirm dialog, then a white flash into the GUILTY stamp (the stamp thud lands on the flash)
const FLASH = 1.5;
files.push(scene('s5', [...still(S('s5a'), FLASH + 0.14), ...still(S('s5b'), D.s5 - FLASH), ...still(C('c5'), D.s5)],
  `[0:v]${push(FLASH + 0.14, 0.03)},format=yuv420p[a];[1:v]${push(D.s5 - FLASH, 0.06, '0.15', '0.35')},format=yuv420p[b];[a][b]xfade=transition=fadewhite:duration=0.14:offset=${FLASH}[x];[2:v]${capIn('cap')};[x][cap]overlay=x=0:y=${capY}:eval=frame:format=auto,format=yuv420p[v]`, D.s5));

files.push(scene('s6', [...still(S('s6'), D.s6), ...still(C('c6'), D.s6)],
  `[0:v]${push(D.s6, 0.05, '0.5', '0.5')}[bg];[1:v]${capIn('cap')};[bg][cap]overlay=x=0:y=${capY}:eval=frame:format=auto,format=yuv420p[v]`, D.s6));

files.push(scene('s7', [...still(C('end'), D.s7)],
  `[0:v]${push(D.s7, 0.05, '0.5', '0.4')},fade=t=out:st=${D.s7 - 0.4}:d=0.4,format=yuv420p[v]`, D.s7));

// join (all files share size, rate and encoder settings)
const list = path.join(SCENES, 'list.txt');
fs.writeFileSync(list, files.map(f => `file '${f}'`).join('\n') + '\n');
const joined = path.join(DIR, 'joined.tmp.mp4');
run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);

// sound
const final = path.join(DIR, 'nine-suspects-reel.mp4');
const finalTmp = path.join(DIR, 'final.tmp.mp4');
run(['-i', joined, '-i', path.join(DIR, 'audio.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', finalTmp]);
fs.renameSync(finalTmp, final);
fs.unlinkSync(joined);
console.log('wrote', final, (fs.statSync(final).size / 1e6).toFixed(1) + ' MB');
