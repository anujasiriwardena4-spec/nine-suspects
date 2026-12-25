/* Reel 2 frames: composes 1080x1920 stills (hook, a 20 second countdown at 5 frames a second, time up, reveal, end card)
 * from the captured wall images and the case text, and writes frames.txt for ffmpeg's concat demuxer.
 *   NODE_PATH=$(npm root -g) node marketing/reel2/compose.js <dir with wall.png, wall_guilty.png, puzzle.json> */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = path.resolve(process.argv[2]);
const FONTS = 'file://' + path.resolve(__dirname, '../../fonts');
const P = JSON.parse(fs.readFileSync(path.join(DIR, 'puzzle.json'), 'utf8'));
const word = P.word.toUpperCase();
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const facts = ['Back row: 1, 2, 3', 'Not middle column: 1, 3', 'No red coat: 1, 3', 'Glasses: only 3'];
const who = P.suspects[P.culprit];

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:BSD;font-weight:800;src:url(${FONTS}/big-shoulders-display-latin-800-normal.woff2)}
@font-face{font-family:Arch;font-weight:400;src:url(${FONTS}/archivo-latin-400-normal.woff2)}
@font-face{font-family:Arch;font-weight:700;src:url(${FONTS}/archivo-latin-700-normal.woff2)}
@font-face{font-family:Cour;font-weight:400;src:url(${FONTS}/courier-prime-latin-400-normal.woff2)}
:root{--bg:#101715;--paper:#fbfcf7;--ink:#1b2521;--accent:#f0c000;--alarm:#e2493e;--ok:#3fbf7f;--mute:#9db1a6}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;background:var(--bg);color:#fff;font-family:Arch,system-ui,sans-serif;position:relative;overflow:hidden}
.abs{position:absolute}
#head{left:40px;right:40px;top:170px;height:250px;font:800 100px/0.95 BSD,Impact,sans-serif;text-transform:uppercase;letter-spacing:.01em}
#head small{display:block;font:700 34px/1 Arch,sans-serif;letter-spacing:.14em;color:var(--accent);margin-bottom:14px}
#wallbox{left:30px;top:445px;width:580px;height:816px;border:6px solid #fff;box-shadow:12px 12px 0 var(--accent);overflow:hidden;background:#c3cfc4}
#wallbox img{width:100%;height:100%;display:block}
#side{left:640px;top:445px;width:410px;height:816px;display:flex;flex-direction:column;gap:14px}
.st{background:var(--paper);color:var(--ink);border-left:12px solid var(--accent);padding:14px 16px;font:400 29px/1.28 Cour,'Courier New',monospace;flex:0 0 auto}
.st.off{visibility:hidden}
.big{font:800 84px/.98 BSD,Impact,sans-serif;text-transform:uppercase}
.fact{font:400 26px/1.3 Cour,'Courier New',monospace;padding:14px 16px;background:var(--paper);color:var(--ink);border-left:12px solid var(--ok)}
#timer{left:0;right:0;top:1290px;height:290px;text-align:center}
#num{font:800 250px/1 BSD,Impact,sans-serif;color:var(--accent)}
#num.hot{color:var(--alarm)}
#bar{left:40px;right:40px;top:1590px;height:26px;border:4px solid #fff;background:#000}
#bar i{display:block;height:100%;background:var(--accent);width:100%}
#bar i.hot{background:var(--alarm)}
#note{left:40px;right:40px;top:1300px;text-align:center;font:800 100px/1 BSD,Impact,sans-serif;text-transform:uppercase}
.stamp{position:absolute;left:60px;top:760px;font:800 190px/1 BSD,Impact,sans-serif;color:#e2493e;border:14px solid #e2493e;padding:0 30px;transform:rotate(-9deg);background:rgba(16,23,21,.55);letter-spacing:.03em}
#end{inset:0;background:var(--bg);display:none;place-content:center;text-align:center;gap:26px}
#end h1{font:800 230px/.9 BSD,Impact,sans-serif;text-transform:uppercase}
#end p{font:700 56px/1.2 Arch,sans-serif}
#end .url{font:800 84px/1 BSD,Impact,sans-serif;color:var(--accent);letter-spacing:.02em;border:8px solid var(--accent);padding:14px 30px;display:inline-block}
</style>
<div id="head" class="abs"></div>
<div id="wallbox" class="abs"><img id="wimg"></div>
<div id="side" class="abs"></div>
<div id="note" class="abs" hidden></div>
<div id="timer" class="abs"><div id="num"></div></div>
<div id="bar" class="abs"><i id="fill"></i></div>
<div id="end" class="abs"></div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(DIR, 'compose.html');
  fs.writeFileSync(file, html);
  await page.goto('file://' + file);
  await page.evaluate(() => document.fonts.ready);
  const wall = 'data:image/png;base64,' + fs.readFileSync(path.join(DIR, 'wall.png')).toString('base64');
  const wallG = 'data:image/png;base64,' + fs.readFileSync(path.join(DIR, 'wall_guilty.png')).toString('base64');
  fs.mkdirSync(path.join(DIR, 'frames'), { recursive: true });
  const list = [];
  let n = 0;
  const snap = async dur => {
    const name = 'f' + String(n++).padStart(4, '0') + '.jpg';
    await page.screenshot({ path: path.join(DIR, 'frames', name), type: 'jpeg', quality: 92 });
    list.push(`file 'frames/${name}'\nduration ${dur.toFixed(3)}`);
  };
  const set = async o => page.evaluate(o2 => {
    const $ = s => document.querySelector(s);
    $('#end').style.display = 'none';
    for (const id of ['#head', '#wallbox', '#side', '#timer', '#bar']) $(id).style.display = '';
    $('#head').innerHTML = o2.head; $('#wimg').src = o2.wall; $('#side').innerHTML = o2.side;
    $('#num').textContent = o2.num || ''; $('#num').className = o2.hot ? 'hot' : '';
    $('#fill').style.width = (o2.frac === undefined ? 100 : Math.round(o2.frac * 1000) / 10) + '%'; $('#fill').className = o2.hot ? 'hot' : '';
    $('#bar').style.visibility = o2.noBar ? 'hidden' : 'visible';
    $('#note').hidden = !o2.note; $('#note').innerHTML = o2.note || '';
    $('#timer').style.display = o2.noNum ? 'none' : '';
  }, o);
  const stmtHtml = k => P.statements.map((s, i) => `<div class="st ${i < k ? '' : 'off'}">${esc(s.text)}</div>`).join('');

  // 1. hook
  await set({ head: `<small>LEVEL 1 \u00b7 NO LIARS</small>Can you find the ${word} in 20 seconds?`, wall, side: `<div class="big">One of these nine did it.</div><div class="big" style="color:var(--accent)">${P.statements.length} witnesses. Nobody lies.</div>`, num: 'READY?', noBar: true });
  await page.evaluate(() => { document.querySelector('#num').style.fontSize = '170px'; });
  await snap(2.4);
  await page.evaluate(() => { document.querySelector('#num').style.fontSize = ''; });

  // 2. the countdown, 5 frames a second
  const head = `<small>LEVEL 1 \u00b7 FIND THE ${word}</small>${esc(P.title)}`;
  for (let f = 0; f < 100; f++) {
    const elapsed = f * 0.2, left = 20 - elapsed;
    const shown = Math.min(P.statements.length, 1 + Math.floor(elapsed / 0.8));
    await set({ head, wall, side: stmtHtml(shown), num: String(Math.ceil(left - 1e-9)), frac: left / 20, hot: left <= 5 });
    await snap(0.2);
  }
  // 3. time up
  await set({ head, wall, side: stmtHtml(P.statements.length), noNum: true, note: `<span style="color:var(--alarm)">Time\u2019s up</span><br><span style="font-size:60px;color:#fff;font-family:Arch;font-weight:700;letter-spacing:.02em">Which suspect?</span>`, frac: 0, hot: true });
  await snap(0.8);
  // 4. reveal
  await set({ head: `<small>THE ANSWER</small>Suspect ${P.culprit + 1}`, wall: wallG, side: facts.map(t => `<div class="fact">${esc(t)}</div>`).join('') + `<div class="big" style="margin-top:10px">${esc(who.name)} did it.</div>`, noNum: true, noBar: true, note: `Only suspect ${P.culprit + 1} fits all five.` });
  await page.evaluate(() => { document.querySelector('#note').style.fontSize = '78px'; });
  await snap(3.4);
  // 5. end card
  await page.evaluate(([w]) => {
    const e = document.querySelector('#end'); e.style.display = 'grid';
    e.innerHTML = '<h1>Nine<br>Suspects</h1><p>A new case every day.</p><div><span class="url">ninesuspects.vercel.app</span></div><p style="color:var(--accent)">Link in bio. Comment your answer.</p>';
  }, [word]);
  await snap(3.2);
  list.push(list[list.length - 1].split('\n')[0]); // concat demuxer needs the last file repeated without a duration
  fs.writeFileSync(path.join(DIR, 'frames.txt'), list.join('\n') + '\n');
  await browser.close();
  console.log('frames:', n);
})().catch(e => { console.error(e); process.exit(1); });
