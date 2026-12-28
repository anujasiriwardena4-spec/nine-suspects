/* Story-reel puzzle: three suspects, each makes one statement, and exactly ONE statement is true.
 * Statements are "X did it", "X didn't do it", "X is lying" or "X is telling the truth". The generator keeps a puzzle only when
 * exactly one person can be the culprit, so the answer is never a matter of opinion.
 *   node marketing/story/puzzle.js [seed]  -> prints a puzzle as JSON */
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const KINDS = ['did', 'didnt', 'lying', 'truth'];
function holds(st, culprit, truths) {           // is statement st true, given the culprit and which statements are true
  if (st.kind === 'did') return culprit === st.target;
  if (st.kind === 'didnt') return culprit !== st.target;
  if (st.kind === 'lying') return !truths[st.target];
  return truths[st.target];                      // 'truth'
}
function solutions(sts, trueCount) {
  const out = [];
  for (let c = 0; c < 3; c++) for (let m = 0; m < 8; m++) {
    const truths = [m & 1, (m >> 1) & 1, (m >> 2) & 1].map(Boolean);
    if (truths.filter(Boolean).length !== trueCount) continue;
    if (sts.every((st, i) => holds(st, c, truths) === truths[i])) out.push({ culprit: c, truths });
  }
  return out;
}
function make(seed, opts) {
  opts = opts || {}; const r = rng(seed);
  for (let tries = 0; tries < 5000; tries++) {
    const sts = [0, 1, 2].map(i => {
      const kind = KINDS[Math.floor(r() * 4)];
      let target = Math.floor(r() * 3);
      if ((kind === 'lying' || kind === 'truth') && target === i) target = (i + 1 + Math.floor(r() * 2)) % 3; // nobody talks about their own honesty
      return { kind, target };
    });
    const sol = solutions(sts, 1);
    // a unique culprit, and a mix of statement kinds so it is not the same puzzle every time
    if (sol.length !== 1) continue;
    if (new Set(sts.map(s => s.kind)).size < 2) continue;
    if (new Set(sts.map(s => s.kind + s.target)).size < 3) continue; // no two people say the same thing
    if (opts.notSelfDenier && sts[sol[0].culprit].kind === 'didnt' && sts[sol[0].culprit].target === sol[0].culprit) continue;
    if (sts.some((s, i) => s.kind === 'didnt' && s.target === i && sol[0].culprit !== i && false)) continue;
    return { statements: sts, culprit: sol[0].culprit, truths: sol[0].truths, seed };
  }
  throw new Error('no puzzle found');
}
// What each person says, in their own words. `names` are the three suspects' names.
function say(st, i, names) {
  const t = names[st.target];
  if (st.target === i && st.kind === 'didnt') return "I didn't do it.";
  if (st.target === i && st.kind === 'did') return 'It was me.';
  return { did: `${t} did it.`, didnt: `${t} didn't do it.`, lying: `${t} is lying.`, truth: `${t} is telling the truth.` }[st.kind];
}
// A two-line explanation of the answer, read out at the reveal.
function why(p, names) {
  const c = p.culprit, trueIdx = p.truths.findIndex(Boolean);
  return `If ${names[c]} did it, only ${names[trueIdx]} is telling the truth.`;
}
if (require.main === module) { const p = make(+process.argv[2] || 1, { notSelfDenier: true }); console.log(JSON.stringify(p), say(p.statements[0], 0, ['A', 'B', 'C'])); }
module.exports = { make, say, why, solutions, holds };
