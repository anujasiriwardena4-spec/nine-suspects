'use strict';
/* GET /api/stats?days=14   the owner's visitor numbers. Needs the STATS_TOKEN environment variable and the same token in
 * the Authorization header (Bearer) or the `t` query value. */
const crypto = require('crypto');
const H = require('./_lib/http');
const Auth = require('./_lib/auth');
const store = require('./_lib/store');

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const pairs = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = Number(arr[i + 1]); return o; };

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'GET') return H.send(res, 405, { error: 'method-not-allowed' }, { Allow: 'GET' });
    const want = process.env.STATS_TOKEN;
    if (!want || want.length < 16) return H.send(res, 503, { error: 'not-configured', message: 'Set STATS_TOKEN (16+ characters) to turn the stats page on.' });
    if (store.ready() && !(await Auth.underLimit('rl:stats:' + H.clientIp(req), 40, 900))) return H.send(res, 429, { error: 'slow-down' });
    const q = H.query(req);
    const got = (String(req.headers.authorization || '').match(/^Bearer (.+)$/) || [])[1] || q.get('t') || '';
    if (!same(got, want)) return H.send(res, 401, { error: 'unauthorized' });
    const days = Math.max(1, Math.min(60, Math.floor(Number(q.get('days'))) || 14));
    const list = [];
    for (let i = 0; i < days; i++) list.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
    const rows = await Promise.all(list.map(async day => {
      const [v, u, s, e] = await Promise.all([store.cmd('GET', 'h:v:' + day), store.cmd('GET', 'h:u:' + day), store.cmd('HGETALL', 'h:s:' + day), store.cmd('HGETALL', 'h:e:' + day)]);
      return { day, visits: Number(v) || 0, visitors: Number(u) || 0, sources: pairs(s), events: pairs(e) };
    }));
    const accounts = Number(await store.cmd('ZCARD', 'lb')) || 0;
    H.send(res, 200, { days: rows, accounts, note: 'Days are UTC. A visitor is counted once per day, per browser.' });
  } catch (e) { console.error(e); H.send(res, 500, { error: 'server-error' }); }
};
