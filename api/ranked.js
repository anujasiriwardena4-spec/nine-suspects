'use strict';
/* Ranked ladder. Signed-in players only.
 * GET  /api/ranked             the player's current case (a new one near their rating if none is open)
 * POST /api/ranked {suspect}   the one and only accusation. A wrong one, or {forfeit:true}, counts as a loss. */
const H = require('./_lib/http');
const Cases = require('./_lib/cases');
const Auth = require('./_lib/auth');
const Users = require('./_lib/users');
const Rules = require('../rules.js');
const Shop = require('../shop.js');
const store = require('./_lib/store');

const MIN_THINK_MS = Number(process.env.NS_MIN_THINK_MS !== undefined ? process.env.NS_MIN_THINK_MS : 15000);
const parseJson = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const actKey = u => 'act:' + Users.lower(u);

function need(req, res) {
  if (!store.ready()) { H.send(res, 503, { error: 'ladder-offline' }); return null; }
  const user = Auth.session(req);
  if (!user) { H.send(res, 401, { error: 'sign-in-required' }); return null; }
  return user;
}

async function get(req, res) {
  const user = need(req, res);
  if (!user) return;
  let act = parseJson(await store.cmd('GET', actKey(user)));
  const st = await Users.stats(user, true);
  if (!act) {
    // aim near the player's rating, sometimes a little above or below
    const jitter = Math.round((Math.random() + Math.random() - 1) * 170);
    const target = Math.max(720, Math.min(2650, st.mmr + jitter));
    act = { id: `r-${target}-${H.randHex(6)}`, at: Date.now() };
    await store.cmd('SET', actKey(user), JSON.stringify(act), 'EX', 14 * 86400);
  }
  const found = Cases.caseById(act.id);
  if (!found) { await store.cmd('DEL', actKey(user)); return H.send(res, 500, { error: 'server-error' }); }
  const out = Cases.payload(found);
  out.ladder = st;
  out.since = act.at;
  H.send(res, 200, out);
}

async function post(req, res) {
  if (!H.guardPost(req, res)) return;
  const user = need(req, res);
  if (!user) return;
  const b = await H.body(req);
  if (!b) return H.send(res, 400, { error: 'bad-request' });
  const act = parseJson(await store.cmd('GET', actKey(user)));
  if (!act) return H.send(res, 409, { error: 'no-open-case' });
  const forfeit = b.forfeit === true;
  const suspect = Math.floor(Number(b.suspect));
  if (!forfeit && !(suspect >= 0 && suspect <= 8)) return H.send(res, 400, { error: 'bad-request' });
  const wait = MIN_THINK_MS - (Date.now() - act.at);
  if (!forfeit && wait > 0) return H.send(res, 429, { error: 'too-fast', wait });
  const found = Cases.caseById(act.id);
  if (!found) return H.send(res, 500, { error: 'server-error' });
  const reveal = Cases.reveal(found);
  const correct = !forfeit && suspect === reveal.culprit;
  // Only the request that removes the open case may rate it, so nothing is counted twice.
  const removed = Number(await store.cmd('DEL', actKey(user)));
  if (removed !== 1) return H.send(res, 409, { error: 'no-open-case' });
  const mmr = await Users.settle(user, found.case.rating, correct ? 1 : 0);
  const st = await Users.stats(user, true);
  const earned = await Users.award(user, Shop.earn('ranked', { correct, forfeit, rating: found.case.rating }));
  H.send(res, 200, { correct, final: true, forfeited: forfeit, reveal, mmr, rank: st.rank, ladder: st, rating: found.case.rating, earned });
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') return await get(req, res);
    return await post(req, res);
  } catch (e) {
    console.error('ranked failed:', e && e.message);
    H.send(res, 500, { error: 'server-error' });
  }
};
