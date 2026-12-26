/* Reel 4 stills: the lineup wall at the start, after each clue (eliminated suspects crossed off by the real game UI) and after the accusation, plus the case text as JSON.
 *   NODE_PATH=$(npm root -g) node marketing/reel2/capture.js <outdir>
 * Uses a fixed ranked id (an easy all-truthful case), never today's daily. */
process.env.NS_MIN_THINK_MS = '0';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { start } = require('../../tools/dev-server');
const store = require('../../api/_lib/store');
const Auth = require('../../api/_lib/auth');
const Cases = require('../../api/_lib/cases');
const Engine = require('../../api/_lib/engine');

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const CASE_ID = process.argv[3] || 'r-700-1000049dacf4'; // default: The Missing First Folio (5 witnesses, nobody lies, culprit is suspect 3)
const USER = 'night_owl';

(async () => {
  const found = Cases.caseById(CASE_ID), pub = Engine.publicCase(found.case), rv = Engine.reveal(found.case);
  fs.writeFileSync(path.join(OUT, 'puzzle.json'), JSON.stringify({ title: pub.title, word: pub.word, rule: pub.rule, rating: found.case.rating, culprit: rv.culprit, steps: Cases.reveal(found).steps, statements: pub.witnesses.map(w => ({ name: w.name, text: w.text })), suspects: pub.suspects.map(s => ({ i: s.i, name: s.name })) }, null, 1));
  const server = await start(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  const reg = await fetch(base + '/api/auth', { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ action: 'register', username: USER, password: 'demo-pass-12345' }) });
  const token = new RegExp(Auth.COOKIE + '=([^;]+)').exec(reg.headers.get('set-cookie'))[1];
  await store.cmd('SET', 'act:' + USER, JSON.stringify({ id: CASE_ID, at: Date.now() }), 'EX', 86400);
  await store.cmd('HSET', 'st:' + USER, 'mmr', 1000);
  await store.cmd('ZADD', 'lb', 1000, USER);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 440, height: 900 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addCookies([{ name: Auth.COOKIE, value: token, url: base }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('ns:v2:seen', 'true'); localStorage.setItem('theme', 'light'); } catch (e) { /* ignore */ } });
  const page = await ctx.newPage();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(base + '/#/ranked');
  await page.waitForSelector('.case .slot');
  await page.addStyleTag({ content: '.toast,.actionbar{display:none!important} *{scroll-behavior:auto!important,animation:none!important}' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.locator('#wall').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.locator('#wall').screenshot({ path: path.join(OUT, 'wall.png') });
  // walk the clues: cross off everyone the statements have already cleared, and shoot the wall after each clue
  const steps = Cases.reveal(found).steps;
  const off = steps[steps.length - 1].left[0] === rv.culprit ? 0 : 1; // walkthrough numbers suspects from 0 or from 1
  const gone = new Set(); let lastI = null;
  for (let k = 0; k < steps.length; k++) {
    const keep = new Set(steps[k].left.map(n => n - off));
    for (let i = 0; i < 9; i++) {
      if (keep.has(i) || gone.has(i)) continue;
      await page.locator(`.pick[data-i="${i}"]`).click();
      await page.locator('[data-act="cross"]').click();
      gone.add(i); lastI = i;
    }
    if (lastI !== null) { await page.locator(`.pick[data-i="${lastI}"]`).click(); lastI = null; } // click again to deselect, so no selection box shows
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(150);
    await page.locator('#wall').screenshot({ path: path.join(OUT, `wall_${k + 1}.png`) });
  }
  await page.locator(`.pick[data-i="${rv.culprit}"]`).click();
  await page.evaluate(() => document.querySelector('#btnAccuse').click());
  await page.waitForSelector('#dlg[open] [data-act="doaccuse"]');
  await page.locator('[data-act="doaccuse"]').click();
  await page.waitForSelector('#dlg[open] .mmr-line');
  await page.locator('#dlgClose').click();
  await page.waitForFunction(() => !document.querySelector('#dlg').open);
  await page.locator('#wall').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.locator('#wall').screenshot({ path: path.join(OUT, 'wall_guilty.png') });
  await browser.close(); server.close();
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
