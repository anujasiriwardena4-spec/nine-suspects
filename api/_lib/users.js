'use strict';
/* Nine Suspects: users, ratings and the leaderboard, kept in Redis. Server only. */
const store = require('./store');
const auth = require('./auth');
const Rules = require('../../rules.js');
const Shop = require('../../shop.js');

const lower = u => String(u).toLowerCase();
const stKey = u => 'st:' + lower(u);
const invKey = u => 'inv:' + lower(u);

async function create(username, password, bank) {
  const hash = await auth.hashPassword(password);
  const rec = JSON.stringify({ name: username, hash, created: Date.now() });
  const ok = await store.cmd('SET', 'user:' + lower(username), rec, 'NX'); // atomic: only the first claim wins
  if (ok !== 'OK') return false;
  await store.cmd('HSETNX', stKey(username), 'mmr', Rules.START_MMR);
  await store.cmd('ZADD', 'lb', 'NX', Rules.START_MMR, username);
  // welcome points, plus whatever the player earned as a guest on this device (capped)
  const carried = Math.max(0, Math.min(Shop.BANK_CAP, Math.floor(Number(bank) || 0)));
  const start = Shop.WELCOME + carried;
  await store.cmd('HSET', invKey(username), 'pts', start, 'life', start);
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

// ---- Case Points and the shop. One hash per player: pts, life, o:<item> = 1 when owned, e:<kind> = the item worn. ----
function invFromFlat(flat) {
  const h = {};
  for (let i = 0; i < (flat || []).length; i += 2) h[flat[i]] = flat[i + 1];
  const own = Object.keys(h).filter(k => k.slice(0, 2) === 'o:' && h[k] === '1').map(k => k.slice(2)).filter(id => Shop.byId(id));
  const eq = {};
  for (const kind of Object.keys(Shop.DEFAULTS)) eq[kind] = Shop.canWear(kind, h['e:' + kind], own) ? h['e:' + kind] : Shop.DEFAULTS[kind];
  return { pts: Number(h.pts || 0), life: Number(h.life || 0), own, eq };
}
// Accounts made before the shop existed get the welcome points the first time anything looks at them.
async function ensureInv(username) {
  const k = invKey(username);
  await store.cmd('HSETNX', k, 'pts', Shop.WELCOME);
  await store.cmd('HSETNX', k, 'life', Shop.WELCOME);
}
async function inv(username) {
  const flat = await store.cmd('HGETALL', invKey(username));
  if (!flat || !flat.length || flat.indexOf('pts') < 0) { await ensureInv(username); return invFromFlat(await store.cmd('HGETALL', invKey(username))); }
  return invFromFlat(flat);
}
// Adds points. Returns { cp, pts }.
async function award(username, amount) {
  const cp = Math.max(0, Math.floor(Number(amount) || 0));
  await ensureInv(username);
  if (!cp) return { cp: 0, pts: Number(await store.cmd('HGET', invKey(username), 'pts') || 0) };
  const pts = Number(await store.cmd('HINCRBY', invKey(username), 'pts', cp));
  await store.cmd('HINCRBY', invKey(username), 'life', cp);
  return { cp, pts };
}
// Buying takes the points first and gives the item second, and undoes the first if the second cannot happen,
// so a double tap or a race can never leave a player with a negative balance or a double charge.
async function buy(username, id) {
  const item = Shop.byId(id);
  if (!item || item.price <= 0) return { error: 'no-such-item', status: 400, message: 'That item is not for sale.' };
  await ensureInv(username);
  const k = invKey(username);
  const left = Number(await store.cmd('HINCRBY', k, 'pts', -item.price));
  if (left < 0) {
    await store.cmd('HINCRBY', k, 'pts', item.price);
    return { error: 'not-enough', status: 402, message: `You need ${-left} more Case Points for ${item.name}.` };
  }
  const fresh = Number(await store.cmd('HSETNX', k, 'o:' + item.id, '1'));
  if (fresh !== 1) {
    await store.cmd('HINCRBY', k, 'pts', item.price);
    return { error: 'owned', status: 409, message: `You already own ${item.name}.` };
  }
  await store.cmd('HSET', k, 'e:' + item.kind, item.id); // new purchases are worn straight away
  return { ok: true, item };
}
async function equip(username, kind, id) {
  const now = await inv(username);
  if (!Shop.DEFAULTS[kind] || !Shop.canWear(kind, id, now.own)) return { error: 'not-owned', status: 403, message: 'You do not own that yet.' };
  await store.cmd('HSET', invKey(username), 'e:' + kind, id);
  return { ok: true };
}
async function top(count) {
  const flat = await store.cmd('ZREVRANGE', 'lb', 0, count - 1, 'WITHSCORES');
  const rows = [];
  for (let i = 0; i < flat.length; i += 2) rows.push({ username: flat[i], mmr: Number(flat[i + 1]) });
  if (rows.length) {
    const extra = await store.pipeline(rows.flatMap(r => [['HMGET', stKey(r.username), 'played', 'solved'], ['HMGET', invKey(r.username), 'e:badge', 'e:title']]));
    rows.forEach((r, i) => {
      const a = extra[2 * i], b = extra[2 * i + 1];
      r.played = Number(a[0] || 0); r.solved = Number(a[1] || 0); r.title = Rules.titleFor(r.mmr);
      const bd = Shop.byId(b[0]), tt = Shop.byId(b[1]);
      r.badge = bd && bd.kind === 'badge' && bd.price > 0 ? bd.id : '';
      r.flair = tt && tt.kind === 'title' && tt.price > 0 ? tt.name : '';
    });
  }
  const total = Number(await store.cmd('ZCARD', 'lb'));
  return { rows, total };
}
module.exports = { create, load, stats, settle, top, lower, inv, award, buy, equip, invKey };
