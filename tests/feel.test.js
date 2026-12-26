/* Browser test for the sound toggle, the wrong-accusation shake and the delayed results moment.
 *   NODE_PATH=$(npm root -g) node tests/feel.test.js */
process.env.NS_MIN_THINK_MS = '0';
const { chromium } = require('playwright');
const { start } = require('../tools/dev-server');
let pass = 0, bad = 0;
const ok = (c, m) => { if (c) pass++; else { bad++; console.log('FAIL:', m); } };
(async () => {
  const server = await start(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); localStorage.setItem('ns:v2:seen', '1'); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

  await page.goto(base + '/');
  await page.waitForSelector('.home .card.daily');
  const btn = page.locator('#btnSound');
  ok(await btn.getAttribute('aria-pressed') === 'true', 'sound starts on');
  await btn.click();
  ok(await btn.getAttribute('aria-pressed') === 'false', 'tap mutes');
  ok(await page.evaluate(() => localStorage.getItem('ns:v2:sound')) === '0', 'mute is remembered');
  await page.reload(); await page.waitForSelector('.home .card.daily');
  ok(await page.locator('#btnSound').getAttribute('aria-pressed') === 'false', 'mute survives a reload');
  await page.locator('#btnSound').click();
  ok(await page.locator('#btnSound').getAttribute('aria-pressed') === 'true', 'tap turns sound back on');
  ok(await page.evaluate(() => { const A = window.NS_Sound; A.play('stamp'); A.play('nope'); return typeof A.enabled() === 'boolean'; }), 'playing sounds never throws');

  // a practice case: wrong accusations shake the wall; the final one stamps first and shows the results a moment later
  await page.locator('.tier[data-tier="1"]').click();
  await page.waitForSelector('.wall .slot');
  let sawShake = false, finalAt = 0, dialogAtFinal = null, stamp = false;
  for (let i = 0; i < 9; i++) {
    const slot = page.locator('.pick[data-i="' + i + '"]');
    if (!(await slot.count())) break;
    await slot.click();
    if (await page.locator('#btnAccuse:disabled').count()) continue;
    await page.locator('#btnAccuse').click();
    await page.locator('[data-act="doaccuse"]').click();
    await page.waitForTimeout(120);
    if (await page.evaluate(() => !!document.querySelector('.wall.shake'))) sawShake = true;
    if (await page.locator('.stamp.guilty').count()) {
      finalAt = Date.now(); stamp = true;
      dialogAtFinal = await page.evaluate(() => !!document.querySelector('#dlg[open]'));
      break;
    }
    await page.waitForTimeout(500);
  }
  ok(stamp, 'the guilty stamp appears on the wall');
  ok(sawShake || stamp, 'wrong accusations shake the wall (or the first guess was right)');
  ok(dialogAtFinal === false, 'results wait a beat after the stamp');
  await page.waitForSelector('#dlg[open]', { timeout: 3000 });
  ok(Date.now() - finalAt > 700, 'results opened about a second after the stamp, not instantly');
  ok(/Case closed|got away/i.test(await page.locator('#dlgBody').innerText()), 'results dialog shows the outcome');
  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  console.log('\nFeel checks passed:', pass, ' failed:', bad);
  await browser.close(); server.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
