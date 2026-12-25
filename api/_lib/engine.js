'use strict';
/* Nine Suspects: case generator and solver. Server only.
 *
 * A case is a "world": who the culprit is (0..8, row-major in the 3x3 photograph) and which witnesses lie.
 * Every witness makes one statement. A statement is a predicate over the world: it must be true when the
 * witness is honest and false when the witness lies. The case file also says exactly how many witnesses lie.
 * The generator only keeps a case when exactly ONE world fits every statement, so there is one culprit
 * and one set of liars, provably.
 */
const Story = require('./story');
const Rules = require('../../rules.js');

const ORDER = ['coat', 'hair', 'hat', 'glasses', 'hold'];
const VALUES = {
  coat: ['red', 'blue', 'green', 'yellow', 'purple'],
  hair: ['black', 'brown', 'blonde', 'gray'],
  hat: ['none', 'cap', 'tophat', 'beanie'],
  glasses: ['yes', 'no'],
  hold: ['nothing', 'umbrella', 'briefcase', 'flower'],
};
const SKINS = ['#f2c9a0', '#e0a97a', '#c68a5b', '#a56a43', '#7c4a2d'];
const DIRS = ['left', 'right', 'behind', 'front'];
const REL = { adj: 1, adjattr: 1, dir: 1, same: 1, line: 1 };

