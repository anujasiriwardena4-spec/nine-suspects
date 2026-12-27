'use strict';
/* POST /api/hit  {e: 'visit'|'start'|'done', g?, src?, kind?}   anonymous counters for the owner's stats page.
 * g names the game: 'ns' (Nine Suspects, the default), 'touchline' or 'baseline'. The other two games report here from
 * their own pages through /t.js, so the request is cross-origin and is accepted only when it comes from that game's one
 * live address (touchline-ten-peach.vercel.app, baseline-tennis-tau.vercel.app, or a custom domain listed in GAME_HOSTS).
 * Nothing about a person is stored. A visitor is counted once a day through a hash of (ip, browser, day, server secret)
 * that lives for two days and is never written next to anything else. Counts are kept for 120 days. */
const crypto = require('crypto');
const H = require('./_lib/http');
const Auth = require('./_lib/auth');
const store = require('./_lib/store');

const KEEP = 120 * 86400;
const BOT = /bot|crawl|spider|preview|facebookexternalhit|slurp|headless|lighthouse|monitor/i;
const GAMES = ['ns', 'touchline', 'baseline'];
const clean = (s, n) => String(s || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, n);
const dayOf = t => new Date(t).toISOString().slice(0, 10);
const hostOf = u => { try { return new URL(String(u)).hostname.toLowerCase(); } catch (e) { return ''; } };
// Only these exact addresses may report visits, so previews, other aliases and copies of a game are never counted.
// A custom domain can be added without a code change: GAME_HOSTS="touchline=touchline.example.com,baseline=baseline.example.com"
const HOSTS = { touchline: ['touchline-ten-peach.vercel.app'], baseline: ['baseline-tennis-tau.vercel.app'] };
function hostOk(g, host) {
  if (!host || g === 'ns') return false;
  if ((HOSTS[g] || []).includes(host)) return true;
  return String(process.env.GAME_HOSTS || '').split(',').some(p => { const kv = p.trim().toLowerCase().split('='); return kv[0] === g && kv[1] === host; });
}
const prefix = g => (g === 'ns' ? 'h:' : 'h:' + g + ':'); // Nine Suspects keeps its original keys so the history carries on

module.exports = async function handler(req, res) {
  try {
    const origin = req.headers.origin || '';
    if (req.method === 'OPTIONS') { // preflight from a game page that sent JSON instead of plain text
      const ok = GAMES.some(g => hostOk(g, hostOf(origin)));
      return H.send(res, 204, {}, ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {});
    }
    if (req.method !== 'POST') return H.send(res, 405, { error: 'method-not-allowed' }, { Allow: 'POST, OPTIONS' });
    const b = (await H.body(req)) || {};
    const g = GAMES.includes(b.g) ? b.g : 'ns';
    let cors = {};
    if (g === 'ns') { if (!H.guardPost(req, res)) return; }
    else {
      if (!hostOk(g, hostOf(origin) || hostOf(req.headers.referer))) return H.send(res, 403, { error: 'bad-origin' });
      if (origin) cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
    }
    if (!store.ready()) return H.send(res, 204, {}, cors);
    const ua = String(req.headers['user-agent'] || '');
    if (BOT.test(ua)) return H.send(res, 204, {}, cors);
    const ip = H.clientIp(req);
    if (!(await Auth.underLimit('rl:hit:' + ip, 240, 3600))) return H.send(res, 429, { error: 'slow-down' }, cors);
    const day = dayOf(Date.now()), P = prefix(g);
    if (b.e === 'visit') {
      const src = clean(b.src, 24) || 'direct';
      const who = crypto.createHmac('sha256', Auth.keyBytes('stats')).update(g + '|' + ip + '|' + ua + '|' + day).digest('hex').slice(0, 20);
      const [v, fresh] = await Promise.all([store.cmd('INCR', P + 'v:' + day), store.cmd('HSETNX', P + 'seen:' + day, who, 1)]);
      const jobs = [store.cmd('HINCRBY', P + 's:' + day, src, 1)];
      if (Number(fresh) === 1) jobs.push(store.cmd('INCR', P + 'u:' + day));
      if (Number(v) === 1) jobs.push(store.cmd('EXPIRE', P + 'v:' + day, KEEP), store.cmd('EXPIRE', P + 'u:' + day, KEEP), store.cmd('EXPIRE', P + 's:' + day, KEEP), store.cmd('EXPIRE', P + 'seen:' + day, 2 * 86400));
      await Promise.all(jobs);
    } else if (b.e === 'start' || b.e === 'done') {
      const kind = g === 'ns' ? (['daily', 'practice', 'ranked', 'tutorial'].includes(b.kind) ? b.kind : 'other') : (clean(b.kind, 16) || 'other');
      const n = await store.cmd('HINCRBY', P + 'e:' + day, b.e + ':' + kind, 1);
      if (Number(n) === 1) await store.cmd('EXPIRE', P + 'e:' + day, KEEP);
    } else return H.send(res, 400, { error: 'bad-request' }, cors);
    H.send(res, 204, {}, cors);
  } catch (e) { console.error(e); H.send(res, 500, { error: 'server-error' }); }
};
