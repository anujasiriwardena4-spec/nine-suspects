/* Renders the PNG icons and the social preview image.
   Usage: node tools/render-assets.js
   Needs Playwright (global or local) with Chromium installed. */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'icons', 'icon.svg'), 'utf8');

const ICONS = [
  ['icons/icon-192.png', 192],
  ['icons/icon-512.png', 512],
  ['icons/icon-maskable-512.png', 512], // dots already sit inside the 80% safe zone
  ['icons/apple-touch-icon.png', 180],
];

(async () => {
  const browser = await chromium.launch();
  for (const [file, size] of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent('<style>html,body{margin:0}svg{display:block;width:' + size + 'px;height:' + size + 'px}</style>' + svg);
    await page.screenshot({ path: path.join(root, file) });
    await page.close();
    console.log('wrote', file);
  }

  // 1200x630 layout, rendered at 0.75 scale: 900x473 is above the 600x315 large-card minimum and keeps the file small
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 0.75 });
  await og.goto('file://' + path.join(root, 'tools', 'og.html') + (process.argv[2] ? '#' + process.argv[2] : ''));
  await og.waitForFunction(() => document.title === 'ready');
  await og.evaluate(() => document.fonts.ready);
  await og.screenshot({ path: path.join(root, 'og.png') });
  console.log('wrote og.png');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
