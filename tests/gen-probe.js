// Quick probe: how fast is generation, and what ratings come out for each target?
const E = require('../api/_lib/engine.js');
const targets = (process.argv[2] || '900,1100,1400,1700,2000,2300,2600').split(',').map(Number);
const N = +(process.argv[3] || 40);
for (const t of targets) {
  const t0 = Date.now();
  const rs = [], att = [], ks = {}, ns = {}, errs = [];
  let fail = 0;
  for (let i = 0; i < N; i++) {
    try {
      const c = E.generate(1000 + i * 7919 + t, { target: t });
      rs.push(c.rating); att.push(c.attempts);
      ks[c.k] = (ks[c.k] || 0) + 1; ns[c.n] = (ns[c.n] || 0) + 1;
      errs.push(Math.abs(c.rating - t));
    } catch (e) { fail++; }
  }
  rs.sort((a, b) => a - b);
  const mean = a => Math.round(a.reduce((x, y) => x + y, 0) / (a.length || 1));
  console.log(`target ${t}: ok ${rs.length}/${N} fail ${fail} | rating min ${rs[0]} med ${rs[rs.length >> 1]} max ${rs[rs.length - 1]} | mean |err| ${mean(errs)} | within110 ${errs.filter(e => e <= 110).length} | attempts mean ${mean(att)} max ${Math.max(...att)} | ${Math.round((Date.now() - t0) / N)} ms/case | k ${JSON.stringify(ks)} n ${JSON.stringify(ns)}`);
}
