/* Reel 6 frames (1080x1920, 30 fps): "five witnesses" with cartoon witnesses. Our own format: nine suspects on the real game wall, five
 * cartoon witnesses each give one clue (lip-synced to their own voice) and the clue is pinned as a note, but the wall stays untouched
 * while you think. Then a 5 second countdown, and the clues cross suspects off the wall one by one until one is left and stamped.
 * The cold open reuses reel 4's punch-in frames (rendered by marketing/reel4/compose.js for the same case).
 *   NODE_PATH=$(npm root -g) node marketing/reel6/compose.js <puzzle dir (puzzle.json + wall*.png)> <hook frames dir (h0000..h0026.jpg)> <voice dir (lines.json)> <out dir> [--test]
 * END_TAG env var adds a second line to the last second. Writes <out>/frames/f%04d.jpg and <out>/timing.json. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const Figures = require('../../figures.js');
const PD = path.resolve(process.argv[2]), HD = path.resolve(process.argv[3]), VD = path.resolve(process.argv[4]), OUT = path.resolve(process.argv[5]), TEST = process.argv.includes('--test');
const FONTS = 'file://' + path.resolve(__dirname, '../../fonts');
const P = JSON.parse(fs.readFileSync(path.join(PD, 'puzzle.json'), 'utf8')), LINES = JSON.parse(fs.readFileSync(path.join(VD, 'lines.json'), 'utf8'));
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, 'lines.json'), 'utf8'));
const N = P.statements.length, who = P.suspects[P.culprit], left = P.steps.map(s => s.left.length);
if (N !== 5) throw new Error('this layout is built for 5 witnesses');
if (!/two/i.test(SPEC.r2.text) || P.culprit !== 1) throw new Error('r2 must name the culprit: ' + SPEC.r2.text + ' vs suspect ' + (P.culprit + 1));
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

// ---- timeline ----
const L = n => LINES[n].dur, cue = {}, T = {};
const HOOKN = Math.ceil(Math.max(2.4, L('h1') + 0.2) * 30), HOOK = HOOKN / 30;
let t = HOOK; T.clues = t;
for (let i = 1; i <= 5; i++) { cue['w' + i] = t; t += L('w' + i) + 0.18; }
cue.n2 = t; t += L('n2') + 0.12; T.cd = t; t += 5; T.up = t; t += 0.45;
cue.r1 = t; T.steps = t + 0.15; const STEP = 0.5; t = T.steps + 5 * STEP + 0.25;
T.stamp = t; cue.r2 = t; t += L('r2') + 0.3; cue.r3 = t; T.end = t + L('r3') + 1.1; T.link = T.end - 1.0;
const TOTAL = Math.ceil(T.end * 30) / 30;
cue.h1 = 0.05;

const CAST = [
  { skin: '#e8b88a', coat: 'purple', hair: 'brown', hat: 'none', glasses: 'no', hold: 'nothing' },
  { skin: '#8d5a3b', coat: 'yellow', hair: 'black', hat: 'beanie', glasses: 'yes', hold: 'nothing' },
  { skin: '#f2c9a0', coat: 'green', hair: 'blonde', hat: 'none', glasses: 'yes', hold: 'nothing' },
  { skin: '#c68a5b', coat: 'red', hair: 'gray', hat: 'cap', glasses: 'no', hold: 'nothing' },
  { skin: '#6b4226', coat: 'blue', hair: 'black', hat: 'tophat', glasses: 'no', hold: 'nothing' },
];
const fig = i => {
  let s = Figures.suspect(CAST[i]);
  const re = /<path d="M44 71\.4[^>]*\/><path d="M43 71Q50 76 57 71"[^>]*\/>/;
  if (!re.test(s)) throw new Error('mouth not found in the figure');
  s = s.replace(re, '<path class="mouth" d="M44 71.4Q50 74.6 56 71.4Q50 74.4 44 71.4Z" fill="#b24f46" stroke="#6b2d25" stroke-width="1.1" stroke-linejoin="round"/>');
  const lid = x => `<ellipse class="lid" cx="${x}" cy="58" rx="4.5" ry="0" fill="${CAST[i].skin}"/>`;
  return s.replace('</svg>', lid(42) + lid(58) + '</svg>');
};
const D = { T, cue, TOTAL, HOOK, N, left, culprit: P.culprit, WHO: who.name, WORD: P.word.toUpperCase(), TITLE: P.title,
  SAY: [1, 2, 3, 4, 5].map(i => SPEC['w' + i].text), CLUE: P.statements.map(s => s.text), FIG: CAST.map((c, i) => fig(i)),
  ENV: Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, v.env])), STEP, TAG: process.env.END_TAG || '' };
const WALLS = [img(path.join(PD, 'wall.png'))]; for (let k = 1; k <= 5; k++) WALLS.push(img(path.join(PD, `wall_${k}.png`))); WALLS.push(img(path.join(PD, 'wall_guilty.png')));

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:BSD;font-weight:800;src:url(${FONTS}/big-shoulders-display-latin-800-normal.woff2)}
@font-face{font-family:Arch;font-weight:400;src:url(${FONTS}/archivo-latin-400-normal.woff2)}
@font-face{font-family:Arch;font-weight:700;src:url(${FONTS}/archivo-latin-700-normal.woff2)}
@font-face{font-family:Cour;font-weight:400;src:url(${FONTS}/courier-prime-latin-400-normal.woff2)}
:root{--bg:#101715;--paper:#fbfcf7;--ink:#1b2521;--accent:#f0c000;--alarm:#e2493e;--ok:#3fbf7f}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;background:var(--bg);color:#fff;font-family:Arch,system-ui,sans-serif;position:relative;overflow:hidden}
.a{position:absolute}
#head{left:40px;right:40px;top:200px;font:800 84px/.95 BSD,Impact,sans-serif;text-transform:uppercase}
#head small{display:block;font:700 32px/1 Arch,sans-serif;letter-spacing:.14em;color:var(--accent);margin-bottom:12px}
#wallbox{left:40px;top:360px;width:560px;height:788px;border:6px solid #fff;box-shadow:12px 12px 0 var(--accent);overflow:hidden;background:#c3cfc4}
#wallbox img{position:absolute;left:0;top:0;width:100%;height:100%}
#notes{left:632px;top:360px;width:408px;display:flex;flex-direction:column;gap:10px}
.note{background:var(--paper);color:var(--ink);border-left:12px solid #9aa79d;padding:9px 14px 10px;font:400 26px/1.22 Cour,'Courier New',monospace;opacity:0}
.note b{display:block;font:700 20px/1 Arch,sans-serif;letter-spacing:.14em;color:#5b6b61;margin-bottom:5px}
.note.on{border-left-color:var(--accent);background:#fff4bf}
#left{left:632px;top:1108px;font:800 64px/1 BSD,Impact,sans-serif;text-transform:uppercase;letter-spacing:.03em;color:var(--accent)}
#spk{left:50px;top:1190px;width:300px;height:300px;border:7px solid #fff;border-radius:28px;overflow:hidden;background:radial-gradient(90% 90% at 50% 25%,#35574b,#16261f);box-shadow:10px 10px 0 var(--accent)}
#spk .fg{position:absolute;left:5px;top:-34px;width:280px}
#spk .tag{position:absolute;left:0;right:0;bottom:0;background:rgba(5,10,8,.8);text-align:center;font:800 36px/1 BSD,Impact,sans-serif;letter-spacing:.08em;padding:8px 0 6px}
#bub{left:390px;top:1196px;width:530px;height:288px;background:var(--paper);color:var(--ink);border:6px solid #fff;border-radius:30px;padding:16px 22px;display:flex;align-items:center;font:800 60px/1 BSD,Impact,sans-serif;text-transform:uppercase}
#bub::before{content:"";position:absolute;left:-30px;top:110px;border:22px solid transparent;border-right-color:#fff;border-left:0}
#bub::after{content:"";position:absolute;left:-18px;top:116px;border:16px solid transparent;border-right-color:var(--paper);border-left:0}
#cap{left:40px;width:900px;top:1200px;text-align:center;text-transform:uppercase;font-family:BSD,Impact,sans-serif;font-weight:800;text-shadow:0 5px 0 rgba(0,0,0,.55)}
#cap .l1{display:block;color:#fff;line-height:1}
#cap .l2{display:block;color:var(--accent);line-height:1}
#cap small{display:block;font:700 34px/1 Arch,sans-serif;letter-spacing:.12em;color:#fff;margin-bottom:10px;opacity:.9}
#num{left:0;right:0;top:1175px;width:1000px;text-align:center;font:800 230px/1 BSD,Impact,sans-serif;color:var(--accent);text-shadow:0 7px 0 rgba(0,0,0,.5)}
#bar{left:120px;width:760px;top:1450px;height:24px;border:4px solid #fff;background:#000;border-radius:14px;overflow:hidden}
#bar i{display:block;height:100%;background:var(--accent)}
#link{left:0;width:940px;top:1555px;text-align:center;font:700 38px/1.45 Arch,sans-serif;letter-spacing:.05em;opacity:0}
#flash{inset:0;background:#fff;opacity:0}
</style>
<div id="head" class="a"></div>
<div id="wallbox" class="a"><img id="w1"><img id="w2" style="opacity:0"></div>
<div id="notes" class="a"></div>
<div id="left" class="a"></div>
<div id="spk" class="a"><div class="fg"></div><div class="tag"></div></div>
<div id="bub" class="a"><span id="btxt"></span></div>
<div id="cap" class="a"></div><div id="num" class="a"></div><div id="bar" class="a"><i></i></div>
<div id="link" class="a"></div><div id="flash" class="a"></div>`;

const pageJs = `
const D = ${JSON.stringify(D)}, WALLS = ${JSON.stringify(WALLS)};
const ease = { out: x => 1 - Math.pow(1 - x, 3), back: x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); } };
const $ = s => document.querySelector(s), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const T = D.T, cue = D.cue;
$('#head').innerHTML = '<small>CASE FILE \\u00b7 FIND THE ' + D.WORD + '</small>' + D.TITLE;
$('#notes').innerHTML = D.CLUE.map((c, i) => '<div class="note" id="n' + i + '"><b>WITNESS ' + (i + 1) + '</b>' + c + '</div>').join('');
const notes = D.CLUE.map((c, i) => $('#n' + i));
$('#spk .fg').innerHTML = D.FIG.map((f, i) => '<div class="a" style="inset:0;left:0;top:0;width:280px" data-i="' + i + '">' + f + '</div>').join('');
const figs = [...document.querySelectorAll('#spk .fg > div')];
function mouth(svg, o) { const p = svg.querySelector('.mouth'); if (!p) return; const lo = 74.6 + 11 * o, up = 74.4 - 2.4 * o; p.setAttribute('d', 'M44 71.4Q50 ' + lo.toFixed(2) + ' 56 71.4Q50 ' + up.toFixed(2) + ' 44 71.4Z'); p.setAttribute('fill', 'rgb(' + Math.round(178 - 88 * o) + ',' + Math.round(79 - 52 * o) + ',' + Math.round(70 - 44 * o) + ')'); }
function blink(root, t, seed) { const ph = ((t * 0.9 + seed * 0.37) % 3.1), v = ph < 0.13 ? Math.sin(Math.PI * ph / 0.13) * 3.5 : 0; root.querySelectorAll('.lid').forEach(e => e.setAttribute('ry', v.toFixed(2))); }
function env(name, t) { const e = D.ENV[name]; if (!e || t < cue[name]) return 0; const i = Math.floor((t - cue[name]) * 30); return i < e.length ? e[i] : 0; }
function fit(el, max) { let fs = max; el.style.fontSize = fs + 'px'; while (fs > 30 && el.scrollHeight > el.clientHeight + 1) { fs -= 2; el.style.fontSize = fs + 'px'; } }
let lastTxt = '';
function wall(a, b, mix) { $('#w1').src = WALLS[a]; $('#w2').src = WALLS[b]; $('#w2').style.opacity = mix; }
function render(t) {
  const clues = t < T.cd, cd = t >= T.cd && t < T.up, up = t >= T.up && t < T.up + 0.45, rev = t >= cue.r1;
  // witness panel: the latest witness who has started speaking, until the countdown caption takes over
  let wi = -1; for (let i = 0; i < 5; i++) if (t >= cue['w' + (i + 1)]) wi = i;
  const showSpk = wi >= 0 && t < cue.n2;
  $('#spk').style.display = showSpk ? 'block' : 'none'; $('#bub').style.display = showSpk ? 'flex' : 'none';
  if (showSpk) {
    const a = cue['w' + (wi + 1)], k = clamp((t - a) / 0.2, 0, 1), talk = env('w' + (wi + 1), t);
    figs.forEach((f, i) => f.style.display = i === wi ? 'block' : 'none');
    mouth(figs[wi].querySelector('svg'), talk); blink(figs[wi], t, wi);
    $('#spk').style.transform = 'scale(' + (0.8 + 0.2 * ease.back(k)) + ') translateY(' + (-talk * 6) + 'px)'; $('#spk').style.opacity = Math.min(1, k * 2);
    $('#spk .tag').textContent = 'WITNESS ' + (wi + 1);
    const txt = D.SAY[wi]; if (txt !== lastTxt) { $('#btxt').textContent = txt; lastTxt = txt; fit($('#bub'), 68); }
    $('#bub').style.transform = 'scale(' + (0.9 + 0.1 * ease.back(k)) + ')'; $('#bub').style.opacity = Math.min(1, k * 2);
  }
  // notes pin up as each witness speaks; the newest one is highlighted until the next
  notes.forEach((n, i) => {
    const a = cue['w' + (i + 1)], k = clamp((t - a) / 0.25, 0, 1); n.style.opacity = k; n.style.transform = 'translateX(' + ((1 - ease.out(k)) * 50) + 'px)';
    let on = !rev && t >= a && (i === 4 || t < cue['w' + (i + 2)]) && t < cue.n2;
    if (rev) { const s0 = T.steps + i * D.STEP; on = t >= s0 && t < s0 + D.STEP + 0.12; }
    n.classList.toggle('on', on);
  });
  // wall: untouched until the reveal, then crossfade through the real game's crossed-off walls, then the stamp
  let a = 0, b = 0, mix = 0, cnt = '';
  if (rev) {
    const x = (t - T.steps) / D.STEP, k = clamp(Math.floor(x), 0, 4), f = clamp(x - k, 0, 1);
    if (t < T.steps) { a = 0; b = 0; } else if (x < 5) { a = k; b = k + 1; mix = ease.out(clamp(f / 0.6, 0, 1)); cnt = D.left[k] + ' LEFT'; } else { a = 5; b = 5; cnt = 'ONE LEFT'; }
    if (t >= T.stamp) { a = 5; b = 6; mix = clamp((t - T.stamp) / 0.12, 0, 1); cnt = ''; }
  }
  wall(a, b, mix); $('#left').textContent = cnt;
  const sh = t >= T.stamp && t < T.stamp + 0.35 ? Math.sin((t - T.stamp) * 90) * 12 * (1 - (t - T.stamp) / 0.35) : 0; $('#wallbox').style.transform = 'translateX(' + sh + 'px)';
  $('#flash').style.opacity = t >= T.stamp && t < T.stamp + 0.1 ? 0.45 * (1 - (t - T.stamp) / 0.1) : 0;
  // caption / countdown / reveal text
  const cap = $('#cap'), num = $('#num'), bar = $('#bar'); let h = '';
  if (t >= cue.n2 && t < T.cd) h = '<span class="l1" style="font-size:104px">YOU\\u2019VE GOT</span><span class="l2" style="font-size:104px">5 SECONDS.</span>';
  else if (t >= T.stamp && t < cue.r3) h = '<small>THE THIEF</small><span class="l2" style="font-size:96px">SUSPECT ' + (D.culprit + 1) + '</span><span class="l1" style="font-size:70px">' + D.WHO.toUpperCase() + '</span>';
  else if (t >= cue.r3) h = '<span class="l1" style="font-size:96px">DID YOU GET ' + (D.culprit + 1) + '?</span><span class="l2" style="font-size:88px">COMMENT YOUR TIME.</span>';
  cap.style.display = h ? 'block' : 'none'; if (h) { cap.innerHTML = h; const base = t >= cue.r3 ? cue.r3 : t >= T.stamp ? T.stamp : cue.n2, kk = clamp((t - base) / 0.14, 0, 1); cap.style.opacity = kk; cap.style.transform = 'scale(' + (0.9 + 0.1 * ease.back(kk)) + ')'; }
  num.style.display = (cd || up) ? 'block' : 'none'; bar.style.display = cd ? 'block' : 'none';
  if (cd) { const n = 5 - Math.floor(t - T.cd), ph = (t - T.cd) % 1, hot = n <= 2; num.textContent = n; num.style.fontSize = '230px'; num.style.color = hot ? 'var(--alarm)' : 'var(--accent)'; num.style.transform = 'scale(' + (1 + 0.22 * Math.pow(1 - ph, 3)) + ')'; bar.firstChild.style.width = (100 * (1 - (t - T.cd) / 5)) + '%'; bar.firstChild.style.background = hot ? 'var(--alarm)' : 'var(--accent)'; }
  if (up) { num.textContent = 'TIME\\u2019S UP'; num.style.color = 'var(--alarm)'; num.style.fontSize = '160px'; num.style.transform = 'translateX(' + (Math.sin(t * 80) * 8 * (1 - (t - T.up) / 0.45)) + 'px)'; }
  const ln = $('#link'); ln.innerHTML = (D.TAG ? D.TAG + '<br>' : '') + 'Play free \\u00b7 link in bio'; ln.style.opacity = clamp((t - T.link) / 0.3, 0, 1) * 0.88;
}
window.render = render;
`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(OUT, 'reel6.html'); fs.writeFileSync(file, html + '<script>' + pageJs + '</script>');
  await page.goto('file://' + file); await page.evaluate(() => document.fonts.ready);
  fs.writeFileSync(path.join(OUT, 'timing.json'), JSON.stringify({ T, cue, total: TOTAL, hook: HOOK, step: STEP }));
  if (TEST) {
    const times = [cue.w1 + 0.9, cue.w2 + 0.8, cue.w5 + 1.2, cue.n2 + 0.6, T.cd + 1.5, T.up + 0.2, T.steps + 0.6, T.steps + 2.2, T.stamp + 0.25, T.stamp + 1.0, cue.r3 + 0.6, T.end - 0.4];
    for (let i = 0; i < times.length; i++) { await page.evaluate(x => window.render(x), times[i]); await page.screenshot({ path: path.join(OUT, 'test_' + String(i).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 90 }); }
    console.log('test frames; total', TOTAL.toFixed(2), 'hook', HOOK.toFixed(2));
  } else {
    const fr = path.join(OUT, 'frames'); fs.rmSync(fr, { recursive: true, force: true }); fs.mkdirSync(fr);
    const nm = f => 'f' + String(f).padStart(4, '0') + '.jpg';
    for (let f = 0; f < HOOKN; f++) fs.copyFileSync(path.join(HD, 'h' + String(Math.min(f, 26)).padStart(4, '0') + '.jpg'), path.join(fr, nm(f)));
    const n = Math.round(TOTAL * 30);
    for (let f = HOOKN; f < n; f++) { await page.evaluate(x => window.render(x), f / 30); await page.screenshot({ path: path.join(fr, nm(f)), type: 'jpeg', quality: 92 }); }
    console.log('frames', n, 'total', TOTAL.toFixed(2));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
