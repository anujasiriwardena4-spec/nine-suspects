/* Story reel frames (1080x1920, 30 fps): a short case told in cartoon scenes. Three suspects each say one line, exactly one statement is
 * true, a 5 second countdown, then the reveal and why. The suspects are the game's own figures with a talking mouth that follows the
 * voice (mouth openness comes from the voice files), blinking and a small head bob. Text stays clear of Instagram's side buttons and
 * bottom bar. The reel ends on the answer; a small "link in bio" line shows only in the last second.
 *   NODE_PATH=$(npm root g) node marketing/story/compose.js <dir with lines.json + t_*.wav> <lines spec .json> <puzzle seed> [--test]
 * Writes <dir>/frames/f%04d.jpg (or <dir>/test_*.jpg with --test) and <dir>/timing.json for the audio script. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const Figures = require('../../figures.js');
const Puz = require('./puzzle.js');
const DIR = path.resolve(process.argv[2]), SPEC = JSON.parse(fs.readFileSync(path.resolve(process.argv[3]), 'utf8')), SEED = +process.argv[4] || 3, TEST = process.argv.includes('--test');
const LINES = JSON.parse(fs.readFileSync(path.join(DIR, 'lines.json'), 'utf8'));
const FONTS = 'file://' + path.resolve(__dirname, '../../fonts');
const NAMES = ['Vale', 'Thorne', 'Finch'], WHAT = 'painting', CASE = '07';
const CAST = [
  { skin: '#e0a97a', coat: 'blue', hair: 'brown', hat: 'none', glasses: 'yes', hold: 'nothing' },
  { skin: '#a56a43', coat: 'red', hair: 'black', hat: 'cap', glasses: 'no', hold: 'nothing' },
  { skin: '#f2c9a0', coat: 'green', hair: 'gray', hat: 'none', glasses: 'no', hold: 'nothing' },
];
const puz = Puz.make(SEED, { notSelfDenier: true });
const SAYS = puz.statements.map((s, i) => Puz.say(s, i, NAMES));
['a1', 'a2', 'a3'].forEach((k, i) => { if (SPEC[k].text !== SAYS[i]) throw new Error(`line ${k} says "${SPEC[k].text}" but the puzzle statement is "${SAYS[i]}"`); });
const CUL = puz.culprit, WHY = Puz.why(puz, NAMES);
if (SPEC.r3.text.toLowerCase().replace(/[.,]/g, '') !== WHY.toLowerCase().replace(/[.,]/g, '').replace('is telling', 'tells')) throw new Error('r3 does not match the explanation: ' + WHY);
if (SPEC.r2.text.replace('.', '') !== NAMES[CUL]) throw new Error('r2 is not the culprit');

// ---- timeline (seconds) ----
let t = 0.12; const cue = {}, T = {}, L = n => LINES[n].dur;
const say = (n, gap) => { cue[n] = t; t += L(n) + gap; };
T.s1 = 0; say('n1', .12); say('n2', .3);
T.s2 = t; t += .1; say('n3', .1); say('n4', .4);
T.s3 = t; say('q1', .08); say('a1', .4);
T.s4 = t; say('q2', .08); say('a2', .4);
T.s5 = t; say('q3', .08); say('a3', .4);
T.s6 = t; say('n5', .2);
T.cd = t; t += 5; T.up = t; t += .45;
say('r1', .3); T.rev = t; say('r2', .28); say('r3', .25); say('r4', 0);
T.hold = t; T.end = t + 1.3; T.link = T.end - 1.0;
const TOTAL = Math.ceil(T.end * 30) / 30;
const fig = i => {
  let s = Figures.suspect(CAST[i]);
  const re = /<path d="M44 71\.4[^>]*\/><path d="M43 71Q50 76 57 71"[^>]*\/>/;
  if (!re.test(s)) throw new Error('mouth not found in the figure');
  s = s.replace(re, '<path class="mouth" d="M44 71.4Q50 74.6 56 71.4Q50 74.4 44 71.4Z" fill="#b24f46" stroke="#6b2d25" stroke-width="1.1" stroke-linejoin="round"/>');
  const lid = x => `<ellipse class="lid" cx="${x}" cy="58" rx="4.5" ry="0" fill="${CAST[i].skin}"/>`;
  return s.replace('</svg>', lid(42) + lid(58) + '</svg>');
};
const CAPS = [ // [from, to, label, line1, line2]  line2 is the gold one
  [cue.n1, cue.n2, '', 'THE MUSEUM LIGHTS', 'WENT OUT.'], [cue.n2, cue.n4 - 1.35, '', 'THE PAINTING', 'IS GONE.'],
  [cue.n4, T.s3, '', 'ONLY ONE STATEMENT', 'IS TRUE.'],
  [cue.q1, cue.a1, 'DETECTIVE', 'VALE.', 'WHO TOOK IT?'], [cue.a1, T.s4, 'VALE', '', SAYS[0].toUpperCase()],
  [cue.q2, cue.a2, 'DETECTIVE', '', 'THORNE?'], [cue.a2, T.s5, 'THORNE', '', SAYS[1].toUpperCase()],
  [cue.q3, cue.a3, 'DETECTIVE', '', 'FINCH?'], [cue.a3, T.s6, 'FINCH', '', SAYS[2].toUpperCase()],
  [cue.n5, T.cd, '', "YOU'VE GOT", '5 SECONDS.'],
  [cue.r1, T.rev, '', '', 'THE THIEF WAS...'],
  [cue.r2, cue.r3, 'THE THIEF', '', NAMES[CUL].toUpperCase() + '.'],
  [cue.r3, cue.r4, '', `IF ${NAMES[CUL].toUpperCase()} DID IT,`, `ONLY ${NAMES[p => 0] || NAMES[puz.truths.findIndex(Boolean)].toUpperCase()} TELLS THE TRUTH.`.replace('ONLY undefined', 'ONLY ' + NAMES[puz.truths.findIndex(Boolean)].toUpperCase())],
  [cue.r4, T.end + 1, '', 'DID YOU GET IT?', 'COMMENT YOUR TIME.'],
];
CAPS[12][4] = `ONLY ${NAMES[puz.truths.findIndex(Boolean)].toUpperCase()} TELLS THE TRUTH.`;
const D = { T, cue, CAPS, NAMES, SAYS, CUL, TOTAL, WHAT: WHAT.toUpperCase(), CASE, ENV: Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, v.env])), FIG: { s2: [0, 1, 2].map(fig), big: [0, 1, 2].map(fig), s6: [0, 1, 2].map(fig), rev: fig(CUL) } };

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:BSD;font-weight:800;src:url(${FONTS}/big-shoulders-display-latin-800-normal.woff2)}
@font-face{font-family:Arch;font-weight:700;src:url(${FONTS}/archivo-latin-700-normal.woff2)}
@font-face{font-family:Cour;font-weight:400;src:url(${FONTS}/courier-prime-latin-400-normal.woff2)}
:root{--accent:#f0c000;--alarm:#e2493e;--paper:#fbfcf7;--ink:#1b2521}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;overflow:hidden;position:relative;background:#0b120f;color:#fff;font-family:Arch,sans-serif}
.a{position:absolute}
#bg{inset:0;background:radial-gradient(120% 62% at 50% 14%,#23443a 0%,#112019 52%,#070d0b 100%)}
#museum{inset:0;width:1080px;height:1920px}
#pill{left:50%;top:148px;transform:translateX(-50%);white-space:nowrap;padding:12px 34px;border:4px solid var(--accent);border-radius:999px;font:800 40px/1 BSD,Impact,sans-serif;letter-spacing:.09em;background:rgba(7,13,11,.65)}
#pill i{font-style:normal;color:var(--accent);margin-left:14px}
.head{left:40px;right:40px;text-align:center;font:800 104px/.95 BSD,Impact,sans-serif;text-transform:uppercase;text-shadow:0 5px 0 rgba(0,0,0,.45)}
.head small{display:block;margin-top:14px;font:700 40px/1 Arch,sans-serif;letter-spacing:.12em;color:var(--accent)}
.card{width:420px;height:340px;border:6px solid #fff;border-radius:26px;overflow:hidden;background:radial-gradient(90% 90% at 50% 25%,#35574b,#16261f);box-shadow:10px 10px 0 rgba(0,0,0,.4)}
.card svg{position:absolute;left:10px;top:-44px;width:400px;height:auto}
.card .tag{position:absolute;left:0;right:0;bottom:0;text-align:center;background:rgba(5,10,8,.72);font:800 40px/1 BSD,Impact,sans-serif;letter-spacing:.06em;padding:9px 0 8px;text-transform:uppercase}
.sm .card{width:360px;height:270px}
.sm .card svg{left:10px;top:-38px;width:340px}
.sm .card .tag{font-size:34px}
.sm .plate{width:360px;font-size:30px;line-height:1.1;min-height:84px}
.plate{width:420px;background:var(--paper);color:var(--ink);border:5px solid #fff;border-top:0;border-radius:0 0 22px 22px;margin-top:-6px;padding:13px 12px;text-align:center;font:400 31px/1.15 Cour,'Courier New',monospace;min-height:84px;display:flex;align-items:center;justify-content:center}
#big{left:150px;top:250px;width:780px;height:880px;border:8px solid #fff;border-radius:34px;overflow:hidden;background:radial-gradient(85% 70% at 50% 28%,#3b6152,#14231c);box-shadow:16px 16px 0 var(--accent)}
#big .fg{position:absolute;inset:0}
#big svg{position:absolute;left:40px;top:6px;width:700px;height:auto}
#big .tag{position:absolute;left:24px;bottom:24px;background:var(--paper);color:var(--ink);padding:10px 26px 8px;border:5px solid var(--ink);font:800 62px/1 BSD,Impact,sans-serif;letter-spacing:.05em;text-transform:uppercase}
#stamp{left:250px;top:700px;font:800 158px/1 BSD,Impact,sans-serif;color:var(--alarm);border:14px solid var(--alarm);padding:6px 34px 0;letter-spacing:.05em;background:rgba(255,255,255,.14);opacity:0;transform-origin:50% 50%;text-shadow:3px 3px 0 rgba(0,0,0,.2)}
#cap{left:140px;width:800px;bottom:440px;text-align:center;text-transform:uppercase;font-family:BSD,Impact,sans-serif;font-weight:800;text-shadow:0 5px 0 rgba(0,0,0,.55),0 0 24px rgba(0,0,0,.55)}
#cap .lab{display:block;font:700 40px/1 Arch,sans-serif;letter-spacing:.14em;color:#fff;opacity:.9;margin-bottom:12px}
#cap .l1{display:block;color:#fff;line-height:.98}
#cap .l2{display:block;color:var(--accent);line-height:.98}
#num{left:0;right:0;top:1208px;text-align:center;font:800 250px/1 BSD,Impact,sans-serif;color:var(--accent);text-shadow:0 7px 0 rgba(0,0,0,.5)}
#bar{left:120px;width:760px;top:1478px;height:24px;border:4px solid #fff;background:#000;border-radius:14px;overflow:hidden}
#bar i{display:block;height:100%;background:var(--accent)}
#link{left:0;width:940px;top:1100px;text-align:center;font:700 40px/1 Arch,sans-serif;letter-spacing:.08em;opacity:0}
#flash{inset:0;background:#fff;opacity:0;pointer-events:none}
</style>
<div id="bg" class="a"></div>
<svg id="museum" class="a" viewBox="0 0 1080 1920"><defs>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6d77a"/><stop offset=".5" stop-color="#c9971c"/><stop offset="1" stop-color="#8a6212"/></linearGradient>
<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2c25"/><stop offset="1" stop-color="#070d0b"/></linearGradient></defs>
<rect x="0" y="1090" width="1080" height="830" fill="url(#floor)"/>
<g id="beamg"><polygon points="430,0 650,0 900,1110 180,1110" fill="url(#beam)"/></g>
<g transform="translate(250,290)"><rect x="0" y="0" width="580" height="730" rx="8" fill="none" stroke="url(#gold)" stroke-width="38"/><rect x="19" y="19" width="542" height="692" fill="#0a120f"/>
<path d="M19 19H330L290 120L212 64L150 150L96 60L19 130Z" fill="#cda76c"/><path d="M561 711H404L452 628L520 690L561 600Z" fill="#cda76c"/><path d="M19 711H110L84 650L19 690Z" fill="#b98f55"/></g>
<rect x="400" y="1070" width="280" height="76" fill="#c9971c" stroke="#fff3c4" stroke-width="4"/><text x="540" y="1124" text-anchor="middle" font-family="BSD,Impact,sans-serif" font-weight="800" font-size="52" fill="#2b1d05" letter-spacing="4">ROOM 7</text>
</svg>
<div id="pill" class="a">NINE SUSPECTS <i>CASE ${CASE}</i></div>
<div id="h2" class="head a" style="top:250px">THREE SUSPECTS</div>
<div id="h6" class="head a" style="top:246px;font-size:92px">WHO TOOK THE ${D.WHAT}?<small>ONLY ONE STATEMENT IS TRUE</small></div>
<div id="s2"></div><div id="s6"></div>
<div id="big" class="a"><div class="fg"></div><div class="tag"></div></div>
<div id="stamp" class="a">GUILTY</div>
<div id="cap" class="a"></div>
<div id="num" class="a"></div>
<div id="bar" class="a"><i></i></div>
<div id="link" class="a">Play free \u00b7 link in bio</div>
<div id="flash" class="a"></div>`;

const pageJs = `
const D = ${JSON.stringify(D)};
const ease = { out: x => 1 - Math.pow(1 - x, 3), back: x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); } };
const $ = s => document.querySelector(s), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const T = D.T, cue = D.cue;
// small cards (suspects intro and the countdown scene): positions of the 3 cards
const POS = [[70, 430], [590, 430], [330, 880]], POS6 = [[160, 410], [560, 410], [360, 780]];
function cards(host, key, withPlate) {
  const P = withPlate ? POS6 : POS, w = withPlate ? 360 : 420;
  host.innerHTML = D.NAMES.map((n, i) => '<div class="a' + (withPlate ? ' sm' : '') + '" style="left:' + P[i][0] + 'px;top:' + P[i][1] + 'px;width:' + w + 'px"><div class="card" style="position:relative">' + D.FIG[key][i] + '<div class="tag">' + n + '</div></div>' + (withPlate ? '<div class="plate">\\u201c' + D.SAYS[i] + '\\u201d</div>' : '') + '</div>').join('');
}
cards($('#s2'), 's2', false); cards($('#s6'), 's6', true);
$('#big .fg').innerHTML = D.FIG.big.map((f, i) => '<div class="a" style="inset:0" data-i="' + i + '">' + f + '</div>').join('') + '<div class="a" style="inset:0" data-i="rev">' + D.FIG.rev + '</div>';
const bigEls = [...document.querySelectorAll('#big .fg > div')];
function mouth(svg, o) {
  const p = svg.querySelector('.mouth'); if (!p) return;
  const lo = 74.6 + 11 * o, up = 74.4 - 2.4 * o, k = o;
  p.setAttribute('d', 'M44 71.4Q50 ' + lo.toFixed(2) + ' 56 71.4Q50 ' + up.toFixed(2) + ' 44 71.4Z');
  p.setAttribute('fill', 'rgb(' + Math.round(178 - 88 * k) + ',' + Math.round(79 - 52 * k) + ',' + Math.round(70 - 44 * k) + ')');
}
function blink(root, t, seed) {
  const ph = ((t * 0.9 + seed * 0.37) % 3.1), v = ph < 0.13 ? Math.sin(Math.PI * ph / 0.13) * 3.5 : 0;
  root.querySelectorAll('.lid').forEach(e => e.setAttribute('ry', v.toFixed(2)));
}
function env(name, t) { const e = D.ENV[name]; if (!e || t < cue[name]) return 0; const i = Math.floor((t - cue[name]) * 30); return i < e.length ? e[i] : 0; }
function setCap(t) {
  const c = D.CAPS.find(c => t >= c[0] && t < c[1]), el = $('#cap');
  if (!c || (t >= T.cd && t < T.cd + 5) || (t >= T.up && t < T.up + 0.45)) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.style.bottom = (t >= cue.r4 ? 520 : 440) + 'px';
  const longest = Math.max(c[3].length, c[4].length, 1), fs = clamp(Math.floor(800 / (longest * 0.43)), 62, 104);
  const k = clamp((t - c[0]) / 0.14, 0, 1), s = 0.9 + 0.1 * ease.back(k);
  el.style.opacity = k; el.style.transform = 'scale(' + s + ')';
  el.innerHTML = (c[2] ? '<span class="lab">' + c[2] + '</span>' : '') + (c[3] ? '<span class="l1" style="font-size:' + fs + 'px">' + c[3] + '</span>' : '') + '<span class="l2" style="font-size:' + fs + 'px">' + c[4] + '</span>';
}
function render(t) {
  const sc = t < T.s2 ? 1 : t < T.s3 ? 2 : t < T.s4 ? 3 : t < T.s5 ? 4 : t < T.s6 ? 5 : t < T.rev ? 6 : 7;
  $('#museum').style.opacity = sc === 1 ? 1 : 0;
  if (sc === 1) { // the lights flicker on, slow push in
    const fl = t < 1.1 ? (Math.sin(t * 40) > -0.2 ? 1 : 0.15) : 1;
    $('#beamg').style.opacity = fl; $('#museum').style.transform = 'scale(' + (1 + 0.035 * t / T.s2) + ')'; $('#museum').style.transformOrigin = '50% 30%';
  }
  $('#h2').style.display = sc === 2 ? 'block' : 'none';
  $('#s2').style.display = sc === 2 ? 'block' : 'none';
  if (sc === 2) [...$('#s2').children].forEach((el, i) => { const a = T.s2 + 0.1 + i * 0.36, k = clamp((t - a) / 0.28, 0, 1); el.style.opacity = k > 0 ? 1 : 0; el.style.transform = 'scale(' + (0.4 + 0.6 * ease.back(k)) + ')'; });
  const big = sc >= 3 && sc <= 5 || sc === 7;
  $('#big').style.display = big ? 'block' : 'none';
  if (big) {
    const who = sc === 7 ? 'rev' : String(sc - 3), names = ['a1', 'a2', 'a3'];
    bigEls.forEach(e => e.style.opacity = e.dataset.i === who ? 1 : 0);
    const el = bigEls.find(e => e.dataset.i === who), svg = el.querySelector('svg');
    const talking = sc >= 3 && sc <= 5 ? env(names[sc - 3], t) : 0;
    mouth(svg, talking); blink(el, t, sc);
    const bob = Math.sin(t * 2.3) * 4 - talking * 7, entry = clamp((t - (sc === 7 ? T.rev : [T.s3, T.s4, T.s5][sc - 3] || 0)) / 0.2, 0, 1);
    $('#big').style.transform = 'translateY(' + (bob + (1 - ease.out(entry)) * 60) + 'px) rotate(' + (Math.sin(t * 1.7) * 0.5) + 'deg)';
    $('#big .tag').textContent = D.NAMES[sc === 7 ? D.CUL : sc - 3];
    if (sc === 7) { // the shake and flash when the stamp lands
      const a = T.rev + 0.12, k = clamp((t - a) / 0.12, 0, 1), s = $('#stamp');
      s.style.opacity = t >= a ? 1 : 0; s.style.transform = 'rotate(-12deg) scale(' + (2.6 - 1.6 * ease.out(k)) + ')';
      const sh = t >= a && t < a + 0.35 ? (Math.sin((t - a) * 90) * 14 * (1 - (t - a) / 0.35)) : 0;
      $('#big').style.transform += ' translateX(' + sh + 'px)'; s.style.marginLeft = sh + 'px';
      $('#flash').style.opacity = t >= a && t < a + 0.1 ? 0.5 * (1 - (t - a) / 0.1) : 0;
    }
  }
  if (sc !== 7) { $('#stamp').style.opacity = 0; $('#flash').style.opacity = 0; }
  const six = sc === 6 || (sc === 7 && false);
  $('#h6').style.display = six ? 'block' : 'none'; $('#s6').style.display = six ? 'block' : 'none';
  if (six) {
    [...$('#s6').children].forEach((el, i) => { const a = T.s6 + i * 0.12, k = clamp((t - a) / 0.25, 0, 1); el.style.opacity = k; el.style.transform = 'translateY(' + ((1 - ease.out(k)) * 40) + 'px)'; blink(el, t, i); });
  }
  const num = $('#num'), bar = $('#bar');
  const cd = t >= T.cd && t < T.up, up = t >= T.up && t < T.up + 0.45;
  num.style.display = (cd || up) ? 'block' : 'none'; bar.style.display = cd ? 'block' : 'none';
  if (cd) {
    const n = 5 - Math.floor(t - T.cd), ph = (t - T.cd) % 1, hot = n <= 2;
    num.textContent = n; num.style.color = hot ? 'var(--alarm)' : 'var(--accent)'; num.style.transform = 'scale(' + (1 + 0.22 * Math.pow(1 - ph, 3)) + ')';
    bar.firstChild.style.width = (100 * (1 - (t - T.cd) / 5)) + '%'; bar.firstChild.style.background = hot ? 'var(--alarm)' : 'var(--accent)';
  }
  if (up) { num.textContent = "TIME'S UP"; num.style.color = 'var(--alarm)'; num.style.fontSize = '170px'; num.style.transform = 'translateX(' + (Math.sin(t * 80) * 8 * (1 - (t - T.up) / 0.45)) + 'px)'; } else num.style.fontSize = '250px';
  setCap(t);
  const ln = $('#link'); ln.style.opacity = clamp((t - T.link) / 0.35, 0, 1) * 0.9; ln.style.top = '1452px';
  return true;
}
window.render = render;
`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(DIR, 'story.html');
  fs.writeFileSync(file, html + '<script>' + pageJs + '</script>');
  await page.goto('file://' + file);
  await page.evaluate(() => document.fonts.ready);
  fs.writeFileSync(path.join(DIR, 'timing.json'), JSON.stringify({ T, cue, total: TOTAL, culprit: CUL, puzzle: puz, says: SAYS }));
  if (TEST) {
    const times = [0.5, T.s2 + 1.4, T.s3 + 0.35, cue.a1 + 0.3, cue.a2 + 0.2, T.cd - 0.5, T.cd + 0.5, T.cd + 3.5, T.up + 0.2, cue.r1 + 0.5, T.rev + 0.35, cue.r3 + 0.6, T.end - 0.4];
    for (let i = 0; i < times.length; i++) { await page.evaluate(x => window.render(x), times[i]); await page.screenshot({ path: path.join(DIR, 'test_' + String(i).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 90 }); }
    console.log('test frames at', times.map(x => x.toFixed(2)).join(' '), '| total', TOTAL.toFixed(2));
  } else {
    fs.mkdirSync(path.join(DIR, 'frames'), { recursive: true });
    const n = Math.round(TOTAL * 30);
    for (let f = 0; f < n; f++) { await page.evaluate(x => window.render(x), f / 30); await page.screenshot({ path: path.join(DIR, 'frames', 'f' + String(f).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 }); }
    console.log('rendered', n, 'frames, total', TOTAL.toFixed(2), 's');
  }
  await browser.close();
})();
