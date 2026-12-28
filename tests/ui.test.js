/* Browser test for the whole game: home, case file, notes, accusing, sign-in, ranked, leaderboard.
 *   NODE_PATH=$(npm root -g) node tests/ui.test.js        (needs Playwright + Chromium)
 *   SHOTS=/some/dir node tests/ui.test.js                 (also saves screenshots) */
process.env.NS_MIN_THINK_MS = '0';
process.env.STATS_TOKEN = 'ui-test-stats-key-123456';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { start } = require('../tools/dev-server');

const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, bad = 0;
const ok = (c, m) => { if (c) pass++; else { bad++; console.log('FAIL:', m); } };

(async () => {
  const server = await start(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // HTTP errors: the Vercel insights script only exists on Vercel, and the one wrong-password sign-in is expected to be a 401
  page.on('response', r => { if (r.status() >= 400 && !/_vercel\/insights/.test(r.url()) && !(r.status() === 401 && /\/api\/auth$/.test(r.url()))) errors.push(r.status() + ' ' + r.url()); });
  page.on('pageerror', e => errors.push(String(e)));
  const shot = async name => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const dlgText = () => page.locator('#dlgBody').innerText();
  const closeDlg = async () => { if (await page.locator('#dlg[open]').count()) { await page.locator('#dlgClose').click(); await page.waitForFunction(() => !document.querySelector('#dlg').open); } };

  // ---- first visit: help opens, home draws ----
  await page.goto(base + '/');
  await page.waitForSelector('#dlg[open]');
  ok(/how to play/i.test(await dlgText()), 'help opens on first visit');
  await shot('01-help');
  await closeDlg();
  await page.waitForSelector('.home .card.daily');
  ok(await page.locator('.tier').count() === 6, 'six practice tiers');
  ok(/Sign in/.test(await page.locator('#btnAcct').innerText()), 'signed-out account button');
  await shot('02-home');

  // ---- tutorial ----
  await page.goto(base + '/#/learn');
  await page.waitForSelector('.coach');
  ok(/Welcome, detective/.test(await page.locator('.coach').innerText()), 'tutorial opens with a coach note');
  await page.locator('[data-act="coachgo"]').click();
  ok(/Trust/.test(await page.locator('.coach').innerText()), 'coach asks for a Trust mark');
  await page.locator('.stmt [data-act="mark"][data-m="t"]').first().click();
  ok(/glasses/.test(await page.locator('.coach').innerText()), 'coach asks to cross someone off');
  await page.locator('.pick[data-i="6"]').click(); await page.locator('[data-act="cross"]').click(); // the culprit, on purpose
  ok(/Careful/.test(await page.locator('.coach').innerText()), 'coach warns when the culprit is crossed off');
  await page.locator('[data-act="cross"]').click(); // put back (the suspect is still selected)
  for (const i of [0, 1, 2, 3, 4, 5, 7, 8]) { await page.locator(`.pick[data-i="${i}"]`).click(); await page.locator('[data-act="cross"]').click(); }
  ok(/One suspect is left/.test(await page.locator('.coach').innerText()), 'coach says one suspect is left');
  await page.locator('.pick[data-i="6"]').click(); await page.locator('#btnAccuse').click(); await page.locator('[data-act="doaccuse"]').click();
  await page.waitForSelector('#dlg[open] .walk');
  ok(/Case closed/i.test(await dlgText()) && await page.locator('.walk li').count() === 5, 'tutorial result shows the walkthrough');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ns:v2:learned'))) === true, 'tutorial marks the player as taught');
  await shot('02b-tutorial-done');
  await closeDlg();
  await page.goto(base + '/#/');
  await page.waitForSelector('.home .card.daily');

  // ---- no sideways scroll at any width, both themes ----
  for (const w of [320, 360, 390, 768, 1100]) {
    await page.setViewportSize({ width: w, height: 900 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(over <= 0, `home overflows sideways at ${w}px by ${over}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  // ---- register ----
  await page.locator('#btnAcct').click();
  await page.waitForSelector('#authForm');
  await page.locator('[data-act="authmode"][data-mode="register"]').click();
  await page.fill('#fUser', 'tester_one');
  await page.fill('#fPass', 'correct horse battery');
  await shot('03-register');
  await page.locator('#fGo').click();
  await page.waitForSelector('#btnAcct .acct-name');
  ok((await page.locator('#btnAcct .acct-name').innerText()) === 'tester_one', 'account name shown after register');
  ok((await page.locator('#btnAcct .acct-mmr').innerText()) === '1000', 'new account starts at 1000');
  await page.waitForSelector('.card.ladder .big-mmr');

  // ---- daily case ----
  await page.locator('.card.daily [data-act="open"]').click();
  await page.waitForSelector('.case .slot');
  ok(await page.locator('.slot').count() === 9, 'nine suspects drawn');
  const nw = await page.locator('.stmt').count();
  ok(nw >= 5 && nw <= 8, 'five to eight witnesses, got ' + nw);
  ok(await page.locator('.nm').count() === 9, 'names under every figure');
  ok(/lying/.test(await page.locator('.rule').innerText()) || /telling the truth/.test(await page.locator('.rule').innerText()), 'rule line states how many lie');
  const body = await page.locator('.case').innerText();
  ok(!/culprit":|"liars"/.test(await page.content()), 'page source has no leaked answer fields');
  await shot('04-case-top');

  await page.locator('.stmt [data-act="mark"][data-m="t"]').first().click();
  ok(await page.locator('.stmt.trust').count() === 1, 'trust mark applied');
  await page.locator('.stmt [data-act="mark"][data-m="d"]').nth(1).click();
  ok(await page.locator('.stmt.doubt').count() === 1, 'doubt mark applied');
  ok(/Doubting 1 of/.test(await page.locator('.count').innerText()), 'doubt tally shown');
  await page.locator('.pick[data-i="0"]').click();
  ok(await page.locator('.slot.is-selected').count() === 1, 'suspect selected');
  await page.locator('[data-act="cross"]').click();
  ok(await page.locator('.slot.is-out').count() === 1, 'suspect crossed off');
  await page.locator('[data-act="cross"]').click();
  ok(await page.locator('.slot.is-out').count() === 0, 'suspect put back');
  await page.locator('.stmts').scrollIntoViewIfNeeded();
  await shot('05-case-notes');
  const ref = page.locator('.stmt .ref:not(.wref)').first();
  if (await ref.count()) { await ref.click(); ok(await page.locator('.slot.is-selected').count() === 1, 'tapping a name in a statement selects that suspect'); }

  // clues (rated daily: confirm first)
  ok(/Clue 1 of 3/.test(await page.locator('[data-act="clue"]').innerText()), 'clue button offered');
  await page.locator('[data-act="clue"]').click();
  await page.waitForSelector('#dlg[open] [data-act="clueyes"]');
  ok(/second-try/.test(await page.locator('#dlg').innerText()), 'rated daily warns that a clue caps the solve');
  await page.locator('[data-act="clueyes"]').click();
  await page.waitForSelector('.clues li');
  ok(await page.locator('.clues li').count() === 1 && /Clue 2 of 3/.test(await page.locator('[data-act="clue"]').innerText()), 'first clue shown and the button advances');
  ok(/lying|row of the photograph|coat/.test(await page.locator('.clues li').first().innerText()), 'clue text is a real clue');
  await page.locator('.clues').scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  await shot('05b-clue');

  // keyboard
  await page.keyboard.press('3');
  ok(await page.locator('.slot[data-slot="2"].is-selected').count() === 1, 'key 3 selects suspect 3');

  // accuse until the case closes (two tries on daily)
  let closed = false;
  for (let i = 0; i < 9 && !closed; i++) {
    if (await page.locator(`.slot[data-slot="${i}"].is-wrong`).count()) continue;
    await page.locator(`.pick[data-i="${i}"]`).click();
    await page.locator('#btnAccuse').click();
    await page.waitForSelector('#dlg[open] [data-act="doaccuse"]');
    if (i === 0) await shot('06-confirm');
    await page.locator('[data-act="doaccuse"]').click();
    await page.waitForTimeout(500);
    closed = /case closed|got away/i.test(await page.locator('#dlg[open] #dlgBody').innerText().catch(() => ''));
  }
  ok(closed, 'case closes within two accusations');
  const res = await dlgText();
  ok(/was the/i.test(res) && /lying:|told the truth/i.test(res), 'results name the culprit and the liars');
  ok(await page.locator('.mmr-line').count() === 1, 'signed-in daily result is rated');
  ok(/Nine Suspects #\d+/.test(await page.locator('#shareText').innerText()), 'share text built');
  ok(!/culprit|suspect \d/i.test(await page.locator('#shareText').innerText()), 'share text has no spoilers');
  await page.locator('.walk summary').click();
  ok(await page.locator('.walk li').count() === nw, 'walkthrough lists every witness');
  const lastLeft = await page.locator('.walk li').last().locator('.mini i.on').count();
  ok(lastLeft === 1, 'walkthrough ends on one suspect');
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="shareimg"]').click()]);
  ok(dl.suggestedFilename() === 'nine-suspects.png', 'share image downloads as a png');
  await shot('07-results');
  await closeDlg();
  await shot('08-case-done');
  ok(await page.locator('.stmt.lied, .stmt.honest').count() === nw, 'every witness marked honest or lied after the reveal');
  ok(await page.locator('.slot.is-culprit').count() === 1, 'culprit stamped');

  // reload keeps the finished case and the server remembers the rating
  await page.reload();
  await page.waitForSelector('.case .slot');
  ok(await page.locator('.slot.is-culprit').count() === 1 || await page.locator('[data-act="results"]').count() === 1, 'finished case restored after reload');

  // ---- practice ----
  await page.locator('[data-act="home"]').first().click();
  await page.waitForSelector('.tier');
  await page.locator('.tier').nth(0).click();
  await page.waitForSelector('.case .slot');
  ok(/Practice/.test(await page.locator('.case .kicker').innerText()), 'practice case opens');
  await page.locator('[data-act="clue"]').click();
  await page.waitForSelector('.clues li');
  ok(await page.locator('#dlg[open]').count() === 0 && await page.locator('.clues li').count() === 1, 'practice clue is shown straight away');

  // ---- ranked ----
  await page.locator('[data-act="home"]').first().click();
  await page.waitForSelector('[data-act="ranked"]');
  await page.locator('[data-act="ranked"]').click();
  await page.waitForSelector('.case .slot');
  ok(/Ranked/.test(await page.locator('.case .kicker').innerText()), 'ranked case opens');
  ok(await page.locator('[data-act="giveup"]').count() === 1, 'ranked case has a give-up button');
  ok(await page.locator('[data-act="clue"]').count() === 0, 'ranked has no clue button');
  await page.locator('.pick[data-i="4"]').click();
  await page.locator('#btnAccuse').click();
  await page.locator('[data-act="doaccuse"]').click();
  await page.waitForSelector('#dlg[open] .mmr-line');
  ok(/\d{3,4}/.test(await page.locator('.mmr-new').innerText()), 'ranked result shows the new rating');
  await closeDlg();

  // ---- leaderboard ----
  await page.locator('#btnBoard').click();
  await page.waitForSelector('.board li');
  ok(/tester_one/.test(await page.locator('.board').innerText()), 'leaderboard lists the player');
  ok(await page.locator('.board li.me').count() === 1, 'own row highlighted');
  await shot('09-board');
  await closeDlg();

  // ---- sign out and back in ----
  await page.locator('#btnAcct').click();
  await page.waitForSelector('[data-act="logout"]');
  await page.locator('[data-act="logout"]').click();
  await page.waitForFunction(() => /Sign in/.test(document.querySelector('#btnAcct').textContent));
  await page.locator('#btnAcct').click();
  await page.waitForSelector('#authForm');
  await page.fill('#fUser', 'tester_one');
  await page.fill('#fPass', 'wrong password here');
  await page.locator('#fGo').click();
  await page.waitForSelector('#fErr:not([hidden])');
  ok(/wrong|incorrect|try again/i.test(await page.locator('#fErr').innerText()), 'wrong password is refused with a message');
  await page.fill('#fPass', 'correct horse battery');
  await page.locator('#fGo').click();
  await page.waitForSelector('#btnAcct .acct-name');
  ok(true, 'sign back in');

  // ---- desktop and dark ----
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.locator('#brand').click();
  await page.waitForSelector('.home');
  await shot('10-desktop-home-dark');
  await page.locator('.card.daily [data-act="open"]').click();
  await page.waitForSelector('.case .slot');
  await shot('11-desktop-case-dark');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(over <= 0, 'desktop case does not overflow sideways');
  await page.setViewportSize({ width: 320, height: 700 });
  const over320 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(over320 <= 0, 'case at 320px does not overflow sideways by ' + over320);

  // ---- shop: points, buying, wearing ----
  {
    const store = require('../api/_lib/store');
    await store.cmd('HSET', 'inv:tester_one', 'pts', 1000);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(base + '/'); await page.waitForSelector('#btnShop');
    await page.keyboard.press('Escape');
    await page.locator('#btnShop').click(); await page.waitForSelector('.shop-grid .item');
    await page.waitForFunction(() => /1000/.test(document.querySelector('.cp-num').textContent));
    ok(await page.locator('.shop-grid .item').count() === 5, 'shop lists the five walls');
    await page.locator('[data-act="buy"][data-id="neon"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.wall === 'neon');
    ok(/400/.test(await page.locator('.cp-num').innerText()), 'buying neon cost 600 points');
    await page.locator('[data-act="shoptab"][data-kind="stamp"]').click();
    await page.locator('[data-act="buy"][data-id="gold"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.stamp === 'gold');
    await page.locator('[data-act="shoptab"][data-kind="wall"]').click();
    await page.locator('[data-act="equip"][data-id="case-room"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.wall === 'case-room');
    ok(/Need 50 more/.test(await page.locator('.item', { hasText: 'Rainy alley' }).locator('button').innerText()) && (await page.locator('[data-act="equip"][data-id="neon"]').count()) === 1, 'owned items offer Wear, unaffordable ones say how many points are missing');
    ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'shop does not overflow sideways');
    await page.keyboard.press('Escape');
    await page.reload(); await page.waitForSelector('#btnShop'); await page.waitForTimeout(500);
    ok(await page.evaluate(() => document.documentElement.dataset.stamp) === 'gold', 'what you wear is remembered after a reload');
  }
  ok(errors.length === 0, 'no console or page errors: ' + errors.join(' | '));
  // ---- owner stats page ----
  await page.goto(base + '/stats.html');
  await page.fill('#tok', 'wrong key'); await page.locator('#form button').click();
  await page.waitForFunction(() => /not right/.test(document.querySelector('#msg').textContent));
  await page.fill('#tok', process.env.STATS_TOKEN); await page.locator('#form button').click();
  await page.waitForSelector('#out .tile');
  ok(await page.locator('#out .tile').count() === 3 && await page.locator('#out svg.bars rect').count() === 14, 'stats page shows tiles and 14 day bars');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'stats page has no sideways scroll');
  await shot('99-stats');
  await browser.close(); server.close();
  console.log(`\nUI checks passed: ${pass}  failed: ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED:', e); process.exit(2); });
