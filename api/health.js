'use strict';
/* GET /api/health  self-test of the running server: generates a case, checks it has one solution, signs and
 * verifies a session, hashes a password, pings the database if connected. Reveals no secrets. */
const H = require('./_lib/http');
const Engine = require('./_lib/engine');
const Auth = require('./_lib/auth');
const store = require('./_lib/store');

module.exports = async function handler(req, res) {
  const checks = {};
  try {
    const t0 = Date.now();
    const c = Engine.generate(12345, { target: 1500 });
    checks.engine = Engine.countWorlds(c.preds, c.suspects, c.n, c.k) === 1 ? 'ok' : 'FAIL';
    checks.engineMs = Date.now() - t0;
  } catch (e) { checks.engine = 'FAIL ' + e.message; }
  try {
    const tok = Auth.makeSession('Health');
    checks.session = Auth.verify(tok) && Auth.verify(tok.slice(0, -2) + 'xx') === null ? 'ok' : 'FAIL';
    const h = await Auth.hashPassword('correct horse battery');
    checks.password = (await Auth.checkPassword('correct horse battery', h)) && !(await Auth.checkPassword('wrong', h)) ? 'ok' : 'FAIL';
  } catch (e) { checks.session = 'FAIL ' + e.message; }
  checks.signingKey = Auth.isDevKey() ? 'development key (connect the database)' : 'private';
  try {
    checks.database = store.ready() ? ((await store.cmd('PING')) === 'PONG' ? 'connected' : 'FAIL') : 'not connected';
  } catch (e) { checks.database = 'FAIL ' + e.message; }
  checks.node = process.version;
  const ok = !Object.values(checks).some(v => typeof v === 'string' && v.startsWith('FAIL'));
  H.send(res, ok ? 200 : 500, { ok, checks });
};
