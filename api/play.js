'use strict';
/* GET  /api/play?id=d-123            fetch a daily case (d-<day number>) or a practice case (p-<tier>-<hex>)
 * GET  /api/play?mode=practice&tier=3  start a new practice case
 * POST /api/play {id, suspect, tries}  accuse a suspect. Signed-in players get their daily result rated. */
const H = require('./_lib/http');
const Cases = require('./_lib/cases');
const Auth = require('./_lib/auth');
const Users = require('./_lib/users');
const Rules = require('../rules.js');
const Shop = require('../shop.js');
const store = require('./_lib/store');

const intIn = (v, lo, hi, dflt) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt; };
const parseJson = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

async function get(req, res) {
  const q = H.query(req);
  let id = q.get('id');
  if (!id) {
    if (q.get('mode') !== 'practice') return H.send(res, 400, { error: 'bad-request' });
    id = `p-${intIn(q.get('tier'), 1, 6, 2)}-${H.randHex(4)}`;
  }
  const found = Cases.caseById(id);
  if (!found || found.kind === 'ranked') return H.send(res, 404, { error: 'no-such-case' });
  const out = Cases.payload(found);
  if (found.kind === 'daily' && store.ready()) {
    const user = Auth.session(req);
    if (user) {
      const st = parseJson(await store.cmd('GET', `dly:${Users.lower(user)}:${found.n}`));
      if (st) {
        out.state = { tries: st.tries, done: st.done, correct: st.correct, picks: st.picks, clues: st.clues || 0 };
        if (st.done) out.state.reveal = Cases.reveal(found);
      }
    }
  }
  H.send(res, 200, out);
}

async function post(req, res) {
  if (!H.guardPost(req, res)) return;
  const b = await H.body(req);
  if (!b || typeof b.id !== 'string') return H.send(res, 400, { error: 'bad-request' });
  const suspect = intIn(b.suspect, 0, 8, -1);
  if (suspect < 0) return H.send(res, 400, { error: 'bad-request' });
  const found = Cases.caseById(b.id);
  if (!found || found.kind === 'ranked') return H.send(res, 404, { error: 'no-such-case' });
  const max = Rules.MAX_TRIES[found.kind];
  const culprit = Cases.reveal(found).culprit;
  const correct = suspect === culprit;

  const user = found.kind === 'daily' && store.ready() ? Auth.session(req) : null;
  const who = store.ready() ? Auth.session(req) : null; // signed-in player, for practice points
  let tries, done, mmr = null, earned = null;
  if (user) {
    // Signed in: the server keeps the tries, so refreshing the page cannot buy extra guesses.
    const key = `dly:${Users.lower(user)}:${found.n}`;
    const st = parseJson(await store.cmd('GET', key)) || { tries: 0, done: false, correct: false, picks: [] };
    if (st.done) return H.send(res, 200, { correct: st.correct, final: true, tries: st.tries, triesLeft: 0, reveal: Cases.reveal(found), already: true });
    st.tries += 1;
    st.picks.push(suspect);
    if (correct) { st.done = true; st.correct = true; } else if (st.tries >= max) st.done = true;
    await store.cmd('SET', key, JSON.stringify(st), 'EX', 4 * 86400);
    tries = st.tries; done = st.done;
    if (done) {
      const first = await store.cmd('SET', `dlyfin:${Users.lower(user)}:${found.n}`, '1', 'NX', 'EX', 8 * 86400);
      if (first === 'OK') {
        // Using any clue caps a solve at a second-try score, so clues help you win but never beat a clean solve.
        let score = Rules.scoreFor(st.correct, st.tries);
        if (st.correct && (st.clues || 0) > 0) score = Math.min(score, 0.5);
        mmr = await Users.settle(user, found.case.rating, score);
        earned = await Users.award(user, Shop.earn('daily', { correct: st.correct, tries: st.tries, clues: st.clues || 0 }));
      }
    }
  } else {
    tries = intIn(b.tries, 0, max - 1, 0) + 1;
    done = correct || tries >= max;
  }
  if (done && who && found.kind === 'practice') {
    // Practice pays a little, once per case and up to a daily cap, so it cannot be farmed.
    const first = await store.cmd('SET', `prfin:${Users.lower(who)}:${found.id}`, '1', 'NX', 'EX', 2 * 86400);
    if (first === 'OK') {
      const dayKey = `pcap:${Users.lower(who)}:${Rules.dayNumberUTC(Date.now())}`;
      const n = Number(await store.cmd('INCR', dayKey));
      if (n === 1) await store.cmd('EXPIRE', dayKey, 2 * 86400);
      earned = n <= Shop.PRACTICE_DAILY_CAP ? await Users.award(who, Shop.earn('practice', { correct })) : Object.assign(await Users.award(who, 0), { capped: true });
    }
  }
  const out = { correct, final: done, tries, triesLeft: Math.max(0, max - tries) };
  if (earned) out.earned = earned;
  if (!correct) out.cleared = suspect;
  if (done) out.reveal = Cases.reveal(found);
  if (mmr) out.mmr = mmr;
  H.send(res, 200, out);
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') return await get(req, res);
    return await post(req, res);
  } catch (e) {
    console.error('play failed:', e && e.message);
    H.send(res, 500, { error: 'server-error' });
  }
};
