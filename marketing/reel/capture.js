/* Captures sharp stills of the real game for the Instagram reel. Uses a fixed ranked-style case (never today's daily).
 *   NODE_PATH=$(npm root -g) node marketing/reel/capture.js <outdir>
 * Stills are 1440x2560 (360x640 at 4x) so the video can zoom without going soft. The only edits to the page are cosmetic:
 * the sticky action bar is hidden, the dev server address in the share text becomes the real address, and the
 * single-player "rank 1" label is removed because the demo account is alone on a throwaway leaderboard. */
process.env.NS_MIN_THINK_MS = '0';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { start } = require('../../tools/dev-server');
const store = require('../../api/_lib/store');
const Auth = require('../../api/_lib/auth');

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const CASE_ID = 'r-1750-000000abdeef'; // The Midnight Express, 7 witnesses, 2 lying
const USER = 'night_owl';
const W = 360, H = 640, DSF = 4;

(async () => {
  const server = await start(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  const reg = await fetch(base + '/api/auth', { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ action: 'register', username: USER, password: 'demo-pass-12345' }) });
  const token = new RegExp(Auth.COOKIE + '=([^;]+)').exec(reg.headers.get('set-cookie'))[1];
  await store.cmd('SET', 'act:' + USER, JSON.stringify({ id: CASE_ID, at: Date.now() }), 'EX', 86400);
  await store.cmd('HSET', 'st:' + USER, 'mmr', 1500);
  await store.cmd('ZADD', 'lb', 1500, USER);

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
  await ctx.addCookies([{ name: Auth.COOKIE, value: token, url: base }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('ns:v2:seen', 'true'); } catch (e) { /* ignore */ } });
  const page = await ctx.newPage();
  await page.goto(base + '/#/ranked');
  await page.waitForSelector('.case .slot');
  await page.addStyleTag({ content: '.toast,.actionbar{display:none!important} *{scroll-behavior:auto!important} dialog{margin-top:176px!important}' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const shot = (name, opts) => page.screenshot(Object.assign({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 92 }, opts || {}));
  // put the top edge of an element at y css pixels from the top of the screen
  const place = (sel, y) => page.evaluate(([s, o]) => { const el = document.querySelector(s); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - o); document.activeElement && document.activeElement.blur(); }, [sel, y]);
  const settle = () => page.waitForTimeout(250);

  // 1. the lineup, all nine
  await place('#wall', 170); await settle();
  await shot('s1');

  // 2. all the statements, tall, for a slow pan
  const box = await page.evaluate(() => { const r = document.querySelector('.witnesses').getBoundingClientRect(); return { top: r.top + window.scrollY, h: r.height }; });
  await page.screenshot({ path: path.join(OUT, 's2tall.jpg'), type: 'jpeg', quality: 92, fullPage: true, clip: { x: 0, y: box.top - 190, width: W, height: box.h + 190 + 30 } });
  console.log('tall header offset (css px from top of tall image):', 190);

  // 3. the notebook: trust and doubt
  for (const [w, m] of [[0, 't'], [1, 'd'], [2, 't'], [3, 't'], [4, 't'], [5, 'd'], [6, 't']]) await page.locator(`.stmt[data-w="${w}"] [data-m="${m}"]`).click();
  await place('.witnesses', 172); await settle();
  await shot('s3');

  // 4. rule suspects out, leave three standing, pick the one that fits
  for (const i of [2, 5, 8, 3, 4, 7]) {
    await page.locator(`.pick[data-i="${i}"]`).click();
    await page.locator(`[data-act="cross"][data-i="${i}"]`).click();
  }
  await page.locator('.pick[data-i="0"]').click();
  await place('#wall', 170); await settle();
  await shot('s4');

  // 5. accuse
  await page.evaluate(() => document.querySelector('#btnAccuse').click());
  await page.waitForSelector('#dlg[open] [data-act="doaccuse"]');
  await settle();
  await shot('s5a');
  await page.locator('[data-act="doaccuse"]').click();
  await page.waitForSelector('#dlg[open] .mmr-line');
  await page.waitForTimeout(500);
  console.log('rating after:', await page.locator('.mmr-new').innerText(), await page.locator('.mmr-d').innerText());
  await page.evaluate(() => {
    const sh = document.querySelector('#shareText'); if (sh) sh.remove();
    document.querySelectorAll('.mmr-line .muted').forEach(m => { m.textContent = m.textContent.replace(/\s*\u00b7\s*rank \d+/, ''); });
  });
  await page.waitForTimeout(150);
  await shot('s6');
  await page.locator('#dlgClose').click();
  await page.waitForFunction(() => !document.querySelector('#dlg').open);
  await place('#wall', 170); await page.waitForTimeout(700);
  await shot('s5b');

  await browser.close();
  server.close();
  console.log('stills written to', OUT);
})().catch(e => { console.error(e); process.exit(1); });
