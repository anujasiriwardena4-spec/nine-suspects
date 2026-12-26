/* Reel 3 frames: a 1.7 second cold open (fast punch-ins on the lineup, then a stamped GUILTY slam from another case),
 * a 10 second "find the thief" countdown with the link badge on screen from the start, time up, reveal, end card.
 * 30 fps for the cold open, 5 fps for the countdown. Writes frames.txt for ffmpeg's concat demuxer.
 *   NODE_PATH=$(npm root -g) node marketing/reel3/compose.js <puzzle dir: wall.png wall_guilty.png puzzle.json> <hook dir: wall_guilty.png of another case> */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = path.resolve(process.argv[2]), HOOKDIR = path.resolve(process.argv[3]);
const FONTS = 'file://' + path.resolve(__dirname, '../../fonts');
const P = JSON.parse(fs.readFileSync(path.join(DIR, 'puzzle.json'), 'utf8'));
const word = P.word.toUpperCase();
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const who = P.suspects[P.culprit];
const COUNT = 10;
const facts = ['No hat: 2, 5, 6, 7, 9', 'And no glasses: 7 or 9', 'Right side: only 9'];
const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:BSD;font-weight:800;src:url(${FONTS}/big-shoulders-display-latin-800-normal.woff2)}
@font-face{font-family:Arch;font-weight:400;src:url(${FONTS}/archivo-latin-400-normal.woff2)}
@font-face{font-family:Arch;font-weight:700;src:url(${FONTS}/archivo-latin-700-normal.woff2)}
@font-face{font-family:Cour;font-weight:400;src:url(${FONTS}/courier-prime-latin-400-normal.woff2)}
:root{--bg:#101715;--paper:#fbfcf7;--ink:#1b2521;--accent:#f0c000;--alarm:#e2493e;--ok:#3fbf7f}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;background:var(--bg);color:#fff;font-family:Arch,system-ui,sans-serif;position:relative;overflow:hidden}
.abs{position:absolute}
#zoom{inset:0;overflow:hidden;background:#0b100e;display:none}
#zoom img{position:absolute}
#hookplate{left:30px;right:30px;top:210px;display:none;text-align:center;font:800 168px/.9 BSD,Impact,sans-serif;text-transform:uppercase;color:var(--accent);background:rgba(16,23,21,.88);border:8px solid #fff;padding:22px 10px 18px;box-shadow:14px 14px 0 var(--accent);transform-origin:50% 0}
#hookplate small{display:block;font:800 120px/1 BSD,Impact,sans-serif;color:#fff;margin-top:6px}
#flash{inset:0;background:#fff;opacity:0;pointer-events:none;z-index:9}
#link{left:50%;top:128px;transform:translateX(-50%);z-index:8;display:none;white-space:nowrap;background:var(--accent);color:var(--ink);border:5px solid var(--ink);padding:8px 22px;font:800 46px/1 BSD,Impact,sans-serif;text-transform:uppercase;letter-spacing:.05em;box-shadow:6px 6px 0 #000}
#head{left:40px;right:40px;top:215px;height:210px;font:800 100px/0.95 BSD,Impact,sans-serif;text-transform:uppercase;letter-spacing:.01em}
#head small{display:block;font:700 34px/1 Arch,sans-serif;letter-spacing:.14em;color:var(--accent);margin-bottom:14px}
#wallbox{left:30px;top:445px;width:580px;height:816px;border:6px solid #fff;box-shadow:12px 12px 0 var(--accent);overflow:hidden;background:#c3cfc4}
#wallbox img{width:100%;height:100%;display:block}
#side{left:640px;top:445px;width:410px;height:816px;display:flex;flex-direction:column;gap:14px}
.st{background:var(--paper);color:var(--ink);border-left:12px solid var(--accent);padding:14px 16px;font:400 29px/1.28 Cour,'Courier New',monospace;flex:0 0 auto}
.st.off{visibility:hidden}
.big{font:800 84px/.98 BSD,Impact,sans-serif;text-transform:uppercase}
.fact{font:400 28px/1.3 Cour,'Courier New',monospace;padding:14px 16px;background:var(--paper);color:var(--ink);border-left:12px solid var(--ok)}
#timer{left:0;right:0;top:1290px;height:290px;text-align:center}
#num{font:800 250px/1 BSD,Impact,sans-serif;color:var(--accent)}
#num.hot{color:var(--alarm)}
#bar{left:40px;right:40px;top:1590px;height:26px;border:4px solid #fff;background:#000}
#bar i{display:block;height:100%;background:var(--accent);width:100%}
#bar i.hot{background:var(--alarm)}
#note{left:40px;right:40px;top:1300px;text-align:center;font:800 100px/1 BSD,Impact,sans-serif;text-transform:uppercase}
#end{inset:0;background:var(--bg);display:none;place-content:center;text-align:center;gap:28px}
#end h1{font:800 210px/.9 BSD,Impact,sans-serif;text-transform:uppercase}
#end p{font:700 60px/1.2 Arch,sans-serif}
#end .url{font:800 84px/1 BSD,Impact,sans-serif;color:var(--ink);background:var(--accent);letter-spacing:.02em;border:8px solid #fff;padding:16px 34px;display:inline-block}
</style>
<div id="zoom" class="abs"><img id="zimg"></div>
<div id="head" class="abs"></div>
<div id="wallbox" class="abs"><img id="wimg"></div>
<div id="side" class="abs"></div>
<div id="note" class="abs" hidden></div>
<div id="timer" class="abs"><div id="num"></div></div>
<div id="bar" class="abs"><i id="fill"></i></div>
<div id="hookplate" class="abs"></div>
<div id="link" class="abs">Play free \u00b7 link in bio</div>
<div id="flash" class="abs"></div>
<div id="end" class="abs"></div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(DIR, 'compose3.html');
  fs.writeFileSync(file, html);
  await page.goto('file://' + file);
  await page.evaluate(() => document.fonts.ready);
  const wall = img(path.join(DIR, 'wall.png')), wallG = img(path.join(DIR, 'wall_guilty.png')), hookG = img(path.join(HOOKDIR, 'wall_guilty.png'));
  fs.mkdirSync(path.join(DIR, 'frames3'), { recursive: true });
  const list = [];
  let n = 0;
  const snap = async dur => {
    const name = 'g' + String(n++).padStart(4, '0') + '.jpg';
    await page.screenshot({ path: path.join(DIR, 'frames3', name), type: 'jpeg', quality: 92 });
    list.push(`file 'frames3/${name}'\nduration ${dur.toFixed(4)}`);
  };
  const vis = (sel, on) => page.evaluate(([s, o]) => { document.querySelector(s).style.display = o ? '' : 'none'; }, [sel, on]);
  const set = o => page.evaluate(o2 => {
    const $ = s => document.querySelector(s);
    $('#end').style.display = 'none'; $('#zoom').style.display = 'none'; $('#hookplate').style.display = 'none'; $('#flash').style.opacity = 0;
    for (const id of ['#head', '#wallbox', '#side', '#timer', '#bar']) $(id).style.display = '';
    $('#link').style.display = 'block';
    $('#head').innerHTML = o2.head; $('#wimg').src = o2.wall; $('#side').innerHTML = o2.side;
    $('#num').textContent = o2.num || ''; $('#num').className = o2.hot ? 'hot' : '';
    $('#fill').style.width = (o2.frac === undefined ? 100 : Math.round(o2.frac * 1000) / 10) + '%'; $('#fill').className = o2.hot ? 'hot' : '';
    $('#bar').style.visibility = o2.noBar ? 'hidden' : 'visible';
    $('#note').hidden = !o2.note; $('#note').innerHTML = o2.note || '';
    $('#note').style.fontSize = o2.noteSize || ''; $('#timer').style.display = o2.noNum ? 'none' : '';
  }, o);
  const stmtHtml = k => P.statements.map((s, i) => `<div class="st ${i < k ? '' : 'off'}">${esc(s.text)}</div>`).join('');

  // 1. cold open at 30 fps: three hard punch-ins on faces, then the stamped wall slams in under a huge headline
  const FR = 1 / 30;
  const cells = [[0, 0], [1, 1], [2, 2]];
  for (let f = 0; f < 51; f++) {
    await page.evaluate(([f, cells, hookG]) => {
      const $ = s => document.querySelector(s), z = $('#zoom'), zi = $('#zimg'), plate = $('#hookplate'), fl = $('#flash');
      for (const id of ['#head', '#wallbox', '#side', '#timer', '#bar']) $(id).style.display = 'none';
      $('#note').hidden = true; $('#end').style.display = 'none'; $('#link').style.display = 'none';
      z.style.display = 'block'; zi.src = hookG; plate.style.display = 'block';
      const NW = 1224, NH = 1722;
      let Wd, left, top, flash = 0;
      if (f < 18) {
        const cell = cells[Math.floor(f / 6)], t = (f % 6) / 6;
        Wd = 2500 + 260 * t;
        const Hd = Wd * NH / NW, cx = (cell[1] + 0.5) / 3 * Wd, cy = (cell[0] + 0.42) / 3 * Hd;
        left = Math.min(0, Math.max(1080 - Wd, 540 - cx)); top = Math.min(0, Math.max(1920 - Hd, 620 - cy));
        zi.style.filter = 'contrast(1.12) saturate(1.1)';
        plate.style.top = '1250px'; plate.style.transform = 'none'; plate.innerHTML = 'Find<br>the thief';
      } else {
        const t = Math.min(1, (f - 18) / 8), e = 1 - Math.pow(1 - t, 3);
        Wd = 960 * (1.4 - 0.4 * e); const Hd = Wd * NH / NW;
        left = 540 - Wd / 2; top = 1235 - Hd / 2;
        flash = f - 18 < 6 ? 0.95 - (f - 18) * 0.16 : 0; zi.style.filter = '';
        plate.style.top = '200px'; plate.style.transform = 'scale(' + (1.1 - 0.1 * e) + ')';
        plate.innerHTML = 'Find the thief<small>in 10 seconds</small>';
      }
      zi.style.width = Wd + 'px'; zi.style.height = (Wd * NH / NW) + 'px'; zi.style.left = left + 'px'; zi.style.top = top + 'px';
      fl.style.opacity = flash;
    }, [f, cells, hookG]);
    await snap(FR);
  }

  // 2. the countdown at 5 fps, link badge showing from the first frame
  const head = `<small>LEVEL 1 \u00b7 FIND THE ${word}</small>${esc(P.title)}`;
  for (let f = 0; f < COUNT * 5; f++) {
    const elapsed = f * 0.2, left = COUNT - elapsed;
    const shown = Math.min(P.statements.length, 1 + Math.floor(elapsed / 0.45));
    await set({ head, wall, side: stmtHtml(shown), num: String(Math.ceil(left - 1e-9)), frac: left / COUNT, hot: left <= 3 });
    await snap(0.2);
  }
  // 3. time up
  await set({ head, wall, side: stmtHtml(P.statements.length), noNum: true, note: `<span style="color:var(--alarm)">Time\u2019s up</span><br><span style="font-size:60px;color:#fff;font-family:Arch;font-weight:700;letter-spacing:.02em">Comment your number</span>`, frac: 0, hot: true });
  await snap(0.7);
  // 4. reveal
  await set({ head: `<small>THE ANSWER</small>Suspect ${P.culprit + 1}`, wall: wallG, side: facts.map(t => `<div class="fact">${esc(t)}</div>`).join('') + `<div class="big" style="margin-top:10px">${esc(who.name)} did it.</div>`, noNum: true, noBar: true, note: `Did you get ${P.culprit + 1}?`, noteSize: '96px' });
  await snap(2.8);
  // 5. end card
  await page.evaluate(() => {
    const e = document.querySelector('#end'); e.style.display = 'grid';
    e.innerHTML = '<h1>Nine<br>Suspects</h1><p>New case every day. Free.</p><div><span class="url">Link in bio</span></div><p style="color:var(--accent)">Next: one witness lies.</p>';
  });
  await snap(2.4);
  list.push(list[list.length - 1].split('\n')[0]);
  fs.writeFileSync(path.join(DIR, 'frames3.txt'), list.join('\n') + '\n');
  await browser.close();
  console.log('frames:', n);
})().catch(e => { console.error(e); process.exit(1); });
