'use strict';
// Drives the real page in jsdom. Usage: node tests/ui.test.js   (needs the "jsdom" package)
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const E = require('../engine.js');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let html = read('index.html');
['engine.js', 'figures.js', 'app.js'].forEach(f => {
  html = html.replace('<script src="' + f + '" defer></script>', () => '<script>' + read(f) + '</script>');
});
html = html.replace('<script defer src="/_vercel/insights/script.js"></script>', '');
html = html.replace('<body>', '<body><script>window.__NS_FAST__ = true;</script>');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

function load(opts) {
  opts = opts || {};
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(html, {
    url: 'https://nine.test/' + (opts.hash || ''), runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      for (const [k, v] of Object.entries(opts.storage || {})) w.localStorage.setItem(k, v);
      if (!opts.help) w.localStorage.setItem('ns:v1:help', '1');
      w.scrollTo = () => {};
      if (opts.share) w.navigator.share = () => Promise.resolve();
    },
  });
  const w = dom.window, d = w.document;
  const g = {
    w, d, errors,
    $: s => d.querySelector(s), $$: s => [...d.querySelectorAll(s)],
    dialogOpen: () => d.querySelector('#dlg').open || d.querySelector('#dlg').hasAttribute('open'),
    dialogTitle: () => (d.querySelector('#dlgBody h2') || {}).textContent,
    stats: () => JSON.parse(w.localStorage.getItem('ns:v1:stats') || 'null'),
    saved: n => JSON.parse(w.localStorage.getItem('ns:v1:case:' + n) || 'null'),
    dump() { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; },
    ask: attr => g.$('button.wcard[data-attr="' + attr + '"]').click(),
    pick: i => g.$$('#wall .pick')[i].click(),
    accuse: () => g.$('#btnAccuse').click(),
    live: () => g.$$('#wall .slot').map((s, i) => i).filter(i => {
      const s = g.$$('#wall .slot')[i]; return !s.classList.contains('is-out') && !s.classList.contains('is-wrong');
    }),
    key: k => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true })),
  };
  return g;
}

const today = E.dayNumber(new Date());
const cs = E.caseFor(today);
const culprit = cs.culprit;
const others = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => i !== culprit);
const seenHelp = { 'ns:v1:help': '1' };

// 1. Fresh load
let g = load({ help: true });
ok(g.errors.length === 0, 'no script errors on load: ' + g.errors.join(' | '));
ok(g.dialogOpen() && g.dialogTitle() === 'How to play', 'help opens on first visit');
g.$('#dlgClose').click();
ok(!g.dialogOpen(), 'help closes');
ok(g.$('#caseLabel').textContent === 'Case no. ' + today, 'case label');
ok(g.$('#diff').textContent.includes(cs.difficulty), 'difficulty pill shows ' + cs.difficulty);
ok(g.$$('#wall .slot').length === 9 && g.$$('#wall svg.figure').length === 9, 'nine suspects drawn');
ok(g.$$('button.wcard').length === 5, 'five witnesses to question');
ok(/^9\s*suspects left/.test(g.$('#remain').textContent), 'nine suspects left: ' + g.$('#remain').textContent);
ok(g.$('#btnAccuse').disabled, 'accuse disabled at start');
ok(g.$$('#wall .pick:disabled').length === 0, 'every suspect can be picked at start');
ok(g.$('#wCount').textContent === '0 of 5 questioned', 'witness counter');

