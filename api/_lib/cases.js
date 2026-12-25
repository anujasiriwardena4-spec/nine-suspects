'use strict';
/* Nine Suspects: turns a case id into a case. Seeds are derived with a server secret, so the answer cannot be
 * worked out from the id or from this (public) code. Server only. */
const crypto = require('crypto');
const Engine = require('./engine');
const Rules = require('../../rules.js');
const auth = require('./auth');

const cache = new Map();
function build(kind, key, target) {
  const ck = kind + '|' + key + '|' + target;
  if (cache.has(ck)) { const v = cache.get(ck); cache.delete(ck); cache.set(ck, v); return v; }
  const seed = crypto.createHmac('sha256', auth.keyBytes('cases')).update(kind + '|' + key).digest().readUInt32BE(0);
  const c = Engine.generate(seed, { target });
  cache.set(ck, c);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return c;
}

// Ids: d-<day number> daily, p-<tier>-<8 hex> practice, r-<target>-<12 hex> ranked.
function parseId(id) {
  let m;
  if (typeof id !== 'string' || id.length > 40) return null;
  if ((m = id.match(/^d-(\d{1,5})$/))) return { kind: 'daily', n: +m[1], target: Rules.dailyTarget(+m[1]), key: m[1] };
  if ((m = id.match(/^p-([1-6])-([0-9a-f]{8})$/))) return { kind: 'practice', tier: +m[1], target: Rules.TIERS[+m[1] - 1].target, key: m[1] + '-' + m[2] };
  if ((m = id.match(/^r-(\d{3,4})-([0-9a-f]{12})$/))) return { kind: 'ranked', target: +m[1], key: m[1] + '-' + m[2] };
  return null;
}
function caseById(id) {
  const p = parseId(id);
  if (!p) return null;
  if (p.kind === 'daily') {
    const today = Rules.dayNumberUTC(Date.now());
    if (p.n < 1 || p.n > today + 1) return null; // no peeking at future cases
  }
  if (p.kind === 'ranked' && (p.target < 700 || p.target > 2800)) return null;
  return { id, kind: p.kind, n: p.n, target: p.target, case: build(p.kind, p.key, p.target) };
}
function payload(found) {
  return { id: found.id, kind: found.kind, number: found.n || null, maxTries: Rules.MAX_TRIES[found.kind], case: Engine.publicCase(found.case) };
}
module.exports = { caseById, payload, parseId, reveal: found => Object.assign(Engine.reveal(found.case), { steps: Engine.walkthrough(found.case) }) };
