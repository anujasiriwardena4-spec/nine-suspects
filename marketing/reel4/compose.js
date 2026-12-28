/* Reel 4 frames (1080x1920): 2.4 s cold open, a 5 second countdown with one clue per second (the lineup crosses off
 * suspects as each clue lands), a short time-up beat, and an ending that stays on the answer. No link banner during
 * the puzzle; a small "link in bio" line appears only in the last second (optionally with a second line from the END_TAG env var, e.g. a cross-promo).
 *   NODE_PATH=$(npm root -g) node marketing/reel4/compose.js <puzzle dir with puzzle.json, wall.png, wall_1..5.png, wall_guilty.png> <hook dir with wall_guilty.png>
 * Writes frames4/*.jpg and frames4.txt (ffmpeg concat list) into the puzzle dir, and timing.json for the audio script. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = path.resolve(process.argv[2]), HOOKDIR = path.resolve(process.argv[3]);
const FONTS = 'file://' + path.resolve(__dirname, '../../fonts');
const P = JSON.parse(fs.readFileSync(path.join(DIR, 'puzzle.json'), 'utf8'));
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const N = P.statements.length, COUNT = N; // one clue per second
const HOOK = 72 / 30, UP = 0.45, REVEAL = 2.7, LINK = 1.0;
const who = P.suspects[P.culprit];
const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const leftCounts = P.steps.map(s => s.left.length);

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
#hookplate{left:30px;right:30px;display:none;text-align:center;font:800 168px/.9 BSD,Impact,sans-serif;text-transform:uppercase;color:var(--accent);background:rgba(16,23,21,.9);border:8px solid #fff;padding:22px 10px 18px;box-shadow:14px 14px 0 var(--accent);transform-origin:50% 0}
#hookplate small{display:block;font:800 64px/1.1 BSD,Impact,sans-serif;color:#fff;margin-top:12px;letter-spacing:.03em}
#flash{inset:0;background:#fff;opacity:0;pointer-events:none;z-index:9}
#head{left:40px;right:40px;top:215px;height:215px;font:800 90px/0.95 BSD,Impact,sans-serif;text-transform:uppercase;letter-spacing:.01em}
#head small{display:block;font:700 34px/1 Arch,sans-serif;letter-spacing:.14em;color:var(--accent);margin-bottom:14px}
#wallbox{left:30px;top:445px;width:580px;height:816px;border:6px solid #fff;box-shadow:12px 12px 0 var(--accent);overflow:hidden;background:#c3cfc4}
#wallbox img{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
#side{left:640px;top:445px;width:410px;height:816px;display:flex;flex-direction:column;gap:12px}
.st{background:var(--paper);color:var(--ink);border-left:12px solid #9aa79d;padding:12px 15px;font:400 28px/1.27 Cour,'Courier New',monospace;flex:0 0 auto;transform-origin:0 50%}
.st.new{border-left-color:var(--accent);background:#fff4bf}
.big{font:800 84px/.98 BSD,Impact,sans-serif;text-transform:uppercase}
.fact{font:400 30px/1.3 Cour,'Courier New',monospace;padding:14px 16px;background:var(--paper);color:var(--ink);border-left:12px solid var(--ok)}
#left{left:36px;top:1278px;font:800 58px/1 BSD,Impact,sans-serif;text-transform:uppercase;letter-spacing:.03em;color:var(--accent)}
#timer{left:0;right:0;top:1336px;height:240px;text-align:center}
#num{font:800 230px/1 BSD,Impact,sans-serif;color:var(--accent)}
#num.hot{color:var(--alarm)}
#bar{left:40px;right:40px;top:1590px;height:26px;border:4px solid #fff;background:#000}
#bar i{display:block;height:100%;background:var(--accent);width:100%}
#bar i.hot{background:var(--alarm)}
#note{left:40px;right:40px;top:1300px;text-align:center;font:800 112px/1 BSD,Impact,sans-serif;text-transform:uppercase}
#note span.sub{display:block;margin-top:14px;font:700 64px/1.1 Arch,sans-serif;text-transform:none;letter-spacing:.01em;color:#fff}
#link2{left:0;right:0;top:1585px;text-align:center;font:700 38px/1.45 Arch,sans-serif;letter-spacing:.05em;color:#fff;opacity:.85;display:none}
</style>
<div id="zoom" class="abs"><img id="zimg"></div>
<div id="head" class="abs"></div>
<div id="wallbox" class="abs"><img id="w1"><img id="w2" style="opacity:0"></div>
<div id="side" class="abs"></div>
<div id="left" class="abs"></div>
<div id="note" class="abs" hidden></div>
<div id="timer" class="abs"><div id="num"></div></div>
<div id="bar" class="abs"><i id="fill"></i></div>
<div id="hookplate" class="abs"></div>
<div id="link2" class="abs">${process.env.END_TAG ? esc(process.env.END_TAG) + '<br>' : ''}Play free \u00b7 link in bio</div>
<div id="flash" class="abs"></div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(DIR, 'compose4.html');
  fs.writeFileSync(file, html);
  await page.goto('file://' + file);
  await page.evaluate(() => document.fonts.ready);
  const walls = [img(path.join(DIR, 'wall.png'))];
  for (let k = 1; k <= N; k++) walls.push(img(path.join(DIR, `wall_${k}.png`)));
  const wallG = img(path.join(DIR, 'wall_guilty.png')), hookG = img(path.join(HOOKDIR, 'wall_guilty.png'));
  const out = path.join(DIR, 'frames4'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
  const list = []; let n = 0;
  const snap = async dur => {
    const name = 'h' + String(n++).padStart(4, '0') + '.jpg';
    await page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 92 });
    list.push(`file 'frames4/${name}'\nduration ${dur.toFixed(4)}`);
  };
  const stmts = (shown, newIdx) => P.statements.slice(0, shown).map((s, i) => `<div class="st ${i === newIdx ? 'new' : ''}" id="st${i}">${esc(s.text)}</div>`).join('');

  // 1. cold open at 30 fps: three hard punch-ins on faces, slam to the stamped wall, hold
  const cells = [[0, 0], [1, 1], [2, 2]];
  const hookFrame = f => page.evaluate(([f, cells, hookG]) => {
    const $ = s => document.querySelector(s), z = $('#zoom'), zi = $('#zimg'), plate = $('#hookplate'), fl = $('#flash');
    for (const id of ['#head', '#wallbox', '#side', '#timer', '#bar', '#left']) $(id).style.display = 'none';
    $('#note').hidden = true; $('#link2').style.display = 'none';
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
      plate.innerHTML = 'Find the thief<small>9 suspects \u00b7 5 clues \u00b7 5 seconds</small>';
    }
    zi.style.width = Wd + 'px'; zi.style.height = (Wd * NH / NW) + 'px'; zi.style.left = left + 'px'; zi.style.top = top + 'px';
    fl.style.opacity = flash;
  }, [f, cells, hookG]);
  for (let f = 0; f < 26; f++) { await hookFrame(f); await snap(1 / 30); }
  await hookFrame(26); await snap(HOOK - 26 / 30);

  // 2. the countdown at 15 fps: one clue per second, the lineup crosses off suspects as each clue lands
  const layout = o => page.evaluate(o2 => {
    const $ = s => document.querySelector(s);
    $('#zoom').style.display = 'none'; $('#hookplate').style.display = 'none'; $('#flash').style.opacity = 0; $('#link2').style.display = o2.link ? 'block' : 'none';
    for (const id of ['#head', '#wallbox', '#side']) $(id).style.display = '';
    $('#timer').style.display = o2.noNum ? 'none' : ''; $('#bar').style.display = o2.noBar ? 'none' : ''; $('#left').style.display = o2.leftText ? '' : 'none';
    $('#head').innerHTML = o2.head; $('#side').innerHTML = o2.side; $('#left').textContent = o2.leftText || '';
    $('#w1').src = o2.a; $('#w2').src = o2.b || o2.a; $('#w2').style.opacity = o2.mix || 0;
    $('#num').textContent = o2.num || ''; $('#num').className = o2.hot ? 'hot' : '';
    $('#fill').style.width = (Math.round((o2.frac === undefined ? 1 : o2.frac) * 1000) / 10) + '%'; $('#fill').className = o2.hot ? 'hot' : '';
    $('#note').hidden = !o2.note; $('#note').innerHTML = o2.note || '';
    if (o2.popIdx !== undefined) { const el = document.getElementById('st' + o2.popIdx); if (el) el.style.transform = 'scale(' + o2.pop + ')'; }
  }, o);
  const FPS = 15;
  for (let f = 0; f < COUNT * FPS; f++) {
    const t = f / FPS, k = Math.min(N - 1, Math.floor(t)), age = t - k, left = COUNT - t;
    const mix = Math.min(1, age / 0.3);
    await layout({
      head: `<small>CLUE ${k + 1} OF ${N} \u00b7 FIND THE ${P.word.toUpperCase()}</small>${esc(P.title)}`,
      side: stmts(k + 1, k), a: walls[k], b: walls[k + 1], mix, popIdx: k, pop: age < 0.2 ? 0.9 + 0.1 * (age / 0.2) : 1,
      leftText: leftCounts[k] === 1 ? 'one left' : leftCounts[k] + ' left',
      num: String(Math.max(1, COUNT - Math.floor(t))), frac: left / COUNT, hot: left <= 2,
    });
    // after the crossfade, hold the finished stage as the "from" image so the next fade starts clean
    await snap(1 / FPS);
  }
  // 3. time up
  await layout({ head: `<small>CLUE ${N} OF ${N} \u00b7 FIND THE ${P.word.toUpperCase()}</small>${esc(P.title)}`, side: stmts(N, -1), a: walls[N], noNum: true, noBar: true, leftText: 'one left',
    note: '<span style="color:var(--alarm)">Time\u2019s up</span>' });
  await snap(UP);
  // 4. the answer, then the same frame with a quiet link line for the very last second
  const reveal = link => layout({ head: `<small>THE ANSWER</small>Suspect ${P.culprit + 1}`, a: wallG, noNum: true, noBar: true, link,
    side: `<div class="big" style="margin-top:6px">${esc(who.name)}</div><div class="fact">Five clues, one suspect left.</div>`,
    note: `Did you get ${P.culprit + 1}?<span class="sub">Comment your time!</span>` });
  await reveal(false); await snap(REVEAL);
  await reveal(true); await snap(LINK);
  list.push(list[list.length - 1].split('\n')[0]);
  fs.writeFileSync(path.join(DIR, 'frames4.txt'), list.join('\n') + '\n');
  fs.writeFileSync(path.join(DIR, 'timing.json'), JSON.stringify({ HOOK, COUNT, UP, REVEAL, LINK, total: HOOK + COUNT + UP + REVEAL + LINK, clues: N }));
  await browser.close();
  console.log('frames:', n, 'total s:', (HOOK + COUNT + UP + REVEAL + LINK).toFixed(2));
})().catch(e => { console.error(e); process.exit(1); });
