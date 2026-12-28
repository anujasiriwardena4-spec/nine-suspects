'use strict';
/* GET  /api/auth                         who am I (and is the ladder online)
 * POST /api/auth {action, username, password}   action: register | login | logout */
const H = require('./_lib/http');
const Auth = require('./_lib/auth');
const Users = require('./_lib/users');
const store = require('./_lib/store');

async function me(username) {
  const st = await Users.stats(username, true);
  return Object.assign({ username, inv: await Users.inv(username) }, st);
}
async function get(req, res) {
  if (!store.ready()) return H.send(res, 200, { user: null, ladder: false });
  const u = Auth.session(req);
  H.send(res, 200, { user: u ? await me(u) : null, ladder: true });
}
async function post(req, res) {
  if (!H.guardPost(req, res)) return;
  const b = await H.body(req);
  if (!b || typeof b.action !== 'string') return H.send(res, 400, { error: 'bad-request' });
  if (b.action === 'logout') return H.send(res, 200, { user: null }, { 'Set-Cookie': Auth.cookieHeader('', true) });
  if (!store.ready()) return H.send(res, 503, { error: 'ladder-offline', message: 'Accounts open as soon as the leaderboard database is connected.' });
  if (b.action !== 'register' && b.action !== 'login') return H.send(res, 400, { error: 'bad-request' });

  const ip = H.clientIp(req);
  if (!(await Auth.underLimit(`rl:${b.action}:${ip}`, b.action === 'register' ? 8 : 20, 900))) {
    return H.send(res, 429, { error: 'slow-down', message: 'Too many attempts. Try again in a few minutes.' });
  }
  const username = typeof b.username === 'string' ? b.username.trim() : '';
  const password = typeof b.password === 'string' ? b.password : '';

  if (b.action === 'register') {
    const bad = Auth.checkCredentials(username, password);
    if (bad) return H.send(res, 400, { error: 'invalid', message: bad });
    const made = await Users.create(username, password, b.bank);
    if (!made) return H.send(res, 409, { error: 'taken', message: 'That username is taken. Try another.' });
    return H.send(res, 200, { user: await me(username) }, { 'Set-Cookie': Auth.cookieHeader(Auth.makeSession(username)) });
  }
  // login: the same message for "no such user" and "wrong password"
  const wrong = () => H.send(res, 401, { error: 'bad-login', message: 'Wrong username or password.' });
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username) || !password || password.length > 128) return wrong();
  if (!(await Auth.underLimit(`rl:login-user:${Users.lower(username)}`, 10, 900))) {
    return H.send(res, 429, { error: 'slow-down', message: 'Too many attempts on this account. Try again in a few minutes.' });
  }
  const rec = await Users.load(username);
  // hash anyway when the user is unknown, so timing does not reveal which usernames exist
  const ok = await Auth.checkPassword(password, rec ? rec.hash : 's1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64'));
  if (!rec || !ok) return wrong();
  H.send(res, 200, { user: await me(rec.name) }, { 'Set-Cookie': Auth.cookieHeader(Auth.makeSession(rec.name)) });
}
module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') return await get(req, res);
    return await post(req, res);
  } catch (e) {
    console.error('auth failed:', e && e.message);
    H.send(res, 500, { error: 'server-error' });
  }
};
