/* Touchline profile picture (1080x1080): the game's own ball mark in a green ring on a mown-pitch background.
 *   NODE_PATH=$(npm root -g) node marketing/touchline/avatar.js <out.png> */
const { chromium } = require('playwright');
const path = require('path');
// A proper football: centre pentagon, five outer pentagons (clipped by the edge), seams between them, sphere shading.
function ballSvg(size) {
  const pol = (cx, cy, r, a0) => [...Array(5)].map((_, j) => { const a = (a0 + 72 * j) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const pts = p => p.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ');
  const c0 = pol(0, 0, 16, -90), outers = [];
  for (let k = 0; k < 5; k++) { const a = (-90 + 72 * k) * Math.PI / 180; const cx = 47 * Math.cos(a), cy = 47 * Math.sin(a); outers.push({ cx, cy, v: pol(cx, cy, 15, -90 + 72 * k + 180) }); }
  let seams = '';
  for (let k = 0; k < 5; k++) {
    const o = outers[k], n = outers[(k + 1) % 5];
    seams += `<line x1="${c0[k][0]}" y1="${c0[k][1]}" x2="${o.v[0][0]}" y2="${o.v[0][1]}"/>`;
    const near = (from, to) => from.v.reduce((best, q) => (Math.hypot(q[0] - to.cx, q[1] - to.cy) < Math.hypot(best[0] - to.cx, best[1] - to.cy) ? q : best));
    const p = near(o, n), q = near(n, o);
    seams += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"/>`;
  }
  return `<svg viewBox="-50 -50 100 100" width="${size}" height="${size}"><defs>
<radialGradient id="g" cx="36%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#e9efeb"/><stop offset="1" stop-color="#a9b7ae"/></radialGradient>
<clipPath id="c"><circle r="48"/></clipPath></defs>
<circle r="48" fill="url(#g)"/>
<g clip-path="url(#c)" stroke="#0a1410" stroke-width="2.4" stroke-linecap="round" fill="none">${seams}
<g fill="#0a1410" stroke-linejoin="round"><polygon points="${pts(c0)}"/>${outers.map(o => `<polygon points="${pts(o.v)}"/>`).join('')}</g></g>
<circle r="48" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="1.4"/></svg>`;
}
const ball = ballSvg(612);
const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1080px;overflow:hidden;background:#060b08;position:relative}
.stripes{position:absolute;inset:0;background:repeating-linear-gradient(90deg,#08110c 0 135px,#0b1a12 135px 270px)}
.glow{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(52,229,127,.28) 0,rgba(52,229,127,.08) 38%,rgba(6,11,8,0) 62%)}
.line{position:absolute;left:50%;top:50%;border:7px solid rgba(255,255,255,.16);border-radius:50%;transform:translate(-50%,-50%)}
.ring{position:absolute;left:50%;top:50%;width:690px;height:690px;transform:translate(-50%,-50%);border-radius:50%;border:30px solid #34e57f;box-shadow:0 0 90px rgba(52,229,127,.45),inset 0 0 60px rgba(0,0,0,.55);background:radial-gradient(circle,#0f2218 0,#08130d 70%)}
.ball{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);filter:drop-shadow(0 22px 26px rgba(0,0,0,.6))}
</style><div class="stripes"></div><div class="glow"></div>
<div class="line" style="width:900px;height:900px"></div>
<div class="ring"></div><div class="ball">${ball}</div>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
  await p.setContent(html); await p.screenshot({ path: path.resolve(process.argv[2]), type: 'png' }); await b.close();
})();
