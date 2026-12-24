/* Engine tests. Run: node tests/engine.test.js [casesPerTarget]
 * 1. Every generated case has exactly ONE world (culprit + liars) that fits all statements.
 * 2. Every statement's English text means exactly what its predicate says. The text is parsed back into
 *    a rule using a separate implementation, then compared with the generator's rule for every possible world.
 * 3. Structure: unique suspects, unique names, rule line matches, nothing leaks into the public case. */
const E = require('../api/_lib/engine.js');
const Rules = require('../rules.js');
const PER = +(process.argv[2] || 60);
const TARGETS = [800, 950, 1100, 1300, 1500, 1700, 1900, 2100, 2300, 2550];
let problems = 0, cases = 0;
const bad = (msg, c) => { problems++; if (problems <= 12) console.log('PROBLEM:', msg, c ? `(seed ${c.seed} target ${c.target})` : ''); };

// ---- independent semantics, written from the meaning of the text (not from engine.holds) --------------
const HAT = { 'a flat cap': 'cap', 'a top hat': 'tophat', 'a woolly beanie': 'beanie' };
const HOLD = { 'an umbrella': 'umbrella', 'a briefcase': 'briefcase', 'a flower': 'flower' };
const NOUN = { 'coat colour': 'coat', 'hair colour': 'hair', 'headwear': 'hat', 'eyewear': 'glasses', 'what they were carrying': 'hold' };
const pos = i => ({ r: Math.floor(i / 3), c: i % 3 });
const idx = (r, c) => (r < 0 || r > 2 || c < 0 || c > 2 ? -1 : r * 3 + c);
const orth = i => { const { r, c } = pos(i); return [idx(r - 1, c), idx(r + 1, c), idx(r, c - 1), idx(r, c + 1)].filter(j => j >= 0); };

// A trait test from a "someone ..." / verb phrase; returns (suspect)=>bool or null.
function traitFromPhrase(ph) {
  let m;
  if ((m = ph.match(/^(?:in a|wore a) (\w+) coat$/))) return s => s.coat === m[1];
  if ((m = ph.match(/^(?:with|had) (\w+) hair$/)) && m[1] !== 'no') return s => s.hair === m[1];
  if (ph === 'with no hat' || /^(was|were) bareheaded$/.test(ph)) return s => s.hat === 'none';
  if ((m = ph.match(/^(?:in|wore) (a flat cap|a top hat|a woolly beanie)$/))) return s => s.hat === HAT[m[1]];
  if (ph === 'wearing glasses' || ph === 'wore glasses') return s => s.glasses === 'yes';
  if (ph === 'without glasses' || ph === 'went without glasses') return s => s.glasses === 'no';
  if (ph === 'who was empty-handed' || /^(was|were) empty-handed$/.test(ph)) return s => s.hold === 'nothing';
  if ((m = ph.match(/^(?:holding|carried) (an umbrella|a briefcase|a flower)$/))) return s => s.hold === HOLD[m[1]];
  return null;
}