// 2. Questioning a witness
const first = E.ORDER[0];
g.ask(first);
const afterFirst = E.consistent(cs, [first]);
ok(g.$('.wcard.asked .wsay').textContent === cs.statements[first].text, 'statement text shown');
ok(g.$$('#wall .slot.is-out').length === 9 - afterFirst.length, 'ruled-out suspects dimmed');
ok(g.$$('#wall .pick:disabled').length === 9 - afterFirst.length, 'ruled-out suspects cannot be picked');
ok(new RegExp('^' + afterFirst.length + '\\s*suspect').test(g.$('#remain').textContent), 'remaining count updates');
ok(g.$('.wcut').textContent === (9 - afterFirst.length ? '\u2212' + (9 - afterFirst.length) : '0'), 'cut badge: ' + g.$('.wcut').textContent);
ok(g.$$('button.wcard').length === 4, 'asked witness no longer a button');
ok(g.$('#wCount').textContent === '1 of 5 questioned', 'counter after one question');
ok(g.saved(today).asked.join() === first, 'progress saved');
const outIdx = g.$$('#wall .slot').findIndex(s => s.classList.contains('is-out'));
if (outIdx !== -1) { g.pick(outIdx); ok(g.$('#btnAccuse').disabled, 'cannot select a ruled-out suspect'); }
const liveNow = g.live();
if (liveNow.length > 1) {
  g.pick(liveNow[0]);
  ok(g.$('#btnAccuse').textContent === 'Accuse suspect ' + (liveNow[0] + 1), 'accuse label follows selection');
  g.pick(liveNow[0]);
  ok(g.$('#btnAccuse').disabled, 'tapping again deselects');
}

// 3. Winning along the fastest route, then reload
g = load({ storage: seenHelp });
cs.fastest.forEach(a => g.ask(a));
ok(g.live().length === 1 && g.live()[0] === culprit, 'fastest route isolates the culprit');
ok(g.$('#btnAccuse').textContent === 'Accuse suspect ' + (culprit + 1), 'sole suspect is auto-selected');
g.accuse();
ok(g.dialogOpen() && g.dialogTitle() === 'Case closed', 'result dialog on win');
const pts = cs.par;
ok(g.$('.rating').textContent === E.rating(pts) && g.$('.pts').textContent === pts + (pts === 1 ? ' point' : ' points'), 'rating and points: ' + g.$('.rating-line').textContent);
ok(/fastest route/i.test(g.$('.route').textContent) && g.$('.route').textContent.includes('You found'), 'fastest-route message: ' + g.$('.route').textContent);
const shareTxt = g.$('.share').textContent;
ok(shareTxt.includes('Nine Suspects No. ' + today + ' (' + cs.difficulty + ')') && shareTxt.includes('\uD83D\uDFE9') && !shareTxt.includes('\uD83D\uDFE5'), 'share text: ' + JSON.stringify(shareTxt));
ok(shareTxt.split('\n').pop() === 'https://nine.test/', 'daily share link has no hash');
ok((shareTxt.match(/\uD83D\uDFE8/g) || []).length === pts, 'one yellow square per witness');
ok(/Next case in \d\d:\d\d:\d\d/.test(g.$('#dlgBody .next').textContent), 'countdown shown');
let s1 = g.stats();
ok(s1 && s1.played === 1 && s1.wins === 1 && s1.streak === 1 && s1.dist[pts] === 1, 'stats recorded: ' + JSON.stringify(s1));
ok(g.$('.slot.is-culprit') && !g.$('.stamp.guilty').hidden, 'culprit stamped');
ok(g.$('#btnAccuse').textContent === 'View results', 'button becomes View results');
ok(g.$$('.wcard.missed').length === 5 - cs.fastest.length, 'unasked witnesses revealed after the case');
const saved = g.dump();
g = load({ storage: saved });
ok(g.errors.length === 0 && !g.dialogOpen(), 'reload shows finished case without dialog');
ok(g.$('#btnAccuse').textContent === 'View results' && g.$$('.slot.is-culprit').length === 1, 'finished state restored');
g.$('#btnAccuse').click();
ok(g.dialogTitle() === 'Case closed' && g.stats().played === 1, 'results reopen without recounting');

// 4. Wrong accusations: lose after three
g = load({ storage: seenHelp });
g.pick(others[0]); g.accuse();
ok(g.$$('.pip.used').length === 1 && g.$$('.slot.is-wrong').length === 1, 'first wrong accusation recorded');
ok(/alibi/i.test(g.$('#feedback').textContent) && /2 points/.test(g.$('#feedback').textContent), 'alibi message: ' + g.$('#feedback').textContent);
ok(g.$$('#wall .pick:disabled').length === 1, 'accused suspect is locked');
g.pick(others[1]); g.accuse();
g.pick(others[2]); g.accuse();
ok(g.dialogOpen() && g.dialogTitle() === 'The culprit got away', 'loss dialog');
const s4 = g.stats();
ok(s4.played === 1 && s4.wins === 0 && s4.streak === 0, 'loss recorded: ' + JSON.stringify(s4));
ok(g.$$('.wcard.missed').length === 5, 'every witness revealed after a loss');
ok(g.$('.share').textContent.includes('\u2B1B') && (g.$('.share').textContent.match(/\uD83D\uDFE5/g) || []).length === 6, 'loss share grid has six red squares');

