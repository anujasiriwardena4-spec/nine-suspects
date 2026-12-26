/* Profile picture: the game's own lineup of nine in a circle, magnifying glass on one suspect. 1080x1080 PNG.
 * Everything that matters sits inside the circle, because Instagram crops profile pictures to a circle.
 *   NODE_PATH=$(npm root -g) node marketing/avatar/make.js out.png */
const path = require('path');
const { chromium } = require('playwright');
const Figures = require('../../figures.js');
const people = [
  { skin: '#f2c9a0', coat: 'red', hair: 'brown', hat: 'none', glasses: 'no', hold: 'nothing' },
  { skin: '#c68a5b', coat: 'blue', hair: 'black', hat: 'cap', glasses: 'yes', hold: 'nothing' },
  { skin: '#e0a97a', coat: 'green', hair: 'blonde', hat: 'tophat', glasses: 'no', hold: 'nothing' },
  { skin: '#a56a43', coat: 'yellow', hair: 'black', hat: 'none', glasses: 'yes', hold: 'nothing' },
  { skin: '#f2c9a0', coat: 'purple', hair: 'gray', hat: 'beanie', glasses: 'no', hold: 'nothing' },
  { skin: '#7c4a2d', coat: 'red', hair: 'black', hat: 'none', glasses: 'no', hold: 'nothing' },
  { skin: '#e0a97a', coat: 'green', hair: 'brown', hat: 'beanie', glasses: 'yes', hold: 'nothing' },
  { skin: '#c68a5b', coat: 'yellow', hair: 'gray', hat: 'cap', glasses: 'no', hold: 'nothing' },
  { skin: '#f2c9a0', coat: 'blue', hair: 'blonde', hat: 'none', glasses: 'yes', hold: 'nothing' },
];
const CW = 230, PITCH = 232, GX = (1080 - CW * 3) / 2, GY = (1080 - (PITCH * 2 + CW * 1.3)) / 2 + 8;
let cells = '';
people.forEach((p, i) => {
  const x = GX + (i % 3) * CW, y = GY + Math.floor(i / 3) * PITCH;
  cells += `<div class="cell ${i === 4 ? 'hero' : ''}" style="left:${x}px;top:${y}px;z-index:${Math.floor(i / 3) + (i === 4 ? 6 : 1)}">${Figures.suspect(p)}</div>`;
});
const fcx = GX + CW * 1.5, fcy = GY + PITCH + CW * 0.56;
const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1080px;background:#101715;position:relative;overflow:hidden}
#disc{position:absolute;inset:0;border-radius:50%;overflow:hidden;border:26px solid #f0c000;
  background:
    radial-gradient(120% 70% at 50% 0%,rgba(255,255,255,.3),transparent 62%),
    repeating-linear-gradient(to bottom,transparent 0,transparent 92px,rgba(30,45,38,.16) 92px,rgba(30,45,38,.16) 94px),
    #c3cfc4;
  box-shadow:inset 0 0 100px rgba(0,0,0,.3)}
.cell{position:absolute;width:${CW}px}
.cell svg{width:100%;height:auto;display:block;filter:drop-shadow(2px 6px 4px rgba(20,28,24,.35))}
.cell:not(.hero) svg{opacity:.88;filter:saturate(.78) drop-shadow(2px 6px 4px rgba(20,28,24,.3))}
#glow{position:absolute;left:${fcx - 230}px;top:${fcy - 230}px;width:460px;height:460px;background:radial-gradient(closest-side,rgba(240,192,0,.6),transparent);z-index:5}
#lens{position:absolute;left:${fcx - 118}px;top:${fcy - 118}px;width:300px;height:300px;z-index:9}
</style>
<div id="disc"><div id="glow"></div>${cells}
<svg id="lens" viewBox="0 0 300 300">
  <circle cx="118" cy="118" r="88" fill="rgba(255,255,255,.12)" stroke="#101715" stroke-width="36"/>
  <circle cx="118" cy="118" r="88" fill="none" stroke="#f0c000" stroke-width="22"/>
  <path d="M64 86A62 62 0 0 1 106 56" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="9" stroke-linecap="round"/>
  <path d="M182 182L268 268" stroke="#101715" stroke-width="46" stroke-linecap="round"/>
  <path d="M182 182L268 268" stroke="#f0c000" stroke-width="30" stroke-linecap="round"/>
</svg></div>`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
  const f = path.resolve(path.dirname(process.argv[2]), 'avatar.html');
  require('fs').writeFileSync(f, html);
  await page.goto('file://' + f);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: process.argv[2], type: 'png' });
  await browser.close();
  console.log('wrote', process.argv[2]);
})();
