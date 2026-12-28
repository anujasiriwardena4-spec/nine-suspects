/* Touchline story reel frames (1080x1920, 30 fps): "Pick 01". A coach talks, three legends' stats appear, a 5 second countdown, then the
 * reveal. The reveal is computed with the game's own overall() so the numbers are the game's, not ours: an average striker (70 in
 * everything) steals one stat. Instagram safe zones kept clear; ends on the answer with a small link line in the last second.
 *   NODE_PATH=$(npm root -g) node marketing/touchline/story.js <dir with lines.json> <@fontsource dir> <touchline engine.js> [--test]
 * Writes <dir>/frames/f%04d.jpg (or <dir>/test_*.jpg with --test) and <dir>/timing.json for the audio script. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const Figures = require('../../figures.js');
const DIR = path.resolve(process.argv[2]), FS = path.resolve(process.argv[3]), ENG = require(path.resolve(process.argv[4])), TEST = process.argv.includes('--test');
const LINES = JSON.parse(fs.readFileSync(path.join(DIR, 'lines.json'), 'utf8'));
// ---- the numbers, from the game ----
const OPT = [ // legend, stat key, label, value (all from js/data.js)
  { who: 'MESSI', key: 'dribbling', label: 'DRIBBLING', val: 99 },
  { who: 'XAVI', key: 'passing', label: 'PASSING', val: 98 },
  { who: 'HAALAND', key: 'shooting', label: 'SHOOTING', val: 97 },
];
const base = () => ({ pos: 'FW', attrs: { pace: 70, shooting: 70, passing: 70, dribbling: 70, defending: 70, physical: 70, vision: 70, composure: 70 } });
const BASE = ENG.overall(base());
OPT.forEach(o => { const p = base(); p.attrs[o.key] = o.val; o.ovr = ENG.overall(p); o.gain = o.ovr - BASE; });
const WIN = OPT.reduce((b, o, i) => o.gain > OPT[b].gain ? i : b, 0);
const WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
// the spoken line must say exactly what the game computed
const spoken = OPT.slice().sort((a, b) => b.gain - a.gain).map(o => `${o.gain === 0 ? 'zero' : 'plus ' + WORD[o.gain]} for ${o.who[0] + o.who.slice(1).toLowerCase()}`);
const lineR3 = LINES.r3 && require('fs').readFileSync(path.join(__dirname, 'lines-pick1.json'), 'utf8');
const r3 = JSON.parse(lineR3).r3.text.toLowerCase().replace(/[.,]/g, '').replace(/\band\b /g, '');
if (r3 !== spoken.join(' ').toLowerCase()) throw new Error('voice says "' + r3 + '" but the game says "' + spoken.join(' ') + '"');
if (JSON.parse(lineR3).r2.text.toLowerCase().replace('.', '') !== OPT[WIN].label.toLowerCase()) throw new Error('r2 is not the winning stat');
const ORDER = OPT.map((o, i) => i).sort((a, b) => OPT[b].gain - OPT[a].gain); // reveal order = the order the voice reads them

// ---- timeline (seconds) ----
let t = 0.12; const cue = {}, T = {}, L = n => LINES[n].dur;
const say = (n, gap) => { cue[n] = t; t += L(n) + gap; };
T.s1 = 0; say('n1', .1); say('n2', .45);
T.s2 = t; say('c1', .1); say('c2', .4);
T.s3 = t; t += .1; say('n3', .4);
say('n4', .2); T.cd = t; t += 5; T.up = t; t += .45;
say('r1', .3); T.rev = t; say('r2', .3); say('r3', .3); say('r4', 0);
T.end = t + 1.3; T.link = T.end - 1.0;
const TOTAL = Math.ceil(T.end * 30) / 30;
const CARD_AT = [0, 0.30, 0.60].map(f => cue.n3 + f * L('n3'));          // cards land with the names being read
const CHIP_AT = [0, 0.34, 0.67].map(f => cue.r3 + f * L('r3'));          // chips land with the numbers being read

const coach = (() => {
  let s = Figures.suspect({ skin: '#d9a066', coat: 'blue', hair: 'gray', hat: 'cap', glasses: 'no', hold: 'nothing' });
  const re = /<path d="M44 71\.4[^>]*\/><path d="M43 71Q50 76 57 71"[^>]*\/>/;
  if (!re.test(s)) throw new Error('mouth not found in the figure');
  s = s.replace(re, '<path class="mouth" d="M44 71.4Q50 74.6 56 71.4Q50 74.4 44 71.4Z" fill="#b24f46" stroke="#6b2d25" stroke-width="1.1" stroke-linejoin="round"/>');
  const lid = x => `<ellipse class="lid" cx="${x}" cy="58" rx="4.5" ry="0" fill="#d9a066"/>`;
  return s.replace('</svg>', lid(42) + lid(58) + '</svg>');
})();
const CAPS = [
  [cue.n1, cue.n2, '', '89TH MINUTE.', '0-0.'], [cue.n2, T.s2, '', 'YOUR STRIKER', 'IS AVERAGE.'],
  [cue.c1, cue.c2, 'COACH', 'I CAN STEAL ONE STAT', 'FROM A LEGEND.'], [cue.c2, T.s3, 'COACH', 'WHICH ONE MAKES', 'A STRIKER BETTER?'],
  [cue.n4, T.cd, '', "YOU'VE GOT", '5 SECONDS.'],
  [cue.r1, T.rev, '', '', 'THE ANSWER WAS...'], [cue.r2, cue.r3, 'THE ANSWER', '', OPT[WIN].label + '.'],
  [cue.r3, cue.r4, 'IN TOUCHLINE', 'PASSING ADDS ZERO', 'FOR A STRIKER.'],
  [cue.r4, T.end + 1, '', 'DID YOU GET IT?', 'COMMENT YOUR TIME.'],
];
const D = { T, cue, CAPS, OPT, WIN, BASE, ORDER, CARD_AT, CHIP_AT, TOTAL, COACH: coach, ENV: Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, v.env])) };
const F = 'file://' + FS;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:BC;font-weight:800;src:url(${F}/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2)}
@font-face{font-family:Inter;font-weight:700;src:url(${F}/inter/files/inter-latin-700-normal.woff2)}
@font-face{font-family:Inter;font-weight:600;src:url(${F}/inter/files/inter-latin-600-normal.woff2)}
:root{--acc:#35e07f;--gold:#f7c948;--bad:#f87171;--ink:#060b08;--txt:#e9f3ec}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;overflow:hidden;position:relative;background:#060b08;color:var(--txt);font-family:Inter,sans-serif}
.a{position:absolute}
#bg{inset:0;background:radial-gradient(120% 60% at 50% 12%,#14472c 0%,#0a2a1b 50%,#060b08 100%)}
#lines{inset:0;width:1080px;height:1920px}
#pill{left:50%;top:148px;transform:translateX(-50%);white-space:nowrap;padding:12px 34px;border:4px solid var(--acc);border-radius:999px;font:800 42px/1 BC,Impact,sans-serif;letter-spacing:.1em;background:rgba(6,11,8,.7)}
#pill i{font-style:normal;color:var(--acc);margin-left:14px}
#clock{left:0;right:0;top:300px;text-align:center;font:800 270px/1 BC,Impact,sans-serif;letter-spacing:.02em;text-shadow:0 0 40px rgba(53,224,127,.35),0 8px 0 rgba(0,0,0,.5)}
#score{left:0;right:0;top:600px;text-align:center;font:800 200px/1 BC,Impact,sans-serif;color:var(--gold);text-shadow:0 7px 0 rgba(0,0,0,.5)}
#teams{left:0;right:0;top:830px;display:flex;justify-content:center;gap:330px;font:700 40px/1 Inter,sans-serif;letter-spacing:.2em;color:#9bd9b6}
#avg{left:240px;top:930px;width:600px;height:300px;border:7px solid #fff;border-radius:30px;background:linear-gradient(160deg,#1c5a39,#0e2a1d);box-shadow:12px 12px 0 var(--acc);text-align:center;padding-top:26px}
#avg b{display:block;font:700 34px/1 Inter,sans-serif;letter-spacing:.2em;color:#cfeedd}
#avg em{display:block;font:800 190px/1 BC,Impact,sans-serif;font-style:normal;color:#fff;margin-top:2px}
#avg small{display:block;font:700 30px/1 Inter,sans-serif;letter-spacing:.14em;color:var(--acc)}
.head{left:40px;right:40px;text-align:center;font:800 112px/.95 BC,Impact,sans-serif;text-transform:uppercase;text-shadow:0 5px 0 rgba(0,0,0,.45)}
.head small{display:block;margin-top:14px;font:700 38px/1.1 Inter,sans-serif;letter-spacing:.1em;color:var(--gold)}
#big{left:150px;top:250px;width:780px;height:880px;border:8px solid #fff;border-radius:34px;overflow:hidden;background:radial-gradient(85% 70% at 50% 28%,#2f7a4f,#0e2a1d);box-shadow:16px 16px 0 var(--acc)}
#big svg{position:absolute;left:40px;top:6px;width:700px;height:auto}
#big .tag{position:absolute;left:24px;bottom:24px;background:#fff;color:var(--ink);padding:10px 26px 8px;border:5px solid var(--ink);font:800 62px/1 BC,Impact,sans-serif;letter-spacing:.06em}
.opt{width:400px}
.card{position:relative;width:400px;height:280px;border:6px solid #fff;border-radius:26px;overflow:hidden;background:linear-gradient(160deg,#1c5a39,#0c2519);box-shadow:10px 10px 0 rgba(0,0,0,.4);text-align:center}
.card .lab{display:block;margin-top:20px;font:700 30px/1 Inter,sans-serif;letter-spacing:.16em;color:#cfeedd}
.card .val{display:block;margin-top:2px;font:800 164px/1 BC,Impact,sans-serif;color:var(--gold);text-shadow:0 6px 0 rgba(0,0,0,.4)}
.card .tag{position:absolute;left:0;right:0;bottom:0;background:rgba(5,10,8,.8);font:800 42px/1 BC,Impact,sans-serif;letter-spacing:.1em;padding:9px 0 8px}
.chip{width:400px;margin-top:-6px;background:#fff;color:var(--ink);border:5px solid #fff;border-top:0;border-radius:0 0 22px 22px;padding:10px 12px 8px;text-align:center;opacity:0}
.chip b{display:block;font:800 74px/1 BC,Impact,sans-serif}
.chip small{display:block;font:700 28px/1.1 Inter,sans-serif;letter-spacing:.06em;color:#34493d}
#cap{left:140px;width:800px;bottom:440px;text-align:center;text-transform:uppercase;font-family:BC,Impact,sans-serif;font-weight:800;text-shadow:0 5px 0 rgba(0,0,0,.55),0 0 24px rgba(0,0,0,.55)}
#cap .lab{display:block;font:700 40px/1 Inter,sans-serif;letter-spacing:.14em;color:#fff;opacity:.9;margin-bottom:12px}
#cap .l1{display:block;color:#fff;line-height:.98}
#cap .l2{display:block;color:var(--gold);line-height:.98}
#num{left:0;right:0;top:1208px;text-align:center;font:800 250px/1 BC,Impact,sans-serif;color:var(--gold);text-shadow:0 7px 0 rgba(0,0,0,.5)}
#bar{left:120px;width:760px;top:1478px;height:24px;border:4px solid #fff;background:#000;border-radius:14px;overflow:hidden}
#bar i{display:block;height:100%;background:var(--gold)}
#link{left:0;width:940px;top:1452px;text-align:center;font:700 40px/1 Inter,sans-serif;letter-spacing:.08em;opacity:0}
#flash{inset:0;background:#fff;opacity:0}
</style>
<div id="bg" class="a"></div>
<svg id="lines" class="a" viewBox="0 0 1080 1920"><g stroke="#fff" stroke-opacity=".09" stroke-width="6" fill="none"><circle cx="540" cy="1010" r="300"/><line x1="0" y1="1010" x2="1080" y2="1010"/><rect x="190" y="1560" width="700" height="400"/></g><g fill="#fff" fill-opacity=".035"><rect y="0" width="1080" height="240"/><rect y="480" width="1080" height="240"/><rect y="960" width="1080" height="240"/><rect y="1440" width="1080" height="240"/></g></svg>
<div id="pill" class="a">TOUCHLINE <i>PICK 01</i></div>
<div id="s1"><div id="clock" class="a">89:00</div><div id="score" class="a">0 - 0</div><div id="teams" class="a"><span>HOME</span><span>AWAY</span></div>
<div id="avg" class="a"><b>YOUR STRIKER</b><em>${BASE}</em><small>AVERAGE AT EVERYTHING</small></div></div>
<div id="big" class="a"><div class="a" style="inset:0" id="coach">${coach}</div><div class="tag">COACH</div></div>
<div id="h3" class="head a" style="top:224px">STEAL ONE STAT<small>WHICH MAKES A STRIKER BETTER?</small></div>
<div id="opts"></div>
<div id="cap" class="a"></div><div id="num" class="a"></div><div id="bar" class="a"><i></i></div><div id="link" class="a">Play free \u00b7 link in bio</div><div id="flash" class="a"></div>`;

const pageJs = `
const D = ${JSON.stringify(D)};
const ease = { out: x => 1 - Math.pow(1 - x, 3), back: x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); } };
const $ = s => document.querySelector(s), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const T = D.T, cue = D.cue;
const POS = [[100, 412], [580, 412], [340, 822]];
$('#opts').innerHTML = D.OPT.map((o, i) => '<div class="opt a" data-i="' + i + '" style="left:' + POS[i][0] + 'px;top:' + POS[i][1] + 'px"><div class="card"><span class="lab">' + o.label + '</span><span class="val">' + o.val + '</span><div class="tag">' + o.who + '</div></div><div class="chip"><b></b><small>STRIKER ' + D.BASE + ' \\u2192 ' + o.ovr + '</small></div></div>').join('');
const opts = [...document.querySelectorAll('.opt')];
function mouth(svg, o) { const p = svg.querySelector('.mouth'); if (!p) return; const lo = 74.6 + 11 * o, up = 74.4 - 2.4 * o; p.setAttribute('d', 'M44 71.4Q50 ' + lo.toFixed(2) + ' 56 71.4Q50 ' + up.toFixed(2) + ' 44 71.4Z'); p.setAttribute('fill', 'rgb(' + Math.round(178 - 88 * o) + ',' + Math.round(79 - 52 * o) + ',' + Math.round(70 - 44 * o) + ')'); }
function blink(root, t, seed) { const ph = ((t * 0.9 + seed * 0.37) % 3.1), v = ph < 0.13 ? Math.sin(Math.PI * ph / 0.13) * 3.5 : 0; root.querySelectorAll('.lid').forEach(e => e.setAttribute('ry', v.toFixed(2))); }
function env(name, t) { const e = D.ENV[name]; if (!e || t < cue[name]) return 0; const i = Math.floor((t - cue[name]) * 30); return i < e.length ? e[i] : 0; }
function setCap(t) {
  const c = D.CAPS.find(c => t >= c[0] && t < c[1]), el = $('#cap');
  if (!c || (t >= T.cd && t < T.up + 0.45)) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.style.bottom = (t >= cue.r4 ? 520 : 440) + 'px';
  const longest = Math.max(c[3].length, c[4].length, 1), fs = clamp(Math.floor(800 / (longest * 0.5)), 62, 108);
  const k = clamp((t - c[0]) / 0.14, 0, 1);
  el.style.opacity = k; el.style.transform = 'scale(' + (0.9 + 0.1 * ease.back(k)) + ')';
  el.innerHTML = (c[2] ? '<span class="lab">' + c[2] + '</span>' : '') + (c[3] ? '<span class="l1" style="font-size:' + fs + 'px">' + c[3] + '</span>' : '') + '<span class="l2" style="font-size:' + fs + 'px">' + c[4] + '</span>';
}
function render(t) {
  const sc = t < T.s2 ? 1 : t < T.s3 ? 2 : 3;
  $('#s1').style.display = sc === 1 ? 'block' : 'none';
  if (sc === 1) {
    $('#clock').textContent = '89:0' + Math.min(9, Math.floor(t * 0.9));
    const k = clamp((t - cue.n2) / 0.3, 0, 1), a = $('#avg'); a.style.opacity = k; a.style.transform = 'translateY(' + ((1 - ease.out(k)) * 60) + 'px) scale(' + (0.92 + 0.08 * ease.back(k)) + ')';
    $('#clock').style.transform = 'scale(' + (1 + 0.012 * Math.sin(t * 6)) + ')';
  }
  $('#big').style.display = sc === 2 ? 'block' : 'none';
  if (sc === 2) {
    const svg = $('#coach').querySelector('svg'), talk = Math.max(env('c1', t), env('c2', t));
    mouth(svg, talk); blink($('#coach'), t, 2);
    const entry = clamp((t - T.s2) / 0.2, 0, 1);
    $('#big').style.transform = 'translateY(' + (Math.sin(t * 2.3) * 4 - talk * 7 + (1 - ease.out(entry)) * 60) + 'px) rotate(' + (Math.sin(t * 1.7) * 0.5) + 'deg)';
  }
  const three = sc === 3;
  $('#h3').style.display = three ? 'block' : 'none'; $('#opts').style.display = three ? 'block' : 'none';
  if (three) {
    opts.forEach((el, i) => {
      const k = clamp((t - D.CARD_AT[i]) / 0.28, 0, 1); el.style.opacity = k > 0 ? 1 : 0; let sc2 = 0.4 + 0.6 * ease.back(k);
      const card = el.querySelector('.card'), chip = el.querySelector('.chip'); let dim = 1, glow = '10px 10px 0 rgba(0,0,0,.4)';
      const ci = D.CHIP_AT[D.ORDER.indexOf(i)], ck = clamp((t - ci) / 0.22, 0, 1);
      chip.style.opacity = ck; chip.querySelector('b').textContent = (D.OPT[i].gain > 0 ? '+' : '') + D.OPT[i].gain + ' OVR';
      chip.querySelector('b').style.color = D.OPT[i].gain === 0 ? '#c0392b' : (i === D.WIN ? '#b8860b' : '#0e5a32'); chip.style.transform = 'translateY(' + ((1 - ease.out(ck)) * -20) + 'px)';
      if (t >= T.rev) { // reveal: winner glows gold, the others step back
        if (i === D.WIN) { const p = clamp((t - T.rev) / 0.25, 0, 1); sc2 *= 1 + 0.06 * ease.back(p); card.style.borderColor = '#f7c948'; glow = '0 0 0 6px rgba(247,201,72,.35),12px 12px 0 #f7c948'; } else dim = 0.55;
      } else card.style.borderColor = '#fff';
      el.style.transform = 'scale(' + sc2 + ')'; el.style.filter = 'brightness(' + dim + ')'; card.style.boxShadow = glow;
      blink(el, t, i);
      if (t >= cue.r4) el.style.opacity = 0.2;
    });
  }
  if (!three) { $('#flash').style.opacity = 0; }
  else { const a = T.rev + 0.0; $('#flash').style.opacity = t >= a && t < a + 0.1 ? 0.4 * (1 - (t - a) / 0.1) : 0; }
  const num = $('#num'), bar = $('#bar'), cd = t >= T.cd && t < T.up, up = t >= T.up && t < T.up + 0.45;
  num.style.display = (cd || up) ? 'block' : 'none'; bar.style.display = cd ? 'block' : 'none';
  if (cd) { const n = 5 - Math.floor(t - T.cd), ph = (t - T.cd) % 1, hot = n <= 2; num.textContent = n; num.style.fontSize = '250px'; num.style.color = hot ? 'var(--bad)' : 'var(--gold)'; num.style.transform = 'scale(' + (1 + 0.22 * Math.pow(1 - ph, 3)) + ')'; bar.firstChild.style.width = (100 * (1 - (t - T.cd) / 5)) + '%'; bar.firstChild.style.background = hot ? 'var(--bad)' : 'var(--gold)'; }
  if (up) { num.textContent = "TIME'S UP"; num.style.color = 'var(--bad)'; num.style.fontSize = '170px'; num.style.transform = 'translateX(' + (Math.sin(t * 80) * 8 * (1 - (t - T.up) / 0.45)) + 'px)'; }
  setCap(t);
  $('#link').style.opacity = clamp((t - T.link) / 0.35, 0, 1) * 0.9;
}
window.render = render;
`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(DIR, 'story.html'); fs.writeFileSync(file, html + '<script>' + pageJs + '</script>');
  await page.goto('file://' + file); await page.evaluate(() => document.fonts.ready);
  fs.writeFileSync(path.join(DIR, 'timing.json'), JSON.stringify({ T, cue, total: TOTAL, cardAt: CARD_AT, chipAt: CHIP_AT, opts: OPT, base: BASE }));
  if (TEST) {
    const times = [1.0, cue.n2 + 0.7, cue.c1 + 0.5, cue.c2 + 0.5, CARD_AT[0] + 0.5, CARD_AT[2] + 0.6, T.cd - 0.4, T.cd + 1.5, T.up + 0.2, cue.r1 + 0.6, cue.r2 + 0.4, CHIP_AT[0] + 0.5, CHIP_AT[1] + 0.5, CHIP_AT[2] + 0.5, T.end - 0.4];
    for (let i = 0; i < times.length; i++) { await page.evaluate(x => window.render(x), times[i]); await page.screenshot({ path: path.join(DIR, 'test_' + String(i).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 90 }); }
    console.log('test frames; total', TOTAL.toFixed(2), 'base', BASE, OPT.map(o => o.who + '+' + o.gain).join(' '));
  } else {
    fs.mkdirSync(path.join(DIR, 'frames'), { recursive: true }); const n = Math.round(TOTAL * 30);
    for (let f = 0; f < n; f++) { await page.evaluate(x => window.render(x), f / 30); await page.screenshot({ path: path.join(DIR, 'frames', 'f' + String(f).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 }); }
    console.log('rendered', n, 'frames, total', TOTAL.toFixed(2), 's');
  }
  await browser.close();
})();
