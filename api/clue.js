'use strict';
/* GET /api/clue?id=<case id>&n=<1..3>   the n-th clue for a daily or practice case. Ranked cases have no clues.
 * On a signed-in player's rated daily case the server notes that a clue was used (it caps the score of a solve). */
const H = require('./_lib/http');
const Cases = require('./_lib/cases');
const Clues = require('./_lib/clues');
const Auth = require('./_lib/auth');
const Users = require('./_lib/users');
const store = require('./_lib/store');

const parseJson = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'GET') return H.send(res, 405, { error: 'method-not-allowed' }, { Allow: 'GET' });
    const q = H.query(req);
    const n = Math.floor(Number(q.get('n')));
    const found = Cases.caseById(q.get('id'));
    if (!found) return H.send(res, 404, { error: 'no-such-case', message: 'That case does not exist.' });
    if (found.kind === 'ranked') return H.send(res, 403, { error: 'no-clues-in-ranked', message: 'Ranked cases have no clues.' });
    const clues = Clues.list(found);
    if (!Number.isInteger(n) || n < 1 || n > clues.length) return H.send(res, 400, { error: 'bad-request', message: 'There is no such clue.' });
    if (store.ready() && !(await Auth.underLimit('rl:clue:' + H.clientIp(req), 90, 600))) {
      return H.send(res, 429, { error: 'slow-down', message: 'Too many clue requests. Wait a few minutes.' });
    }
    if (found.kind === 'daily' && store.ready()) {
      const user = Auth.session(req);
      if (user) {
        const key = `dly:${Users.lower(user)}:${found.n}`;
        const st = parseJson(await store.cmd('GET', key)) || { tries: 0, done: false, correct: false, picks: [] };
        if (st.done) return H.send(res, 409, { error: 'case-closed', message: 'This case is already closed.' });
        if ((st.clues || 0) < n) { st.clues = n; await store.cmd('SET', key, JSON.stringify(st), 'EX', 4 * 86400); }
      }
    }
    H.send(res, 200, { n, max: clues.length, text: clues[n - 1].text });
  } catch (e) {
    console.error('clue failed:', e && e.message);
    H.send(res, 500, { error: 'server-error', message: 'Something went wrong. Please try again.' });
  }
};
