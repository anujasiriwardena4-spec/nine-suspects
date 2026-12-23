'use strict';
// Compare pool-size configurations by simulating players. Usage: node tests/explore.js
const E = require('../engine.js');
function play(cs, strategy) {
  const asked = []; let wrong = 0; const out = new Set();
  for (;;) {
    const rem = E.consistent(cs, asked).filter(i => !out.has(i));
    const d = strategy(cs, asked, rem);
    if (d.accuse != null) {
      if (d.accuse === cs.culprit) return { pts: E.points(asked.length, wrong), won: true, asked: asked.length };
      wrong++; out.add(d.accuse);
      if (wrong >= E.MAX_STRIKES) return { pts: E.points(asked.length, wrong), won: false, asked: asked.length };
      continue;
    }
    asked.push(d.ask);
  }
}
const expLeft = (cs, rem, a) => { let t = 0; for (const c of rem) t += rem.filter(s => cs.suspects[s][a] === cs.suspects[c][a]).length; return t / rem.length; };
const strategies = {
  fixed: (cs, asked, rem) => rem.length === 1 ? { accuse: rem[0] } : { ask: E.ORDER.find(a => !asked.includes(a)) },
  smart: (cs, asked, rem) => {
    if (rem.length === 1) return { accuse: rem[0] };
    const left = E.ORDER.filter(a => !asked.includes(a)); let best = left[0], bv = 1e9;
    for (const a of left) { const v = expLeft(cs, rem, a); if (v < bv - 1e-9) { bv = v; best = a; } }
    return { ask: best };
  },
  gamble2: (cs, asked, rem) => rem.length <= 2 ? { accuse: rem[0] } : strategies.smart(cs, asked, rem),
  perfect: (cs, asked, rem) => rem.length === 1 ? { accuse: rem[0] } : { ask: cs.fastest.find(a => !asked.includes(a)) },
};
function trial(label, sizes, n) {
  const row = {};
  const parC = {};
  for (const [name, st] of Object.entries(strategies)) {
    let sum = 0, wins = 0; const dist = {};
    for (let seed = 1; seed <= n; seed++) {
      const cs = E.makeCase(seed, seed % 4, sizes);
      if (name === 'fixed') parC[cs.par] = (parC[cs.par] || 0) + 1;
      const r = play(cs, st); sum += r.pts; if (r.won) wins++;
      const k = Math.min(r.pts, 8); dist[k] = (dist[k] || 0) + 1;
    }
    row[name] = (sum / n).toFixed(2) + ' (win ' + Math.round(100 * wins / n) + '%)';
    if (name === 'smart') row.smartDist = Object.keys(dist).sort((a, b) => a - b).map(k => k + ':' + Math.round(100 * dist[k] / n) + '%').join(' ');
  }
  console.log(label.padEnd(18), 'par', JSON.stringify(parC));
  console.log(' '.repeat(18), 'fixed', row.fixed, '| smart', row.smart, '| gamble@2', row.gamble2, '| perfect', row.perfect);
  console.log(' '.repeat(18), 'smart distribution', row.smartDist);
}
const n = 2500;
trial('baseline 5/4/4/2/4', { coat: 5, hair: 4, hat: 4, glasses: 2, hold: 4 }, n);
trial('3/3/3/2/3', { coat: 3, hair: 3, hat: 3, glasses: 2, hold: 3 }, n);
trial('3/3/2/2/3', { coat: 3, hair: 3, hat: 2, glasses: 2, hold: 3 }, n);
trial('3/2/2/2/3', { coat: 3, hair: 2, hat: 2, glasses: 2, hold: 3 }, n);
trial('2/2/2/2/2', { coat: 2, hair: 2, hat: 2, glasses: 2, hold: 2 }, n);
