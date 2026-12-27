/* Touchline promo reel (1080x1920, 30 fps): a 1.4 s wheel-flick hook, then one stat stolen per beat from real captures of
 * the game, a player-card reveal and a comment-bait ending. No link banner until the last second.
 *   NODE_PATH=$(npm root -g) node marketing/touchline/compose.js <stills dir> <fontsource dir> <out dir> [--test]
 * Writes <out>/frames/fNNNN.jpg and timing.json (for audio.py). With --test it renders a few key frames only. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const STILLS = path.resolve(process.argv[2]), FS = path.resolve(process.argv[3]), OUT = path.resolve(process.argv[4]);
const TEST = process.argv.includes('--test');
const FPS = 30, TOTAL = 12.35, LINK_AT = 11.35;

const segs = [];
const push = (a, b, img, pl, o = {}) => segs.push({ a, b, img, pl, ...o });
for (let i = 0; i < 7; i++) push(i * 0.2, (i + 1) * 0.2, 'reel' + i, 'hook', { flick: true });
push(1.40, 1.70, 'landed1', 'p1'); push(1.70, 2.45, 'tap1', 'p1', { pick: true });
push(2.45, 2.75, 'landed2', 'p2'); push(2.75, 3.50, 'tap2', 'p2', { pick: true });
push(3.50, 3.80, 'landed3', 'p3'); push(3.80, 4.55, 'tap3', 'p3', { pick: true });
push(4.55, 4.85, 'landed4', 'p4'); push(4.85, 5.60, 'tap4', 'p4', { pick: true });
push(5.60, 6.05, 'build5', 'p5', { pick: true });
push(6.05, 6.50, 'build6', 'p6', { pick: true });
push(6.50, 6.95, 'build7', 'p7', { pick: true });
push(6.95, 7.55, 'landed8', 'p8');
push(7.55, 9.05, 'reveal', 'rv', { pick: true });
push(9.05, 9.95, 'reveal2', 'rv', { pick: true });
push(9.95, TOTAL, 'reveal2', 'end', { dim: true });

const st = (name, n) => ({ l1: `${name} <b>${n}</b>` });
const PL = {
  hook: { l1: 'Steal one stat', l2: 'from every legend' },
  p1: { ...st('Pace', 95), l2: 'from Vinicius Junior', chip: '1/8' },
  p2: { ...st('Vision', 97), l2: 'from Luka Modric', chip: '2/8' },
  p3: { ...st('Passing', 98), l2: 'from Xavi Hernandez', chip: '3/8' },
  p4: { ...st('Dribbling', 99), l2: 'from Diego Maradona', chip: '4/8' },
  p5: { ...st('Defending', 95), l2: 'from Manuel Neuer', chip: '5/8', top: 1120 },
  p6: { ...st('Shooting', 92), l2: 'from Zico', chip: '6/8', top: 1120 },
  p7: { ...st('Composure', 92), l2: 'from Ferenc Puskas', chip: '7/8', top: 1120 },
  p8: { l1: 'Last slot', l2: 'Haaland&rsquo;s physical', chip: '8/8' },
  rv: { l1: '<b>95</b> overall', l2: 'built from 8 legends' },
  end: { l1: 'Whose stat do you take first?', l2: 'Comment your dream build', mid: true },
};
const groupStart = {}, groupEnd = {};
for (const s of segs) { groupStart[s.pl] = Math.min(groupStart[s.pl] ?? 99, s.a); groupEnd[s.pl] = Math.max(groupEnd[s.pl] ?? 0, s.b); }
const ease = x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2); // easeOutBack-ish, 0..1
function stateAt(t) {
  const s = segs.find(g => t >= g.a && t < g.b) || segs[segs.length - 1];
  const u = t - s.a, age = t - groupStart[s.pl];
  const prog = (t - groupStart[s.pl]) / (groupEnd[s.pl] - groupStart[s.pl]);
  let zoom = s.flick ? 1.07 - 0.07 * Math.min(1, u / 0.2) : 1 + 0.035 * prog;
  if (s.pick) zoom += 0.035 * Math.max(0, 1 - u / 0.14);
  return {
    img: s.img, pl: s.pl, zoom,
    pop: 0.86 + 0.14 * ease(Math.min(1, age / 0.2)), pa: Math.min(1, age / 0.07),
    flash: s.pick ? 0.28 * Math.max(0, 1 - u / 0.13) : 0,
    dim: s.dim ? 0.42 + 0.58 * (1 - Math.min(1, u / 0.25)) : 1,
    link: Math.max(0, Math.min(1, (t - LINK_AT) / 0.2)),
  };
}

const css = `
@font-face{font-family:BC;font-weight:800;src:url(file://${FS}/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2)}
@font-face{font-family:Inter;font-weight:600;src:url(file://${FS}/inter/files/inter-latin-600-normal.woff2)}
@font-face{font-family:Inter;font-weight:700;src:url(file://${FS}/inter/files/inter-latin-700-normal.woff2)}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;background:#060b08;overflow:hidden;position:relative;font-family:Inter,system-ui,sans-serif}
#scr{position:absolute;inset:0;transform-origin:50% 40%}
#scr img{position:absolute;left:0;top:0;width:1080px;height:1920px;display:none}
#plate{position:absolute;left:44px;right:44px;top:290px;padding:20px 32px 24px;background:#050b07;border:3px solid #34e57f;border-radius:26px;box-shadow:0 18px 60px rgba(0,0,0,.6);transform-origin:50% 0;color:#fff}
#plate.mid{top:700px;transform-origin:50% 50%;padding:34px 36px 38px}
.l1{font:800 138px/.9 BC,Impact,sans-serif;text-transform:uppercase;letter-spacing:.004em}
.l1 b{color:#34e57f;font-weight:800}
#plate.mid .l1{font-size:156px;line-height:.88;text-align:center}
.row{display:flex;justify-content:space-between;align-items:center;gap:18px;margin-top:12px}
.l2{font:600 46px/1.15 Inter,sans-serif;color:#cfe9d9}
#plate.mid .row{justify-content:center;margin-top:22px}
#plate.mid .l2{font-size:54px;color:#34e57f;font-weight:700}
.chip{font:800 54px/1 BC,Impact,sans-serif;background:#34e57f;color:#04170c;border-radius:12px;padding:5px 16px 4px;letter-spacing:.03em}
#flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
#dim{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}
#link{position:absolute;left:50%;top:1640px;transform:translateX(-50%);white-space:nowrap;padding:18px 34px;border-radius:999px;background:#050b07;border:2px solid #34e57f;font:700 40px/1 Inter,sans-serif;letter-spacing:.04em;color:#fff;opacity:0}
`;
const html = `<!doctype html><meta charset="utf-8"><style>${css}</style>
<div id="scr">${[...new Set(segs.map(s => s.img))].map(n => `<img id="i_${n}" src="file://${STILLS}/${n}.png">`).join('')}</div>
<div id="dim"></div><div id="plate"></div><div id="flash"></div><div id="link">Play free \u00b7 link in bio</div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(OUT, 'compose.html'); fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(file, html);
  await page.goto('file://' + file);
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); });
  let curPl = null;
  const draw = async (t, out) => {
    const s = stateAt(t);
    await page.evaluate(([s, plHtml, plMid, setPl, plTop]) => {
      for (const i of document.querySelectorAll('#scr img')) i.style.display = i.id === 'i_' + s.img ? 'block' : 'none';
      const scr = document.getElementById('scr'); scr.style.transform = `scale(${s.zoom})`;
      const pl = document.getElementById('plate');
      if (setPl) { pl.innerHTML = plHtml; pl.classList.toggle('mid', plMid); pl.style.top = plTop ? plTop + 'px' : ''; }
      pl.style.opacity = s.pa; pl.style.transform = `scale(${s.pop})`;
      document.getElementById('flash').style.opacity = s.flash;
      document.getElementById('dim').style.opacity = 1 - s.dim;
      document.getElementById('link').style.opacity = s.link;
    }, [s, (() => { const p = PL[s.pl]; return `<div class="l1">${p.l1}</div><div class="row"><div class="l2">${p.l2}</div>${p.chip ? `<div class="chip">${p.chip}</div>` : ''}</div>`; })(), !!PL[s.pl].mid, s.pl !== curPl, PL[s.pl].top || 0]);
    curPl = s.pl;
    await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
  };
  if (TEST) {
    const times = [0.1, 0.9, 1.5, 2.0, 3.2, 5.0, 6.3, 7.2, 8.0, 9.5, 10.3, 11.9];
    for (const t of times) { curPl = null; await draw(t, path.join(OUT, `test_${String(Math.round(t * 100)).padStart(4, '0')}.jpg`)); }
  } else {
    const frames = path.join(OUT, 'frames'); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames);
    const N = Math.round(TOTAL * FPS);
    for (let f = 0; f < N; f++) await draw(f / FPS + 1e-4, path.join(frames, 'f' + String(f).padStart(4, '0') + '.jpg'));
    console.log('frames', N);
  }
  fs.writeFileSync(path.join(OUT, 'timing.json'), JSON.stringify({ total: TOTAL, segs: segs.map(({ a, b, pl, img, pick }) => ({ a, b, pl, img, pick: !!pick })), linkAt: LINK_AT }, null, 1));
  await browser.close();
})();
