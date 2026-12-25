'use strict';
/* POST /api/hit  {e: 'visit'|'start'|'done', src?, kind?}   anonymous counters for the owner's stats page.
 * Nothing about a person is stored. A visitor is counted once a day through a hash of (ip, browser, day, server secret)
 * that lives for two days and is never written next to anything else. Counts are kept for 120 days. */
const crypto = require('crypto');
const H = require('./_lib/http');
const Auth = require('./_lib/auth');
const store = require('./_lib/store');

const KEEP = 120 * 86400;
const BOT = /bot|crawl|spider|preview|facebookexternalhit|slurp|headless|lighthouse|monitor/i;
const clean = (s, n) => String(s || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, n);
const dayOf = t => new Date(t).toISOString().slice(0, 10);

module.exports = async function handler(req, res) {
  try {
    if (!H.guardPost(req, res)) return;
    if (!store.ready()) return H.send(res, 204, {});
    const ua = String(req.headers['user-agent'] || '');
    if (BOT.test(ua)) return H.send(res, 204, {});
    const ip = H.clientIp(req);
    if (!(await Auth.underLimit('rl:hit:' + ip, 240, 3600))) return H.send(res, 429, { error: 'slow-down' });
    const b = (await H.body(req)) || {};
    const day = dayOf(Date.now());
    if (b.e === 'visit') {
      const src = clean(b.src, 24) || 'direct';
      const who = crypto.createHmac('sha256', Auth.keyBytes('stats')).update(ip + '|' + ua + '|' + day).digest('hex').slice(0, 20);
      const [v, fresh] = await Promise.all([store.cmd('INCR', 'h:v:' + day), store.cmd('HSETNX', 'h:seen:' + day, who, 1)]);
      const jobs = [store.cmd('HINCRBY', 'h:s:' + day, src, 1)];
      if (Number(fresh) === 1) jobs.push(store.cmd('INCR', 'h:u:' + day));
      if (Number(v) === 1) jobs.push(store.cmd('EXPIRE', 'h:v:' + day, KEEP), store.cmd('EXPIRE', 'h:u:' + day, KEEP), store.cmd('EXPIRE', 'h:s:' + day, KEEP), store.cmd('EXPIRE', 'h:seen:' + day, 2 * 86400));
      await Promise.all(jobs);
    } else if (b.e === 'start' || b.e === 'done') {
      const kind = ['daily', 'practice', 'ranked', 'tutorial'].includes(b.kind) ? b.kind : 'other';
      const n = await store.cmd('HINCRBY', 'h:e:' + day, b.e + ':' + kind, 1);
      if (Number(n) === 1) await store.cmd('EXPIRE', 'h:e:' + day, KEEP);
    } else return H.send(res, 400, { error: 'bad-request' });
    H.send(res, 204, {});
  } catch (e) { console.error(e); H.send(res, 500, { error: 'server-error' }); }
};
