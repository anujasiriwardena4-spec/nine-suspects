/* Touchline promo reel 2 (1080x1920, 30 fps): "Messi lets you steal one stat. You have five seconds."
 * A 5 second countdown over the real Messi card, a time's-up hit, the pick, a quick look at the finished build and a
 * comment-bait ending. No link banner until the last second.
 *   NODE_PATH=$(npm root -g) node marketing/touchline/compose2.js <stills dir (seed 31)> <fontsource dir> <out dir> [--test] */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const STILLS = path.resolve(process.argv[2]), FS = path.resolve(process.argv[3]), OUT = path.resolve(process.argv[4]);
const TEST = process.argv.includes('--test');
const FPS = 30, TOTAL = 12.2, LINK_AT = 11.2, CD0 = 0.4, UP = 5.4;

const segs = [];
const push = (a, b, img, pl, o = {}) => segs.push({ a, b, img, pl, ...o });
push(0.0, UP, 'landed1', 'cd');
push(UP, 5.95, 'landed1', 'up', { pick: true, shake: true });
push(5.95, 7.35, 'tap1', 'p1', { pick: true });
push(7.35, 7.85, 'build4', 'b4', { pick: true });
push(7.85, 8.35, 'build7', 'b7', { pick: true });
push(8.35, 9.95, 'reveal', 'rv', { pick: true });
push(9.95, TOTAL, 'reveal2', 'end', { dim: true });

const PL = {
  up: { l1: 'Time&rsquo;s up', l2: 'Which one did you pick?', alarm: true },
  p1: { l1: 'Dribbling <b>99</b>', l2: 'from Lionel Messi', chip: '1/8' },
  b4: { l1: '<b>4</b> of 8 stolen', l2: 'Messi, Hakimi, Yamal, Muller', top: 1120 },
  b7: { l1: '<b>7</b> of 8 stolen', l2: 'one slot left', top: 1120 },
  rv: { l1: '<b>96</b> overall', l2: 'built from 8 legends' },
  end: { l1: 'What would you take?', l2: 'Comment your pick', mid: true },
};
const groupStart = {}, groupEnd = {};
for (const s of segs) { groupStart[s.pl] = Math.min(groupStart[s.pl] ?? 99, s.a); groupEnd[s.pl] = Math.max(groupEnd[s.pl] ?? 0, s.b); }
const ease = x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
function plateHtml(pl, t) {
  if (pl === 'cd') {
    const n = Math.min(5, Math.max(1, 5 - Math.floor(t - CD0))), frac = Math.max(0, t - CD0) % 1;
    const sc = 1 + 0.16 * Math.max(0, 1 - frac / 0.2);
    return `<div class="cd"><div><div class="l1 sm">Pick one stat</div><div class="l2">from Lionel Messi</div></div><div class="num" style="transform:scale(${sc.toFixed(3)})">${n}</div></div>`;
  }
  const p = PL[pl];
  return `<div class="l1">${p.l1}</div><div class="row"><div class="l2">${p.l2}</div>${p.chip ? `<div class="chip">${p.chip}</div>` : ''}</div>`;
}
function stateAt(t) {
  const s = segs.find(g => t >= g.a && t < g.b) || segs[segs.length - 1];
  const u = t - s.a, age = t - groupStart[s.pl], prog = age / (groupEnd[s.pl] - groupStart[s.pl]);
  let zoom = 1 + 0.03 * prog;
  if (s.pick) zoom += 0.035 * Math.max(0, 1 - u / 0.14);
  return {
    img: s.img, pl: s.pl, zoom,
    shakeX: s.shake ? 12 * Math.sin(u * 70) * Math.max(0, 1 - u / 0.3) : 0,
    pop: 0.86 + 0.14 * ease(Math.min(1, age / 0.2)), pa: Math.min(1, age / 0.07),
    flash: s.pick ? 0.3 * Math.max(0, 1 - u / 0.13) : 0,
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
#plate.alarm{border-color:#ff5d5d}
#plate.alarm .l1{color:#ff5d5d}
.l1{font:800 138px/.9 BC,Impact,sans-serif;text-transform:uppercase;letter-spacing:.004em}
.l1.sm{font-size:112px}
.l1 b{color:#34e57f;font-weight:800}
#plate.mid .l1{font-size:156px;line-height:.88;text-align:center}
.row{display:flex;justify-content:space-between;align-items:center;gap:18px;margin-top:12px}
.l2{font:600 46px/1.15 Inter,sans-serif;color:#cfe9d9}
#plate.mid .row{justify-content:center;margin-top:22px}
#plate.mid .l2{font-size:54px;color:#34e57f;font-weight:700}
.chip{font:800 54px/1 BC,Impact,sans-serif;background:#34e57f;color:#04170c;border-radius:12px;padding:5px 16px 4px;letter-spacing:.03em}
.cd{display:flex;justify-content:space-between;align-items:center;gap:20px}
.cd .num{font:800 190px/1 BC,Impact,sans-serif;background:#34e57f;color:#04170c;border-radius:20px;min-width:150px;padding:10px 22px 0;text-align:center}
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
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'compose2.html'); fs.writeFileSync(file, html);
  await page.goto('file://' + file);
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); });
  const draw = async (t, out) => {
    const s = stateAt(t), p = PL[s.pl] || {};
    await page.evaluate(([s, ph, mid, alarm, top]) => {
      for (const i of document.querySelectorAll('#scr img')) i.style.display = i.id === 'i_' + s.img ? 'block' : 'none';
      const scr = document.getElementById('scr'); scr.style.transform = `translateX(${s.shakeX}px) scale(${s.zoom})`;
      const pl = document.getElementById('plate');
      pl.innerHTML = ph; pl.classList.toggle('mid', mid); pl.classList.toggle('alarm', alarm); pl.style.top = top ? top + 'px' : '';
      pl.style.opacity = s.pa; pl.style.transform = `scale(${s.pop})`;
      document.getElementById('flash').style.opacity = s.flash;
      document.getElementById('dim').style.opacity = 1 - s.dim;
      document.getElementById('link').style.opacity = s.link;
    }, [s, plateHtml(s.pl, t), !!p.mid, !!p.alarm, p.top || 0]);
    await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
  };
  if (TEST) {
    for (const t of [0.1, 1.0, 3.0, 4.9, 5.5, 6.5, 7.6, 8.0, 9.0, 10.3, 11.8]) await draw(t, path.join(OUT, `test_${String(Math.round(t * 100)).padStart(4, '0')}.jpg`));
  } else {
    const frames = path.join(OUT, 'frames'); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames);
    const N = Math.round(TOTAL * FPS);
    for (let f = 0; f < N; f++) await draw(f / FPS + 1e-4, path.join(frames, 'f' + String(f).padStart(4, '0') + '.jpg'));
    console.log('frames', N);
  }
  fs.writeFileSync(path.join(OUT, 'timing.json'), JSON.stringify({ total: TOTAL, cd0: CD0, up: UP, linkAt: LINK_AT, segs: segs.map(({ a, b, pl, img, pick }) => ({ a, b, pl, img, pick: !!pick })) }, null, 1));
  await browser.close();
})();