// 5. Points arithmetic: ask, wrong accusation, then win
g = load({ storage: seenHelp });
g.ask(cs.fastest[0]);
const live5 = g.live().filter(i => i !== culprit);
if (live5.length) {
  g.pick(live5[0]); g.accuse();
  cs.fastest.slice(1).forEach(a => { if (g.$('button.wcard[data-attr="' + a + '"]')) g.ask(a); });
  if (g.live().length > 1) E.ORDER.forEach(a => { if (g.$('button.wcard[data-attr="' + a + '"]')) g.ask(a); });
  g.pick(culprit);
  ok(g.$('#btnAccuse').textContent === 'Accuse suspect ' + (culprit + 1), 'tapping the selected last suspect keeps the selection');
  g.accuse();
  const sv = g.saved(today);
  ok(g.dialogTitle() === 'Case closed' && sv.status === 'won', 'wins after a wrong accusation');
  ok(g.$('.pts').textContent.startsWith(String(E.points(sv.asked.length, 1))), 'points = witnesses + 2 per wrong accusation: ' + g.$('.pts').textContent);
}

// 6. Practice case from a shared link
g = load({ storage: seenHelp, hash: '#case-482131' });
ok(g.errors.length === 0, 'no errors for practice link');
ok(g.$('#caseLabel').textContent === 'Practice case 482131', 'practice label');
ok(!g.$('#btnDaily').hidden, 'back-to-today button shown');
const pcs = E.caseFor(482131);
ok(g.$('#diff').textContent.includes(pcs.difficulty), 'practice difficulty');
pcs.fastest.forEach(a => g.ask(a));
g.accuse();
ok(g.dialogTitle() === 'Case closed', 'practice case can be solved');
ok(g.stats() === null, 'practice does not touch the record');
ok(g.$('.share').textContent.includes('practice case 482131') && g.$('.share').textContent.endsWith('https://nine.test/#case-482131'), 'practice share link keeps the case: ' + JSON.stringify(g.$('.share').textContent));
ok(!g.$('#dlgBody .next'), 'no countdown for practice');
g.$('#dlgClose').click();
g.$('#btnDaily').click();
ok(g.$('#caseLabel').textContent === 'Case no. ' + today && g.w.location.hash === '', 'back to today clears the hash');

// 7. Past case, future case, nonsense
g = load({ storage: seenHelp, hash: '#case-' + (today - 1) });
ok(g.$('#caseLabel').textContent === 'Past case no. ' + (today - 1), 'past case label');
E.caseFor(today - 1).fastest.forEach(a => g.ask(a));
g.accuse();
ok(g.dialogTitle() === 'Case closed' && g.stats() === null, 'past case does not count towards the record');
g = load({ storage: seenHelp, hash: '#case-' + (today + 5) });
ok(g.$('#caseLabel').textContent === 'Case no. ' + today, 'future case numbers fall back to today');
g = load({ storage: seenHelp, hash: '#case-banana' });
ok(g.$('#caseLabel').textContent === 'Case no. ' + today, 'bad hash falls back to today');

// 8. Past cases list
g = load({ storage: Object.assign({}, seenHelp, { ['ns:v1:case:' + (today - 1)]: JSON.stringify({ asked: ['coat', 'hat'], wrong: [], log: ['a', 'a', 'w'], status: 'won' }) }) });
g.$('#btnPast').click();
ok(g.dialogTitle() === 'Past cases' && g.$$('.past-btn').length === Math.min(29, today - 1), 'past cases list: ' + g.$$('.past-btn').length);
ok(g.$('.past-btn.won .s').textContent === 'Solved in 2', 'solved case marked: ' + (g.$('.past-btn.won .s') || {}).textContent);
g.$$('.past-btn')[1].click();
ok(!g.dialogOpen() && g.$('#caseLabel').textContent === 'Past case no. ' + (today - 2), 'tapping a past case opens it');

