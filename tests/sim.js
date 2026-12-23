'use strict';
// Correctness checks and player simulations for the engine.
// Usage: node tests/sim.js
const E = require('../engine.js');

let problems = 0;
const bad = (m) => { problems++; if (problems <= 12) console.log('PROBLEM:', m); };

// ---------- 1. Case correctness ----------
const N = 6000;
const parCount = {};
const byUnsure = [0, 0, 0, 0];
for (let seed = 1; seed <= N; seed++) {
  const unsure = seed % 4;
  const cs = E.makeCase(seed, unsure);
  byUnsure[unsure]++;
  if (cs.suspects.length !== 9) bad('suspect count ' + seed);
  const keys = new Set(cs.suspects.map(s => E.ORDER.map(k => s[k]).join('|')));
  if (keys.size !== 9) bad('duplicate suspects ' + seed);
  const left = E.consistent(cs, E.ORDER);
  if (left.length !== 1 || left[0] !== cs.culprit) bad('all witnesses do not isolate culprit ' + seed);
  let unsureCount = 0;
  for (const a of E.ORDER) {
    const st = cs.statements[a];
    if (st.allowed.indexOf(cs.suspects[cs.culprit][a]) === -1) bad('statement false for culprit ' + seed + ' ' + a);
    if (st.unsure) unsureCount++;
    if (st.unsure && st.allowed.length !== 2) bad('unsure statement should allow 2 values ' + seed);
    if (!st.unsure && st.allowed.length !== 1) bad('exact statement should allow 1 value ' + seed);
    if (!st.text || /undefined|NaN|\[object/.test(st.text)) bad('bad statement text ' + seed + ': ' + st.text);
  }
  if (unsureCount !== unsure) bad('unsure count ' + seed + ' want ' + unsure + ' got ' + unsureCount);
  if (cs.par < 1 || cs.par > 5) bad('par out of range ' + seed);
  const fastest = E.consistent(cs, cs.fastest);
  if (fastest.length !== 1 || fastest[0] !== cs.culprit) bad('fastest route wrong ' + seed);
  parCount[cs.par] = (parCount[cs.par] || 0) + 1;
  if (seed % 600 === 0) {
    const again = E.makeCase(seed, unsure);
    if (JSON.stringify(again) !== JSON.stringify(cs)) bad('not deterministic ' + seed);
  }
}
console.log('cases checked:', N, '| problems so far:', problems);
console.log('par distribution:', JSON.stringify(parCount));

// Daily calendar mapping
const d1 = E.dayNumber(new Date(2026, 0, 1));
const wk = [];
for (let n = 1; n <= 7; n++) wk.push(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][E.weekdayOf(n)] + ':' + E.DIFFICULTY[E.unsureFor(n)]);
console.log('day 1 =', d1, '| first week:', wk.join(' '));
if (E.weekdayOf(1) !== 4) bad('1 Jan 2026 should be a Thursday');
if (E.dayNumber(new Date(2026, 11, 22)) !== 356) bad('22 Dec 2026 should be case 356');

// ---------- 2. Player strategies ----------
// A player sees the lineup and what each witness already said. They pick who to question next.
function play(cs, strategy) {
  const asked = [];
  let wrong = 0;
  for (;;) {
    const rem = E.consistent(cs, asked);
    const decision = strategy(cs, asked, rem);
    if (decision.accuse != null) {
      if (decision.accuse === cs.culprit) return { asked: asked.length, wrong, pts: E.points(asked.length, wrong), won: true };
      wrong++;
      cs = Object.assign({}, cs, { _out: (cs._out || []).concat(decision.accuse) });
      if (wrong >= E.MAX_STRIKES) return { asked: asked.length, wrong, pts: E.points(asked.length, wrong), won: false };
      continue;
    }
    asked.push(decision.ask);
  }
}
const live = (cs, rem) => rem.filter(i => !(cs._out || []).includes(i));

const fixedOrder = (cs, asked, rem) => {
  const r = live(cs, rem);
  if (r.length === 1) return { accuse: r[0] };
  return { ask: E.ORDER.find(a => !asked.includes(a)) };
};
const randomOrder = (seedBase) => {
  let x = seedBase;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  return (cs, asked, rem) => {
    const r = live(cs, rem);
    if (r.length === 1) return { accuse: r[0] };
    const left = E.ORDER.filter(a => !asked.includes(a));
    return { ask: left[Math.floor(rnd() * left.length)] };
  };
};
// Expected survivors if we question attribute `a` and the culprit is equally likely to be any remaining suspect.
function expectedLeft(cs, rem, a) {
  let total = 0;
  for (const c of rem) {
    const st = cs.statements[a];
    const allowedIfC = st.unsure ? null : [cs.suspects[c][a]];
    // A player cannot see unsure-ness in advance, so model it as exact on the true value.
    total += rem.filter(s => cs.suspects[s][a] === cs.suspects[c][a]).length;
  }
  return total / rem.length;
}
const greedy = (cs, asked, rem) => {
  const r = live(cs, rem);
  if (r.length === 1) return { accuse: r[0] };
  const left = E.ORDER.filter(a => !asked.includes(a));
  let best = left[0], bestV = Infinity;
  for (const a of left) {
    const v = expectedLeft(cs, r, a);
    if (v < bestV - 1e-9) { bestV = v; best = a; }
  }
  return { ask: best };
};
const greedyGamble = (cs, asked, rem) => {
  const r = live(cs, rem);
  if (r.length === 1) return { accuse: r[0] };
  if (r.length === 2) return { accuse: r[0] };
  return greedy(cs, asked, rem);
};
const hindsight = (cs, asked, rem) => {
  const r = live(cs, rem);
  if (r.length === 1) return { accuse: r[0] };
  const next = cs.fastest.find(a => !asked.includes(a));
  return { ask: next };
};

function run(name, strat, sample) {
  const dist = {}; let sum = 0, wins = 0, n = 0;
  for (let seed = 1; seed <= sample; seed++) {
    const cs = E.makeCase(seed, seed % 4);
    const strategy = typeof strat === 'function' && strat.length === 1 ? strat(seed) : strat;
    const r = play(cs, strategy);
    n++; sum += r.pts; if (r.won) wins++;
    const k = Math.min(r.pts, 8);
    dist[k] = (dist[k] || 0) + 1;
  }
  const pct = Object.keys(dist).sort((a, b) => a - b).map(k => k + ':' + Math.round(100 * dist[k] / n) + '%').join(' ');
  console.log(name.padEnd(26), 'avg pts', (sum / n).toFixed(2), '| wins', Math.round(100 * wins / n) + '%', '|', pct);
}
console.log('');
run('fixed list order', fixedOrder, 4000);
run('random order', randomOrder, 4000);
run('greedy (smart)', greedy, 4000);
run('greedy + gamble at 2', greedyGamble, 4000);
run('hindsight (perfect)', hindsight, 4000);

// By difficulty, for the smart player
console.log('');
for (let u = 0; u < 4; u++) {
  let sum = 0, n = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    if (seed % 4 !== u) continue;
    const r = play(E.makeCase(seed, u), greedy);
    sum += r.pts; n++;
  }
  console.log('greedy on', E.DIFFICULTY[u].padEnd(7), 'avg pts', (sum / n).toFixed(2));
}
console.log('\nTOTAL PROBLEMS:', problems);
process.exit(problems ? 1 : 0);