// ---- small helpers ---------------------------------------------------------------------------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (rng, n) => Math.floor(rng() * n);
const pick = (rng, arr) => arr[int(rng, arr.length)];
function shuffled(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function weighted(rng, W) {
  let tot = 0;
  for (const k in W) tot += W[k];
  let r = rng() * tot;
  for (const k in W) { r -= W[k]; if (r < 0) return k; }
  return Object.keys(W)[0];
}
const mix = (a, b) => (Math.imul(a ^ (a >>> 15), 2246822519) ^ Math.imul((b + 0x9e3779b9) | 0, 3266489917)) >>> 0;
const popcount = m => { let c = 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// ---- the 3x3 photograph ----------------------------------------------------------------------
const rowOf = i => (i / 3) | 0;
const colOf = i => i % 3;
function nbrs(i) {
  const r = rowOf(i), c = colOf(i), o = [];
  if (r > 0) o.push(i - 3);
  if (r < 2) o.push(i + 3);
  if (c > 0) o.push(i - 1);
  if (c < 2) o.push(i + 1);
  return o;
}
function dirTarget(x, d) {
  const r = rowOf(x), c = colOf(x);
  if (d === 'left') return c > 0 ? x - 1 : -1;
  if (d === 'right') return c < 2 ? x + 1 : -1;
  if (d === 'behind') return r > 0 ? x - 3 : -1;
  return r < 2 ? x + 3 : -1;
}
const lineMembers = (c, axis) => (axis === 'row' ? [rowOf(c) * 3, rowOf(c) * 3 + 1, rowOf(c) * 3 + 2] : [colOf(c), colOf(c) + 3, colOf(c) + 6]);

// ---- statements as predicates ----------------------------------------------------------------
// holds(p, c, lm, S): is predicate p true if the culprit is c and the liars are the bits set in lm?
function holds(p, c, lm, S) {
  switch (p.t) {
    case 'attr': { const eq = S[c][p.a] === p.v; return p.neg ? !eq : eq; }
    case 'who': { const inn = p.xs.indexOf(c) >= 0; return p.neg ? !inn : inn; }
    case 'row': { const eq = rowOf(c) === p.k; return p.neg ? !eq : eq; }
    case 'col': { const eq = colOf(c) === p.k; return p.neg ? !eq : eq; }
    case 'adj': return nbrs(c).indexOf(p.x) >= 0;
    case 'adjattr': { const has = nbrs(c).some(j => S[j][p.a] === p.v); return p.neg ? !has : has; }
    case 'dir': return dirTarget(p.x, p.d) === c;
    case 'same': {
      if (c === p.x) return false;
      const eq = S[c][p.a] === S[p.x][p.a];
      return p.neg ? !eq : eq;
    }
    case 'line': {
      let cnt = 0;
      for (const j of lineMembers(c, p.axis)) if (j !== c && S[j][p.a] === p.v) cnt++;
      return cnt === p.n;
    }
    case 'lie': {
      let lying = 0;
      for (const w of p.ws) lying += (lm >> w) & 1;
      if (p.m === 'all') return lying === p.ws.length;
      if (p.m === 'any') return lying > 0;
      if (p.m === 'one') return lying === 1;
      return lying === 0;
    }
    default: return false;
  }
}

const maskCache = {};
function masksFor(n, k) {
  const key = n * 10 + k;
  if (maskCache[key]) return maskCache[key];
  const out = [];
  for (let m = 0; m < (1 << n); m++) if (popcount(m) === k) out.push(m);
  return (maskCache[key] = out);
}

// All worlds [culprit, liarMask] that fit every statement (statement `skip` is ignored).
function worlds(preds, S, n, k, skip) {
  const out = [];
  for (const m of masksFor(n, k)) {
    for (let c = 0; c < 9; c++) {
      let ok = true;
      for (let w = 0; w < n; w++) {
        const p = preds[w];
        if (!p || w === skip) continue;
        if (holds(p, c, m, S) !== !((m >> w) & 1)) { ok = false; break; }
      }
      if (ok) out.push([c, m]);
    }
  }
  return out;
}
function countWorlds(preds, S, n, k, skip) {
  let cnt = 0;
  for (const m of masksFor(n, k)) {
    for (let c = 0; c < 9; c++) {
      let ok = true;
      for (let w = 0; w < n; w++) {
        const p = preds[w];
        if (!p || w === skip) continue;
        if (holds(p, c, m, S) !== !((m >> w) & 1)) { ok = false; break; }
      }
      if (ok) cnt++;
    }
  }
  return cnt;
}

// ---- difficulty ------------------------------------------------------------------------------
const RATE = { base: 620, k: 300, n: 55, cross: 60, rel: 26, ess: 38, surv: 14, min: 700, max: 2800 };

function featuresOf(preds, S, n, k) {
  let nCross = 0, nRel = 0, essential = 0, liarSets = 0;
  for (const p of preds) { if (p.t === 'lie') nCross++; else if (REL[p.t]) nRel++; }
  for (let w = 0; w < n; w++) if (countWorlds(preds, S, n, k, w) > 1) essential++;
  for (const m of masksFor(n, k)) {
    let ok = true;
    for (let w = 0; w < n; w++) {
      if (preds[w].t !== 'lie') continue;
      if (holds(preds[w], 0, m, S) !== !((m >> w) & 1)) { ok = false; break; }
    }
    if (ok) liarSets++;
  }
  return { k, n, nCross, nRel, essential, liarSets };
}
function rate(f) {
  return clamp(Math.round(RATE.base + RATE.k * f.k + RATE.n * (f.n - 5) + RATE.cross * Math.min(f.nCross, 3) +
    RATE.rel * Math.min(f.nRel, 6) + RATE.ess * f.essential + RATE.surv * Math.min(f.liarSets, 12)), RATE.min, RATE.max);
}

// ---- generation ------------------------------------------------------------------------------
const levelOf = t => (t < 1000 ? 0 : t < 1300 ? 1 : t < 1600 ? 2 : t < 1900 ? 3 : t < 2200 ? 4 : 5);
const WEIGHTS = [
  { attr: 5, who: 4, row: 2, col: 2 },
  { attr: 4, who: 3, row: 2, col: 2, adj: 2, adjattr: 2, lie: 2 },
  { attr: 3, who: 3, row: 2, col: 2, adj: 2, adjattr: 3, dir: 2, same: 1, lie: 3 },
  { attr: 3, who: 2, row: 2, col: 2, adj: 2, adjattr: 3, dir: 2, same: 2, line: 2, lie: 4 },
  { attr: 2, who: 2, row: 2, col: 2, adj: 2, adjattr: 3, dir: 3, same: 2, line: 3, lie: 4 },
  { attr: 2, who: 2, row: 2, col: 2, adj: 2, adjattr: 3, dir: 3, same: 3, line: 3, lie: 5 },
];
function planFor(rng, target) {
  const L = levelOf(target);
  let n, k;
  if (L === 0) { n = target >= 880 ? 6 : 5; k = 0; }
  else if (L === 1) { n = rng() < 0.5 ? 5 : 6; k = 1; }
  else if (L === 2) { n = 6; k = rng() < 0.55 ? 1 : 2; }
  else if (L === 3) { n = rng() < 0.6 ? 6 : 7; k = 2; }
  else if (L === 4) { n = rng() < 0.65 ? 7 : 8; k = rng() < 0.5 ? 2 : 3; }
  else { n = 8; k = rng() < 0.6 ? 4 : 3; }
  const pool = L < 3 ? { coat: 3, hair: 3, hat: 3, glasses: 2, hold: 3 } : { coat: 4, hair: 4, hat: 4, glasses: 2, hold: 4 };
  const W = Object.assign({}, WEIGHTS[L === 0 && target >= 880 ? 1 : L]);
  if (k === 0) delete W.lie;
  return { L, n, k, pool, W };
}

function makeSuspects(rng, pool, setting) {
  const pools = {};
  for (const a of ORDER) pools[a] = shuffled(rng, VALUES[a]).slice(0, pool[a]);
  const seen = new Set();
  const out = [];
  while (out.length < 9) {
    const s = {};
    for (const a of ORDER) s[a] = pick(rng, pools[a]);
    const key = ORDER.map(a => s[a]).join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    s.skin = pick(rng, SKINS);
    out.push(s);
  }
  const lasts = shuffled(rng, Story.LAST);
  const firsts = shuffled(rng, Story.FIRST);
  const roles = shuffled(rng, setting.roles);
  const notes = shuffled(rng, Story.NOTES);
  out.forEach((s, i) => {
    s.i = i;
    s.short = lasts[i];
    s.name = firsts[i] + ' ' + lasts[i];
    s.role = roles[i];
    s.note = notes[i].replace('{victim}', setting.victim.name);
  });
  return { suspects: out, lasts, firsts };
}

function makeWitnesses(rng, n, setting, lasts, firsts) {
  const roles = shuffled(rng, setting.wroles);
  const out = [];
  for (let w = 0; w < n; w++) {
    out.push({ i: w, short: lasts[9 + w], name: firsts[9 + w] + ' ' + lasts[9 + w], role: roles[w] });
  }
  return out;
}

function samplePred(rng, W, S, w, n, present) {
  const t = weighted(rng, W);
  switch (t) {
    case 'attr': {
      const a = pick(rng, ORDER);
      return { t, a, v: pick(rng, present[a]), neg: a !== 'glasses' && rng() < 0.4 };
    }
    case 'who': {
      const m = rng();
      const x = int(rng, 9);
      let y = int(rng, 9);
      while (y === x) y = int(rng, 9);
      if (m < 0.5) return { t, xs: [x], neg: true };
      if (m < 0.72) return { t, xs: [x, y], neg: true };
      if (m < 0.94) return { t, xs: [x, y], neg: false };
      return { t, xs: [x], neg: false };
    }
    case 'row': case 'col': return { t, k: int(rng, 3), neg: rng() < 0.45 };
    case 'adj': return { t, x: int(rng, 9) };
    case 'adjattr': {
      const a = pick(rng, ORDER);
      return { t, a, v: pick(rng, present[a]), neg: rng() < 0.3 };
    }
    case 'dir': {
      const x = int(rng, 9), d = pick(rng, DIRS);
      return dirTarget(x, d) < 0 ? null : { t, x, d };
    }
    case 'same': return { t, a: pick(rng, ORDER), x: int(rng, 9), neg: rng() < 0.25 };
    case 'line': {
      const a = pick(rng, ORDER);
      return { t, axis: rng() < 0.5 ? 'row' : 'col', a, v: pick(rng, present[a]), n: int(rng, 3) };
    }
    case 'lie': {
      const others = [];
      for (let i = 0; i < n; i++) if (i !== w) others.push(i);
      if (rng() < 0.6) return { t, ws: [pick(rng, others)], m: rng() < 0.5 ? 'all' : 'none' };
      const two = shuffled(rng, others).slice(0, 2).sort((a, b) => a - b);
      return { t, ws: two, m: pick(rng, ['any', 'one', 'all', 'none']) };
    }
    default: return null;
  }
}

function attempt(rng, target) {
  const P = planFor(rng, target);
  const { n, k } = P;
  const setting = pick(rng, Story.SETTINGS);
  const made = makeSuspects(rng, P.pool, setting);
  const S = made.suspects;
  const Wt = makeWitnesses(rng, n, setting, made.lasts, made.firsts);
  const present = {};
  for (const a of ORDER) present[a] = Array.from(new Set(S.map(s => s[a])));

  const culprit = int(rng, 9);
  const liarMask = shuffled(rng, Array.from({ length: n }, (_, i) => i)).slice(0, k).reduce((m, w) => m | (1 << w), 0);
  const preds = new Array(n).fill(null);
  const W0 = 9 * masksFor(n, k).length;
  const order = shuffled(rng, Array.from({ length: n }, (_, i) => i));

  for (let step = 0; step < n; step++) {
    const w = order[step];
    const truthful = !((liarMask >> w) & 1);
    const cands = [];
    const seen = new Set(preds.filter(Boolean).map(p => JSON.stringify(p)));
    for (let tries = 0; tries < 400 && cands.length < 12; tries++) {
      const p = samplePred(rng, P.W, S, w, n, present);
      if (!p || holds(p, culprit, liarMask, S) !== truthful) continue;
      const key = JSON.stringify(p);
      if (seen.has(key)) continue;
      seen.add(key);
      cands.push(p);
    }
    if (!cands.length) return null;
    const goal = Math.log(W0) * (1 - (step + 1) / n);
    let best = null, bestScore = Infinity;
    for (const p of cands) {
      preds[w] = p;
      const s = Math.abs(Math.log(countWorlds(preds, S, n, k)) - goal) + rng() * 0.3;
      if (s < bestScore) { bestScore = s; best = p; }
    }
    preds[w] = best;
  }
  if (countWorlds(preds, S, n, k) !== 1) return null;

  const f = featuresOf(preds, S, n, k);
  const ctx = { S, W: Wt, C: setting.word };
  const texts = preds.map(p => Story.say(p, ctx, rng));
  return { setting, suspects: S, witnesses: Wt, culprit, liarMask, k, n, preds, texts, features: f, rating: rate(f) };
}

const TOLERANCE = 110;
function generate(seed, opts) {
  opts = opts || {};
  const target = opts.target || 1200;
  const maxAttempts = opts.maxAttempts || 400;
  let best = null, tried = 0;
  for (let a = 0; a < maxAttempts; a++) {
    const rng = mulberry32(mix(seed >>> 0, a));
    const c = attempt(rng, target);
    tried++;
    if (!c) continue;
    const err = Math.abs(c.rating - target);
    if (!best || err < best.err) best = { c, err };
    if (err <= TOLERANCE) break;
  }
  if (!best) throw new Error('could not build a case for seed ' + seed);
  best.c.seed = seed >>> 0;
  best.c.target = target;
  best.c.attempts = tried;
  return best.c;
}

// ---- what the player may see -----------------------------------------------------------------
function ruleText(k, n) {
  return k === 0 ? `All ${n} witnesses are telling the truth.` : `Exactly ${k} of the ${n} witnesses ${k === 1 ? 'is' : 'are'} lying.`;
}
function publicCase(c) {
  const s = c.setting;
  return {
    title: s.title,
    intro: s.intro,
    photo: s.photo + ` One of the nine people in the picture is the ${s.word}.`,
    word: s.word,
    victim: s.victim,
    rule: ruleText(c.k, c.n),
    liars: c.k,
    rating: c.rating,
    tier: Rules.titleFor(c.rating),
    suspects: c.suspects.map(x => ({ i: x.i, name: x.name, short: x.short, role: x.role, note: x.note, coat: x.coat, hair: x.hair, hat: x.hat, glasses: x.glasses, hold: x.hold, skin: x.skin })),
    witnesses: c.witnesses.map((w, i) => ({ i, name: w.name, short: w.short, role: w.role, text: c.texts[i] })),
  };
}
function reveal(c) {
  const liars = [];
  for (let w = 0; w < c.n; w++) if ((c.liarMask >> w) & 1) liars.push(w);
  return { culprit: c.culprit, liars };
}

// How the case is solved, for the results screen: with the true liars fixed, each statement either keeps the suspects it
// describes (honest witness) or throws them out (liar). `left` is who is still standing after statements 1..w.
function walkthrough(c) {
  const steps = [];
  let left = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let w = 0; w < c.n; w++) {
    const honest = !((c.liarMask >> w) & 1);
    const fits = left.filter(s => holds(c.preds[w], s, c.liarMask, c.suspects) === honest);
    steps.push({ w, honest, left: fits });
    left = fits;
  }
  return steps;
}

module.exports = {
  ORDER, VALUES, holds, worlds, countWorlds, masksFor, featuresOf, rate, generate, publicCase, reveal, walkthrough, ruleText,
  mulberry32, levelOf, RATE, rowOf, colOf, nbrs, dirTarget, lineMembers,
};
