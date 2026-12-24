'use strict';
/* Nine Suspects: users, ratings and the leaderboard, kept in Redis. Server only. */
const store = require('./store');
const auth = require('./auth');
const Rules = require('../../rules.js');

const lower = u => String(u).toLowerCase();
const stKey = u => 'st:' + lower(u);

async function create(username, password) {
  const hash = await auth.hashPassword(password);
  const rec = JSON.stringify({ name: username, hash, created: Date.now() });
  const ok = await store.cmd('SET', 'user:' + lower(username), rec, 'NX'); // atomic: only the first claim wins
  if (ok !== 'OK') return false;
  await store.cmd('HSETNX', stKey(username), 'mmr', Rules.START_MMR);
  await store.cmd('ZADD', 'lb', 'NX', Rules.START_MMR, username);
  return true;
}
async function load(username) {
  const raw = await store.cmd('GET', 'user:' + lower(username));
  try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function statsFromHash(flat) {
  const h = {};
  for (let i = 0; i < (flat || []).length; i += 2) h[flat[i]] = flat[i + 1];
  const mmr = h.mmr !== undefined ? Number(h.mmr) : Rules.START_MMR;
  return { mmr, played: Number(h.played || 0), solved: Number(h.solved || 0), peak: Math.max(Number(h.peak || 0), mmr), title: Rules.titleFor(mmr) };
}
async function stats(username, withRank) {
  const flat = await store.cmd('HGETALL', stKey(username));
  const s = statsFromHash(flat);
  if (withRank) {
    const r = await store.cmd('ZREVRANK', 'lb', username);
    s.rank = r === null || r === undefined ? null : Number(r) + 1;
  }
  return s;
}
// Elo against the case rating. Returns { before, after, delta }.
async function settle(username, caseRating, score) {
  const k = stKey(username);
  await store.cmd('HSETNX', k, 'mmr', Rules.START_MMR);
  const [mmr, played] = await store.cmd('HMGET', k, 'mmr', 'played');
  const before = Number(mmr), n = Number(played || 0);
  const d = Rules.applyDelta(before, Rules.delta(before, caseRating, score, n)) - before;
  const after = Number(await store.cmd('HINCRBY', k, 'mmr', d));
  await store.cmd('HINCRBY', k, 'played', 1);
  if (score > 0) await store.cmd('HINCRBY', k, 'solved', 1);
  const peak = Number(await store.cmd('HGET', k, 'peak') || 0);
  if (after > peak) await store.cmd('HSET', k, 'peak', after);
  await store.cmd('ZADD', 'lb', after, username);
  return { before, after, delta: d, title: Rules.titleFor(after) };
}
async function top(count) {
  const flat = await store.cmd('ZREVRANGE', 'lb', 0, count - 1, 'WITHSCORES');
  const rows = [];
  for (let i = 0; i < flat.length; i += 2) rows.push({ username: flat[i], mmr: Number(flat[i + 1]) });
  if (rows.length) {
    const extra = await store.pipeline(rows.map(r => ['HMGET', stKey(r.username), 'played', 'solved']));
    rows.forEach((r, i) => { r.played = Number(extra[i][0] || 0); r.solved = Number(extra[i][1] || 0); r.title = Rules.titleFor(r.mmr); });
  }
  const total = Number(await store.cmd('ZCARD', 'lb'));
  return { rows, total };
}
module.exports = { create, load, stats, settle, top, lower };
