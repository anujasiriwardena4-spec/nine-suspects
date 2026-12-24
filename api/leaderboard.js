'use strict';
/* GET /api/leaderboard  the top 50, cached at the edge for a few seconds so it feels live without hammering the database. */
const H = require('./_lib/http');
const Users = require('./_lib/users');
const store = require('./_lib/store');

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'GET') return H.send(res, 405, { error: 'method-not-allowed' }, { Allow: 'GET' });
    if (!store.ready()) return H.send(res, 200, { offline: true, rows: [], total: 0 }, { 'Cache-Control': 'public, s-maxage=30' });
    const { rows, total } = await Users.top(50);
    H.send(res, 200, { offline: false, rows, total, at: Date.now() }, { 'Cache-Control': 'public, s-maxage=8, stale-while-revalidate=30' });
  } catch (e) {
    console.error('leaderboard failed:', e && e.message);
    H.send(res, 500, { error: 'server-error' });
  }
};
