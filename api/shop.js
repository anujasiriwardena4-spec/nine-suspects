'use strict';
/* Case Points shop. Signed-in players only. Everything here is cosmetic.
 * GET  /api/shop                          the player's points, what they own and what they are wearing
 * POST /api/shop {action:'buy', id}       spend points on an item (and wear it)
 * POST /api/shop {action:'equip', kind, id}   wear something you own, or a free default */
const H = require('./_lib/http');
const Auth = require('./_lib/auth');
const Users = require('./_lib/users');
const store = require('./_lib/store');

function need(req, res) {
  if (!store.ready()) { H.send(res, 503, { error: 'shop-offline', message: 'The shop opens as soon as the database is connected.' }); return null; }
  const user = Auth.session(req);
  if (!user) { H.send(res, 401, { error: 'sign-in-required', message: 'Sign in to use the shop.' }); return null; }
  return user;
}

module.exports = async function handler(req, res) {
  try {
    const user = need(req, res);
    if (!user) return;
    if (req.method === 'GET') return H.send(res, 200, { inv: await Users.inv(user) });
    if (!H.guardPost(req, res)) return;
    if (!(await Auth.underLimit(`rl:shop:${Users.lower(user)}`, 60, 60))) return H.send(res, 429, { error: 'slow-down', message: 'Slow down a little.' });
    const b = await H.body(req);
    if (!b || typeof b.action !== 'string' || typeof b.id !== 'string') return H.send(res, 400, { error: 'bad-request' });
    let r;
    if (b.action === 'buy') r = await Users.buy(user, b.id);
    else if (b.action === 'equip' && typeof b.kind === 'string') r = await Users.equip(user, b.kind, b.id);
    else return H.send(res, 400, { error: 'bad-request' });
    if (r.error) return H.send(res, r.status, { error: r.error, message: r.message });
    H.send(res, 200, { inv: await Users.inv(user) });
  } catch (e) {
    console.error('shop failed:', e && e.message);
    H.send(res, 500, { error: 'server-error' });
  }
};
