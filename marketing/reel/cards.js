/* Renders the caption plates (transparent PNGs, 1080x1920) and the end card (opaque) for the reel, in the game's own fonts.
 *   NODE_PATH=$(npm root -g) node marketing/reel/cards.js <outdir> */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { start } = require('../../tools/dev-server');

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });

// text for each caption, one array entry per plate line
const CAPS = {
  c1: ['ONE OF THESE NINE', 'DID IT.'],
  c2: ['EVERY WITNESS TALKS.', 'SOME OF THEM LIE.'],
  c3: ['TRUST. DOUBT.', 'KEEP YOUR NOTES.'],
  c4: ['RULE PEOPLE OUT.'],
  c5: ['ONE ACCUSATION.', 'MAKE IT COUNT.'],
  c6: ['RIGHT CALL.', 'CLIMB TO SHERLOCK.'],
};

const CSS = `
  html, body { background: transparent !important; margin: 0; padding: 0; min-height: 0 !important; }
  body { width: 360px; height: 640px; overflow: hidden; }
  .cap { position: fixed; left: 0; right: 0; top: 68px; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 0 16px; }
  .capline { display: inline-block; padding: 6px 11px 3px; background: #1b2521; color: #fbfcf7; border: 3px solid #1b2521;
    box-shadow: 5px 5px 0 #f0c000; font: 800 31px/1 'Big Shoulders Display', 'Arial Narrow', Impact, sans-serif; letter-spacing: .015em; white-space: nowrap; }
  .capline:nth-child(1) { transform: rotate(-1.4deg); }
  .capline:nth-child(2) { transform: rotate(.9deg); margin-left: 18px; }
`;

(async () => {
  const server = await start(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await page.goto(base + '/');
  await page.evaluate(() => document.fonts.ready);

  for (const [name, lines] of Object.entries(CAPS)) {
    await page.evaluate(([css, ls]) => {
      document.head.insertAdjacentHTML('beforeend', '<style id="reelcss">' + css + '</style>');
      document.body.innerHTML = '<div class="cap">' + ls.map(l => '<span class="capline">' + l + '</span>').join('') + '</div>';
    }, [CSS, lines]);
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(OUT, name + '.png'), omitBackground: true });
    await page.evaluate(() => { const s = document.getElementById('reelcss'); if (s) s.remove(); });
    await page.goto(base + '/'); await page.evaluate(() => document.fonts.ready);
  }

  // end card
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    const skins = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#5e3b26'];
    const rows = [
      { coat: 'red', hair: 'black', hat: 'tophat', glasses: 'no', hold: 'umbrella', skin: skins[1] },
      { coat: 'blue', hair: 'blonde', hat: 'cap', glasses: 'yes', hold: 'nothing', skin: skins[0] },
      { coat: 'green', hair: 'gray', hat: 'beanie', glasses: 'no', hold: 'briefcase', skin: skins[3] },
      { coat: 'yellow', hair: 'brown', hat: 'none', glasses: 'yes', hold: 'flower', skin: skins[2] },
      { coat: 'purple', hair: 'black', hat: 'cap', glasses: 'no', hold: 'nothing', skin: skins[4] },
    ];
    const figs = rows.map((s, i) => '<div class="ef"><span class="efig">' + Figures.suspect(s) + '</span><span class="plate2">' + (i + 1) + '</span></div>').join('');
    const style = document.createElement('style');
    style.textContent = `
      html, body { margin: 0; padding: 0; min-height: 0 !important; background: #101715 !important; }
      body { width: 360px; height: 640px; overflow: hidden; display: block; padding: 0 !important; }
      .end { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto 1fr; align-content: start; padding: 112px 22px 0; color: #e5eee8; }
      .end h1 { margin: 0; font: 800 88px/.88 'Big Shoulders Display', 'Arial Narrow', Impact, sans-serif; text-transform: uppercase; letter-spacing: .005em; }
      .end h1 span { display: block; }
      .figs { display: flex; gap: 8px; margin: 30px 0 0; padding: 14px 8px 0; background: #1c2825; border: 2px solid #6b8479; align-items: flex-end;
        background-image: repeating-linear-gradient(to bottom, transparent 0, transparent 29px, rgba(208,232,220,.15) 29px, rgba(208,232,220,.15) 30px); }
      .ef { position: relative; flex: 1 1 0; min-width: 0; }
      .efig svg { display: block; width: 100%; height: auto; }
      .plate2 { position: absolute; left: 50%; bottom: 6%; transform: translateX(-50%); min-width: 20px; text-align: center; padding: 0 5px; background: #fbfbf4; color: #111; border: 2px solid #111; font: 800 15px/1.2 'Big Shoulders Display', sans-serif; }
      .tag { margin: 26px 0 0; font: 700 20px/1.25 'Archivo', system-ui, sans-serif; }
      .play { margin: 18px 0 0; display: inline-block; justify-self: start; padding: 9px 14px 8px; background: #f0c000; color: #231e00; border: 3px solid #231e00; box-shadow: 5px 5px 0 #000; font: 800 28px/1 'Big Shoulders Display', sans-serif; text-transform: uppercase; letter-spacing: .02em; }
      .url { margin: 14px 0 0; font: 700 18px/1.2 'Archivo', system-ui, sans-serif; color: #9fb0a7; }
    `;
    document.head.appendChild(style);
    document.body.innerHTML = '<div class="end"><h1><span>Nine</span><span>Suspects</span></h1><div class="figs">' + figs + '</div><div><p class="tag">A new detective puzzle every day. Free.</p><span class="play">Link in bio</span><p class="url">ninesuspects.vercel.app</p></div></div>';
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'end.png') });

  await browser.close(); server.close();
  console.log('cards written to', OUT);
})().catch(e => { console.error(e); process.exit(1); });
