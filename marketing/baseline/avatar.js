/* Baseline profile picture (1080x1080): a tennis ball in a lime ring on a dark hard court with the baseline and service lines.
 *   NODE_PATH=$(npm root -g) node marketing/baseline/avatar.js <out.png> */
const { chromium } = require('playwright');
const path = require('path');
const ball = `<svg viewBox="-50 -50 100 100" width="612" height="612"><defs>
<radialGradient id="g" cx="36%" cy="30%" r="82%"><stop offset="0" stop-color="#f3ff9a"/><stop offset=".5" stop-color="#d4ff3f"/><stop offset="1" stop-color="#8fb317"/></radialGradient>
<clipPath id="c"><circle r="48"/></clipPath></defs>
<circle r="48" fill="url(#g)"/>
<g clip-path="url(#c)" fill="none" stroke="#fbfff0" stroke-width="3.4" stroke-linecap="round">
<path d="M -33 -44 C -9 -20 -9 20 -33 44"/><path d="M 33 -44 C 9 -20 9 20 33 44"/></g>
<circle r="48" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="1.4"/></svg>`;
const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1080px;overflow:hidden;background:#070b0e;position:relative}
.court{position:absolute;inset:0;background:linear-gradient(180deg,#0c1820,#08121a)}
.glow{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(212,255,63,.26) 0,rgba(212,255,63,.07) 38%,rgba(7,11,14,0) 62%)}
.hl{position:absolute;background:rgba(255,255,255,.16)}
.ring{position:absolute;left:50%;top:50%;width:690px;height:690px;transform:translate(-50%,-50%);border-radius:50%;border:30px solid #d4ff3f;box-shadow:0 0 90px rgba(212,255,63,.42),inset 0 0 60px rgba(0,0,0,.55);background:#0a1218}
.ball{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);filter:drop-shadow(0 22px 26px rgba(0,0,0,.6))}
</style><div class="court"></div><div class="glow"></div>
<div class="hl" style="left:0;right:0;top:150px;height:8px"></div>
<div class="hl" style="left:0;right:0;top:930px;height:8px"></div>
<div class="hl" style="left:538px;width:8px;top:150px;height:780px"></div>
<div class="ring"></div><div class="ball">${ball}</div>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
  await p.setContent(html); await p.screenshot({ path: path.resolve(process.argv[2]), type: 'png' }); await b.close();
})();
