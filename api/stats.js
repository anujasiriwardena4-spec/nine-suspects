'use strict';
/* GET /api/stats?days=14   the owner's visitor numbers for every game (Nine Suspects, Touchline, Baseline). Needs the
 * STATS_TOKEN environment variable and the same token in the Authorization header (Bearer) or the `t` query value.
 * Returns { games: { ns: { days }, touchline: { days }, baseline: { days } }, days (Nine Suspects, kept for older pages), accounts }. */
const crypto = require('crypto');
const H = require('./_lib/http');
const Auth = require('./_lib/auth');
const store = require('./_lib/store');

const GAMES = ['ns', 'touchline', 'baseline'];
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const pairs = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = Number(arr[i + 1]); return o; };
const prefix = g => (g === 'ns' ? 'h:' : 'h:' + g + ':');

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
    // one round trip: four reads per game per day, then the account count
    const cmds = [];
    for (const g of GAMES) for (const day of list) { const P = prefix(g); cmds.push(['GET', P + 'v:' + day], ['GET', P + 'u:' + day], ['HGETALL', P + 's:' + day], ['HGETALL', P + 'e:' + day]); }
    cmds.push(['ZCARD', 'lb']);
    const out = [];
    for (let i = 0; i < cmds.length; i += 300) out.push(...(await store.pipeline(cmds.slice(i, i + 300))));
    const games = {};
    let k = 0;
    for (const g of GAMES) {
      games[g] = { days: list.map(day => { const v = out[k++], u = out[k++], s = out[k++], e = out[k++]; return { day, visits: Number(v) || 0, visitors: Number(u) || 0, sources: pairs(s), events: pairs(e) }; }) };
    }
    const accounts = Number(out[k]) || 0;
    H.send(res, 200, { games, days: games.ns.days, accounts, note: 'Days are UTC. A visitor is counted once per day, per browser.' });
  } catch (e) { console.error(e); H.send(res, 500, { error: 'server-error' }); }
};