// Parse a statement into a function (culprit, liarSet(Set), suspects) => bool.
function parse(text, C, S, W, self) {
  let t = text;
  for (const pre of ["I'd swear ", 'I got a good look: ', "I'm certain of it: ", 'Take it from me: ']) {
    if (t.startsWith(pre)) { t = t.slice(pre.length); t = t.charAt(0).toUpperCase() + t.slice(1); break; }
  }
  const sx = n => { const i = S.findIndex(s => s.short === n); if (i < 0) throw new Error('unknown suspect ' + n); return i; };
  const wx = n => { const i = W.findIndex(w => w.short === n); if (i < 0) throw new Error('unknown witness ' + n); return i; };
  const T = `The ${C}`;
  let m;
  // attributes
  if ((m = t.match(new RegExp(`^${T} was wearing a (\\w+) coat\\.$`)))) return c => S[c].coat === m[1];
  if ((m = t.match(new RegExp(`^${T} had (\\w+) hair\\.$`)))) return c => S[c].hair === m[1];
  if (t === `${T} wasn't wearing any hat.`) return c => S[c].hat === 'none';
  if ((m = t.match(new RegExp(`^${T} had (a flat cap|a top hat|a woolly beanie) on\\.$`)))) return c => S[c].hat === HAT[m[1]];
  if (t === `${T} wore glasses.`) return c => S[c].glasses === 'yes';
  if (t === `${T} wasn't wearing glasses.`) return c => S[c].glasses === 'no';
  if (t === `${T}'s hands were empty.`) return c => S[c].hold === 'nothing';
  if ((m = t.match(new RegExp(`^${T} was carrying (an umbrella|a briefcase|a flower)\\.$`)))) return c => S[c].hold === HOLD[m[1]];
  if ((m = t.match(new RegExp(`^${T} was not in a (\\w+) coat\\.$`)))) return c => S[c].coat !== m[1];
  if ((m = t.match(new RegExp(`^${T} did not have (\\w+) hair\\.$`)))) return c => S[c].hair !== m[1];
  if (t === `${T} was wearing some kind of hat.`) return c => S[c].hat !== 'none';
  if ((m = t.match(new RegExp(`^${T} was not wearing (a flat cap|a top hat|a woolly beanie)\\.$`)))) return c => S[c].hat !== HAT[m[1]];
  if (t === `${T} was holding something.`) return c => S[c].hold !== 'nothing';
  if ((m = t.match(new RegExp(`^${T} was not carrying (an umbrella|a briefcase|a flower)\\.$`)))) return c => S[c].hold !== HOLD[m[1]];
  // who
  if ((m = t.match(/^It wasn't (\w+)\. We were together the whole time\.$/)) || (m = t.match(/^Leave (\w+) out of this\. I can vouch for them\.$/)) || (m = t.match(/^(\w+) is innocent\. I'd stake my reputation on it\.$/))) { const x = sx(m[1]); return c => c !== x; }
  if ((m = t.match(/^Neither (\w+) nor (\w+) did it\. I was with both of them\.$/)) || (m = t.match(/^You can cross off (\w+) and (\w+)\. I saw them both elsewhere\.$/))) { const x = sx(m[1]), y = sx(m[2]); return c => c !== x && c !== y; }
  if ((m = t.match(/^It was (\w+)\. No question\.$/)) || (m = t.match(new RegExp(`^Look at (\\w+)\\. That's your ${C}\\.$`)))) { const x = sx(m[1]); return c => c === x; }
  if ((m = t.match(/^It was (\w+) or (\w+)\. One of those two\.$/)) || (m = t.match(/^Look at (\w+) and (\w+)\. It's one of them\.$/))) { const x = sx(m[1]), y = sx(m[2]); return c => c === x || c === y; }
  // rows, columns (row 0 is the back row, column 0 is the left of the photograph)
  const RW = { back: 0, middle: 1, front: 2 }, CL = { left: 0, right: 2 };
  if ((m = t.match(new RegExp(`^${T} was standing in the (back|middle|front) row of the photograph\\.$`)))) return c => pos(c).r === RW[m[1]];
  if ((m = t.match(new RegExp(`^${T} was not in the (back|middle|front) row of the photograph\\.$`)))) return c => pos(c).r !== RW[m[1]];
  if (t === `${T} was standing in the middle column.`) return c => pos(c).c === 1;
  if (t === `${T} was not standing in the middle column.`) return c => pos(c).c !== 1;
  if ((m = t.match(new RegExp(`^${T} was standing on the (left|right) side\\.$`)))) return c => pos(c).c === CL[m[1]];
  if ((m = t.match(new RegExp(`^${T} was not standing on the (left|right) side\\.$`)))) return c => pos(c).c !== CL[m[1]];
  // neighbours
  if ((m = t.match(new RegExp(`^${T} was standing right beside (\\w+)\\.$`))) || (m = t.match(new RegExp(`^(\\w+) was right next to the ${C}\\. Shoulder to shoulder\\.$`)))) { const x = sx(m[1]); return c => orth(c).includes(x); }
  if ((m = t.match(new RegExp(`^${T} was standing next to someone (.+)\\.$`)))) { const f = traitFromPhrase(m[1]); if (!f) throw new Error('phrase ' + m[1]); return c => orth(c).some(j => f(S[j])); }
  if ((m = t.match(new RegExp(`^Nobody standing beside the ${C} (.+)\\.$`)))) { const f = traitFromPhrase(m[1]); if (!f) throw new Error('phrase ' + m[1]); return c => !orth(c).some(j => f(S[j])); }
  if ((m = t.match(new RegExp(`^${T} was standing (immediately to the left of|immediately to the right of|directly behind|directly in front of) (\\w+)\\.$`)))) {
    const x = sx(m[2]); const { r, c: col } = pos(x);
    // the culprit stands to the left of X: one column less. Behind X: one row nearer the back (row 0).
    const want = { 'immediately to the left of': idx(r, col - 1), 'immediately to the right of': idx(r, col + 1), 'directly behind': idx(r - 1, col), 'directly in front of': idx(r + 1, col) }[m[1]];
    return c => c === want;
  }
  if ((m = t.match(new RegExp(`^${T} had the same (coat colour|hair colour|headwear|eyewear|what they were carrying) as (\\w+), but it wasn't \\2\\.$`)))) { const a = NOUN[m[1]], x = sx(m[2]); return c => c !== x && S[c][a] === S[x][a]; }
  if ((m = t.match(new RegExp(`^${T}'s (coat colour|hair colour|headwear|eyewear|what they were carrying) was different from (\\w+)'s\\.$`)))) { const a = NOUN[m[1]], x = sx(m[2]); return c => c !== x && S[c][a] !== S[x][a]; }
  if ((m = t.match(new RegExp(`^Of the two others in the ${C}'s (row|column), (neither|exactly one|both) (.+)\\.$`)))) {
    const f = traitFromPhrase(m[3]); if (!f) throw new Error('phrase ' + m[3]);
    const n = { neither: 0, 'exactly one': 1, both: 2 }[m[2]];
    return c => { const { r, c: col } = pos(c); const line = m[1] === 'row' ? [idx(r, 0), idx(r, 1), idx(r, 2)] : [idx(0, col), idx(1, col), idx(2, col)]; return line.filter(j => j !== c && f(S[j])).length === n; };
  }
  // statements about other witnesses (they read the liar set)
  if ((m = t.match(/^(\w+) is telling the truth\.$/)) || (m = t.match(/^You can trust (\w+)\.$/))) { const w = wx(m[1]); return (c, L) => !L.has(w); }
  if ((m = t.match(/^(\w+) is lying to you\.$/)) || (m = t.match(/^Don't believe (\w+)\.$/))) { const w = wx(m[1]); return (c, L) => L.has(w); }
  if ((m = t.match(/^At least one of (\w+) and (\w+) is lying\.$/))) { const a = wx(m[1]), b = wx(m[2]); return (c, L) => L.has(a) || L.has(b); }
  if ((m = t.match(/^Exactly one of (\w+) and (\w+) is lying\.$/))) { const a = wx(m[1]), b = wx(m[2]); return (c, L) => L.has(a) !== L.has(b); }
  if ((m = t.match(/^(\w+) and (\w+) are both lying\.$/))) { const a = wx(m[1]), b = wx(m[2]); return (c, L) => L.has(a) && L.has(b); }
  if ((m = t.match(/^(\w+) and (\w+) are both telling the truth\.$/))) { const a = wx(m[1]), b = wx(m[2]); return (c, L) => !L.has(a) && !L.has(b); }
  throw new Error('unparsed statement: ' + text);
}

function subsetsOfSize(n, k) {
  const out = [];
  (function rec(start, cur) { if (cur.length === k) { out.push(new Set(cur)); return; } for (let i = start; i < n; i++) { cur.push(i); rec(i + 1, cur); cur.pop(); } })(0, []);
  return out;
}

function check(c) {
  const S = c.suspects, W = c.witnesses, n = c.n, k = c.k, C = c.setting.word;
  cases++;
  // structure
  if (new Set(S.map(s => E.ORDER.map(a => s[a]).join('|'))).size !== 9) bad('duplicate suspects', c);
  const names = S.map(s => s.short).concat(W.map(w => w.short));
  if (new Set(names).size !== names.length) bad('duplicate names', c);
  if (c.texts.some(t => !t || /undefined|NaN|\{|\}/.test(t))) bad('bad text', c);
  if (new Set(c.texts).size !== c.texts.length) bad('duplicate statement text', c);
  const pub = JSON.stringify(E.publicCase(c));
  if (/"culprit"|"liarMask"|"preds"/.test(pub)) bad('public case leaks the answer', c);
  if (E.publicCase(c).rule !== (k === 0 ? `All ${n} witnesses are telling the truth.` : `Exactly ${k} of the ${n} witnesses ${k === 1 ? 'is' : 'are'} lying.`)) bad('rule line', c);

  // meaning of the text, parsed independently
  let fns;
  try { fns = c.texts.map((t, w) => parse(t, C, S, W, w)); } catch (e) { bad(e.message, c); return; }

  // text == predicate in EVERY possible world (all culprits, all liar sets of this size and every other size too)
  const masksAll = [];
  for (let m = 0; m < (1 << n); m++) masksAll.push(m);
  for (let w = 0; w < n; w++) {
    for (const m of masksAll) {
      const L = new Set(); for (let b = 0; b < n; b++) if ((m >> b) & 1) L.add(b);
      for (let cc = 0; cc < 9; cc++) {
        if (E.holds(c.preds[w], cc, m, S) !== !!fns[w](cc, L)) { bad(`statement ${w} text and logic disagree: "${c.texts[w]}"`, c); return; }
      }
    }
  }
  // exactly one world, found with the independent semantics
  const found = [];
  for (const L of subsetsOfSize(n, k)) {
    for (let cc = 0; cc < 9; cc++) {
      let ok = true;
      for (let w = 0; w < n && ok; w++) if (!!fns[w](cc, L) !== !L.has(w)) ok = false;
      if (ok) found.push([cc, L]);
    }
  }
  if (found.length !== 1) { bad(`${found.length} worlds fit (need exactly 1)`, c); return; }
  const truthLiars = E.reveal(c).liars.join(',');
  if (found[0][0] !== c.culprit || Array.from(found[0][1]).sort().join(',') !== truthLiars) bad('the one world found is not the intended culprit and liars', c);
  // rating is within its band
  if (c.rating < 700 || c.rating > 2800) bad('rating out of range ' + c.rating, c);
}

const t0 = Date.now();
const byTarget = {};
for (const t of TARGETS) {
  const rs = [];
  for (let i = 0; i < PER; i++) {
    const c = E.generate(77 + i * 104729 + t * 13, { target: t });
    check(c);
    rs.push(c.rating);
  }
  rs.sort((a, b) => a - b);
  byTarget[t] = `${rs[0]}..${rs[rs.length - 1]} (median ${rs[rs.length >> 1]})`;
}
console.log('rating spread per target:'); for (const t of TARGETS) console.log('  ', t, '->', byTarget[t]);
console.log(`checked ${cases} cases in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
// determinism: same seed and target give the same case
const a = E.generate(4242, { target: 1500 }), b = E.generate(4242, { target: 1500 });
if (JSON.stringify(E.publicCase(a)) !== JSON.stringify(E.publicCase(b)) || a.culprit !== b.culprit) bad('generation is not deterministic');
console.log(problems ? `FAILED: ${problems} problem(s)` : 'ALL GOOD: every case has exactly one solution and every statement means what it says');
process.exit(problems ? 1 : 0);