// 9. Keyboard play
g = load({ storage: seenHelp });
g.key('3');
ok(g.$('#btnAccuse').textContent === 'Accuse suspect 3', 'number key selects a suspect');
g.key('3');
ok(g.$('#btnAccuse').disabled, 'number key again deselects');
g.key('4'); g.key('Enter');
ok(g.saved(today) && (g.saved(today).wrong.indexOf(3) !== -1 || g.saved(today).status === 'won'), 'Enter accuses the selected suspect');
g = load({ storage: seenHelp });
g.ask(E.ORDER[0]);
const outKey = g.$$('#wall .slot').findIndex(s => s.classList.contains('is-out'));
if (outKey !== -1) { g.key(String(outKey + 1)); ok(g.$('#btnAccuse').disabled, 'ruled-out suspects ignore number keys'); }
g = load({ storage: seenHelp });
cs.fastest.forEach(a => g.ask(a));
g.key('Enter');
ok(g.dialogTitle() === 'Case closed', 'Enter accuses the auto-selected last suspect');

// 10. Streaks
const stored = { played: 4, wins: 4, streak: 4, best: 4, lastWinDay: today - 1, dist: { 3: 4 } };
g = load({ storage: Object.assign({}, seenHelp, { 'ns:v1:stats': JSON.stringify(stored) }) });
cs.fastest.forEach(a => g.ask(a)); g.accuse();
ok(g.stats().streak === 5 && g.stats().best === 5 && g.stats().played === 5, 'streak continues: ' + JSON.stringify(g.stats()));
g = load({ storage: Object.assign({}, seenHelp, { 'ns:v1:stats': JSON.stringify(Object.assign({}, stored, { lastWinDay: today - 3 })) }) });
cs.fastest.forEach(a => g.ask(a)); g.accuse();
ok(g.stats().streak === 1 && g.stats().best === 4, 'streak restarts after a gap');

// 11. Bad saved data
g = load({ storage: Object.assign({}, seenHelp, { ['ns:v1:case:' + today]: 'garbage', 'ns:v1:stats': '{{{' }) });
ok(g.errors.length === 0 && g.$$('button.wcard').length === 5, 'garbage storage ignored: ' + g.errors.join('|'));
g = load({ storage: Object.assign({}, seenHelp, { ['ns:v1:case:' + today]: JSON.stringify({ asked: ['coat', 'coat', 'nope'], wrong: [99], log: [], status: 'playing' }) }) });
ok(g.errors.length === 0 && g.$$('button.wcard').length === 5, 'invalid saved progress ignored');

// 12. Share button only where the browser can share
g = load({ storage: seenHelp, share: true });
cs.fastest.forEach(a => g.ask(a)); g.accuse();
ok(g.$$('.dlg-actions .btn')[0].textContent === 'Share', 'Share button appears when navigator.share exists');
g = load({ storage: seenHelp });
cs.fastest.forEach(a => g.ask(a)); g.accuse();
ok(g.$$('.dlg-actions .btn')[0].textContent === 'Copy result', 'Copy button leads otherwise');

// 13. Stats dialog and accessibility labels
g = load({ storage: seenHelp });
g.$('#btnStats').click();
ok(g.dialogTitle() === 'Your record' && g.$$('#dlgBody .stat').length === 4 && g.$$('#dlgBody .dist-row').length === 6, 'record dialog structure');
g.$('#dlgClose').click();
const lbl = g.$$('#wall .pick')[0].getAttribute('aria-label');
ok(/^Suspect 1 (is wearing|is bareheaded).*glasses.*coat.*hair.*\.$/.test(lbl), 'suspect has a descriptive label: ' + lbl);

console.log('\nUI checks passed:', pass, ' failed:', fail);
process.exit(fail ? 1 : 0);
