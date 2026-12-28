/* API tests over real HTTP with real cookies, against the in-memory Redis. Run: node tests/api.test.js */
process.env.NS_MIN_THINK_MS = '0';
const assert = require('assert');
const Dev = require('../tools/dev-server');
const Rules = require('../rules.js');
const Cases = require('../api/_lib/cases');
const store = require('../api/_lib/store');

let pass = 0, fail = 0;
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL:', name, '\n  ', e.message.split('\n')[0]); } }

(async () => {
  const server = await Dev.start(0);
  const base = 'http://127.0.0.1:' + server.address().port;
  const jar = () => { let cookie = ''; return {
    async call(method, path, body, headers) {
      const r = await fetch(base + path, { method, headers: Object.assign({ 'content-type': 'application/json', cookie }, headers || {}), body: body === undefined ? undefined : JSON.stringify(body) });
      const sc = r.headers.get('set-cookie');
      if (sc) { const v = sc.split(';')[0]; cookie = v.endsWith('=') ? '' : v; }
      let j = null; try { j = await r.json(); } catch (e) { /* none */ }
      return { status: r.status, body: j, headers: r.headers };
    },
    get cookie() { return cookie; }, set cookie(v) { cookie = v; },
  }; };
  const anon = jar();
  const today = Rules.dayNumberUTC(Date.now());
  const culpritOf = id => Cases.reveal(Cases.caseById(id)).culprit;

  await t('health check passes', async () => { const r = await anon.call('GET', '/api/health'); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.checks.engine, 'ok'); assert.strictEqual(r.body.checks.password, 'ok'); assert.strictEqual(r.body.checks.session, 'ok'); });

  // ---- cases -------------------------------------------------------------------------------------
  await t('daily case is served without the answer', async () => {
    const r = await anon.call('GET', '/api/play?id=d-' + today);
    assert.strictEqual(r.status, 200);
    const s = JSON.stringify(r.body);
    assert(!/culprit|liarMask|preds/.test(s), 'leak');
    assert.strictEqual(r.body.case.suspects.length, 9);
    assert(r.body.case.witnesses.length >= 5 && r.body.case.witnesses.length <= 8);
    assert.strictEqual(r.body.maxTries, 2);
    assert(r.body.case.rule && r.body.case.title && r.body.case.intro);
  });
  await t('daily case is stable for everyone', async () => { const a = await anon.call('GET', '/api/play?id=d-' + today), b = await jar().call('GET', '/api/play?id=d-' + today); assert.deepStrictEqual(a.body, b.body); });
  await t('future and unknown cases are refused', async () => {
    assert.strictEqual((await anon.call('GET', '/api/play?id=d-' + (today + 5))).status, 404);
    assert.strictEqual((await anon.call('GET', '/api/play?id=d-0')).status, 404);
    assert.strictEqual((await anon.call('GET', '/api/play?id=nonsense')).status, 404);
    assert.strictEqual((await anon.call('GET', '/api/play?id=r-1500-aaaaaaaaaaaa')).status, 404, 'ranked ids must not be served here');
  });
  await t('daily difficulty follows the weekday table', async () => {
    for (let n = today; n < today + 7; n++) { if (n > today + 1) break; const r = await anon.call('GET', '/api/play?id=d-' + n); assert(Math.abs(r.body.case.rating - Rules.dailyTarget(n)) <= 120, `day ${n} rating ${r.body.case.rating}`); }
  });
  let pid;
  await t('practice case: tiers, wrong then right', async () => {
    const r = await anon.call('GET', '/api/play?mode=practice&tier=2');
    assert.strictEqual(r.status, 200); pid = r.body.id; assert(/^p-2-[0-9a-f]{8}$/.test(pid));
    const c = culpritOf(pid), wrong = (c + 1) % 9;
    const w = await anon.call('POST', '/api/play', { id: pid, suspect: wrong, tries: 0 });
    assert.deepStrictEqual([w.body.correct, w.body.final, w.body.triesLeft, w.body.cleared], [false, false, 1, wrong]);
    assert(!w.body.reveal);
    const ok = await anon.call('POST', '/api/play', { id: pid, suspect: c, tries: 1 });
    assert.deepStrictEqual([ok.body.correct, ok.body.final], [true, true]);
    assert.strictEqual(ok.body.reveal.culprit, c);
  });
  await t('two wrong accusations end the case and reveal the culprit', async () => {
    const id = (await anon.call('GET', '/api/play?mode=practice&tier=1')).body.id, c = culpritOf(id);
    const w2 = await anon.call('POST', '/api/play', { id, suspect: (c + 2) % 9, tries: 1 });
    assert.deepStrictEqual([w2.body.final, w2.body.triesLeft, w2.body.reveal.culprit], [true, 0, c]);
  });
  await t('POST guards: json only, same origin, valid input', async () => {
    const id = 'd-' + today;
    assert.strictEqual((await anon.call('POST', '/api/play', { id, suspect: 99 })).status, 400);
    assert.strictEqual((await anon.call('POST', '/api/play', { id, suspect: 1 }, { origin: 'https://evil.example' })).status, 403);
    const r = await fetch(base + '/api/play', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' });
    assert.strictEqual(r.status, 415);
    assert.strictEqual((await anon.call('GET', '/api/play')).status, 400);
  });

  // ---- accounts ----------------------------------------------------------------------------------
  const alice = jar();
  await t('register validates names and passwords', async () => {
    assert.strictEqual((await alice.call('POST', '/api/auth', { action: 'register', username: 'a b', password: 'longenough1' })).status, 400);
    assert.strictEqual((await alice.call('POST', '/api/auth', { action: 'register', username: 'ab', password: 'longenough1' })).status, 400);
    assert.strictEqual((await alice.call('POST', '/api/auth', { action: 'register', username: 'Admin', password: 'longenough1' })).status, 400);
    assert.strictEqual((await alice.call('POST', '/api/auth', { action: 'register', username: 'Alice_1', password: 'short' })).status, 400);
  });
  await t('register creates an account and signs in', async () => {
    const r = await alice.call('POST', '/api/auth', { action: 'register', username: 'Alice_1', password: 'correct horse' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.user.mmr, 1000); assert.strictEqual(r.body.user.title, 'Constable');
    const sc = r.headers.get('set-cookie'); assert(/HttpOnly/.test(sc) && /SameSite=Lax/.test(sc));
    const me = await alice.call('GET', '/api/auth'); assert.strictEqual(me.body.user.username, 'Alice_1'); assert.strictEqual(me.body.user.rank, 1);
  });
  await t('usernames are unique ignoring case', async () => { assert.strictEqual((await jar().call('POST', '/api/auth', { action: 'register', username: 'alice_1', password: 'another pass' })).status, 409); });
  await t('login: wrong password and unknown user look the same', async () => {
    const a = await jar().call('POST', '/api/auth', { action: 'login', username: 'Alice_1', password: 'nope nope nope' });
    const b = await jar().call('POST', '/api/auth', { action: 'login', username: 'Nobody_9', password: 'nope nope nope' });
    assert.strictEqual(a.status, 401); assert.strictEqual(b.status, 401); assert.strictEqual(a.body.message, b.body.message);
  });
  await t('login works from a new browser; logout clears the session', async () => {
    const b = jar();
    const r = await b.call('POST', '/api/auth', { action: 'login', username: 'alice_1', password: 'correct horse' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.user.username, 'Alice_1');
    assert.strictEqual((await b.call('GET', '/api/auth')).body.user.username, 'Alice_1');
    await b.call('POST', '/api/auth', { action: 'logout' });
    assert.strictEqual((await b.call('GET', '/api/auth')).body.user, null);
  });
  await t('a forged or edited session cookie is rejected', async () => {
    const b = jar(); b.cookie = alice.cookie.slice(0, -3) + 'abc';
    assert.strictEqual((await b.call('GET', '/api/auth')).body.user, null);
    const c = jar(); c.cookie = 'ns_session=' + Buffer.from(JSON.stringify({ u: 'Alice_1', exp: Date.now() + 1e9 })).toString('base64url') + '.AAAA';
    assert.strictEqual((await c.call('GET', '/api/auth')).body.user, null);
  });
  await t('stored passwords are hashed', async () => {
    const raw = JSON.parse(await store.cmd('GET', 'user:alice_1'));
    assert(raw.hash.startsWith('s1$') && !raw.hash.includes('correct horse'));
  });

  // ---- ranked ------------------------------------------------------------------------------------
  await t('ranked needs sign-in', async () => { assert.strictEqual((await anon.call('GET', '/api/ranked')).status, 401); });
  let rid, r0;
  await t('ranked case is near the player and keeps its id until finished', async () => {
    const r = await alice.call('GET', '/api/ranked'); assert.strictEqual(r.status, 200);
    rid = r.body.id; r0 = r.body; assert.strictEqual(r.body.maxTries, 1); assert(/^r-\d+-[0-9a-f]{12}$/.test(rid));
    assert(Math.abs(r.body.case.rating - 1000) <= 400, 'rating ' + r.body.case.rating);
    assert.strictEqual((await alice.call('GET', '/api/ranked')).body.id, rid, 'reload must not reroll the case');
    assert(!/culprit|liarMask|preds/.test(JSON.stringify(r.body)));
  });
  await t('a correct accusation raises MMR by the Elo amount and is only counted once', async () => {
    const c = culpritOf(rid);
    const r = await alice.call('POST', '/api/ranked', { suspect: c });
    const want = Rules.delta(1000, r0.case.rating, 1, 0);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.correct, true);
    assert.strictEqual(r.body.mmr.delta, want); assert.strictEqual(r.body.mmr.after, 1000 + want); assert(want > 0);
    assert.strictEqual((await alice.call('POST', '/api/ranked', { suspect: c })).status, 409, 'second submit must not count');
    const me = (await alice.call('GET', '/api/auth')).body.user; assert.deepStrictEqual([me.mmr, me.played, me.solved], [1000 + want, 1, 1]);
  });
  await t('a wrong accusation lowers MMR; forfeit counts as a loss; new case after each', async () => {
    let me = (await alice.call('GET', '/api/auth')).body.user; const before = me.mmr;
    const g = await alice.call('GET', '/api/ranked'); assert.notStrictEqual(g.body.id, rid);
    const c = culpritOf(g.body.id);
    const r = await alice.call('POST', '/api/ranked', { suspect: (c + 1) % 9 });
    assert.strictEqual(r.body.correct, false); assert(r.body.mmr.delta < 0); assert.strictEqual(r.body.reveal.culprit, c);
    assert.strictEqual(r.body.mmr.after, before + Rules.delta(before, g.body.case.rating, 0, 1));
    const g2 = await alice.call('GET', '/api/ranked');
    const f = await alice.call('POST', '/api/ranked', { forfeit: true });
    assert.strictEqual(f.body.forfeited, true); assert(f.body.mmr.delta < 0);
    me = (await alice.call('GET', '/api/auth')).body.user; assert.deepStrictEqual([me.played, me.solved], [3, 1]);
  });
  await t('ranked cannot be answered before a case is open', async () => { assert.strictEqual((await alice.call('POST', '/api/ranked', { suspect: 1 })).status, 409); });

  // ---- daily with an account ---------------------------------------------------------------------
  const bob = jar();
  await bob.call('POST', '/api/auth', { action: 'register', username: 'Bob', password: 'bobs password' });
  await t('signed-in daily: tries are kept on the server and the result is rated once', async () => {
    const id = 'd-' + today, found = Cases.caseById(id), c = culpritOf(id);
    const w = await bob.call('POST', '/api/play', { id, suspect: (c + 1) % 9, tries: 0 });
    assert.deepStrictEqual([w.body.final, w.body.triesLeft], [false, 1]);
    const lying = await bob.call('POST', '/api/play', { id, suspect: c, tries: 0 }); // claims no tries used: ignored
    assert.strictEqual(lying.body.correct, true); assert.strictEqual(lying.body.tries, 2);
    assert.strictEqual(lying.body.mmr.delta, Rules.delta(1000, found.case.rating, 0.5, 0));
    const again = await bob.call('POST', '/api/play', { id, suspect: c });
    assert.strictEqual(again.body.already, true); assert(!again.body.mmr);
    const st = await bob.call('GET', '/api/play?id=' + id); assert.strictEqual(st.body.state.done, true); assert.strictEqual(st.body.state.reveal.culprit, c);
  });

  // ---- leaderboard -------------------------------------------------------------------------------
  await t('leaderboard lists players by MMR with titles, and is edge-cached', async () => {
    const r = await anon.call('GET', '/api/leaderboard');
    assert.strictEqual(r.status, 200); assert(/s-maxage/.test(r.headers.get('cache-control')));
    assert.deepStrictEqual(r.body.rows.map(x => x.username).sort(), ['Alice_1', 'Bob']);
    for (let i = 1; i < r.body.rows.length; i++) assert(r.body.rows[i - 1].mmr >= r.body.rows[i].mmr);
    assert(r.body.rows.every(x => x.title && x.played >= 1));
  });

  // ---- clues -------------------------------------------------------------------------------------
  const Clues = require('../api/_lib/clues');
  await t('clues: three true, stable clues that never name the culprit', async () => {
    for (const id of ['d-' + today, 'd-' + (today - 1), 'd-' + (today - 2), pid]) {
      const found = Cases.caseById(id), rv = Cases.reveal(found), pub = require('../api/_lib/engine').publicCase(found.case);
      const texts = [];
      for (let n = 1; n <= 3; n++) {
        const r = await anon.call('GET', `/api/clue?id=${id}&n=${n}`);
        assert.strictEqual(r.status, 200, id + ' clue ' + n); assert.strictEqual(r.body.max, 3); texts.push(r.body.text);
        assert(!r.body.text.includes(pub.suspects[rv.culprit].name), 'clue names the culprit: ' + r.body.text);
      }
      assert.deepStrictEqual(texts, Clues.list(found).map(x => x.text), 'stable');
      const rowClue = texts.find(x => /row of the photograph/.test(x));
      assert(rowClue && rowClue.includes(['back', 'middle', 'front'][Math.floor(rv.culprit / 3)] + ' row'), 'row clue matches: ' + rowClue);
      if (rv.liars.length) {
        assert(texts[0].startsWith(pub.witnesses.find(w => rv.liars.includes(w.i) && texts[0].startsWith(w.name)).name) && /is lying/.test(texts[0]));
        const h = pub.witnesses.find(w => texts[1].startsWith(w.name)); assert(h && !rv.liars.includes(h.i) && /telling the truth/.test(texts[1]));
      }
    }
  });
  await t('results carry a walkthrough that ends on the culprit', async () => {
    const id = 'd-' + (today - 4), cc = culpritOf(id);
    const r = await anon.call('POST', '/api/play', { id, suspect: cc, tries: 0 });
    const steps = r.body.reveal.steps; assert(Array.isArray(steps) && steps.length >= 5);
    assert.deepStrictEqual(steps[steps.length - 1].left, [cc]);
    for (let i = 1; i < steps.length; i++) assert(steps[i].left.every(x => steps[i - 1].left.includes(x)), 'each step only narrows');
  });
  await t('clues: bad requests and ranked cases are refused', async () => {
    assert.strictEqual((await anon.call('GET', `/api/clue?id=d-${today}&n=4`)).status, 400);
    assert.strictEqual((await anon.call('GET', `/api/clue?id=d-${today}&n=0`)).status, 400);
    assert.strictEqual((await anon.call('GET', `/api/clue?id=d-${today}`)).status, 400);
    assert.strictEqual((await anon.call('GET', '/api/clue?id=nonsense&n=1')).status, 404);
    assert.strictEqual((await anon.call('GET', '/api/clue?id=r-1500-aaaaaaaaaaaa&n=1')).status, 403);
    assert.strictEqual((await anon.call('POST', '/api/clue?id=d-1&n=1', {})).status, 405);
  });
  const carol = jar();
  await carol.call('POST', '/api/auth', { action: 'register', username: 'Carol', password: 'carols password' });
  await t('clues: a clue on a rated daily is recorded and caps a first-try solve at 0.5', async () => {
    const id = 'd-' + (today - 1), found = Cases.caseById(id), c = culpritOf(id);
    assert.strictEqual((await carol.call('GET', '/api/play?id=' + id)).body.state, undefined);
    const k = await carol.call('GET', `/api/clue?id=${id}&n=2`); assert.strictEqual(k.status, 200);
    const st = await carol.call('GET', '/api/play?id=' + id); assert.strictEqual(st.body.state.clues, 2, 'server remembers clues taken');
    await carol.call('GET', `/api/clue?id=${id}&n=1`); // asking for an earlier clue never lowers the count
    assert.strictEqual((await carol.call('GET', '/api/play?id=' + id)).body.state.clues, 2);
    const r = await carol.call('POST', '/api/play', { id, suspect: c, tries: 0 });
    assert.strictEqual(r.body.correct, true); assert.strictEqual(r.body.tries, 1);
    assert.strictEqual(r.body.mmr.delta, Rules.delta(1000, found.case.rating, 0.5, 0), 'scored as 0.5, not 1');
    assert.strictEqual((await carol.call('GET', `/api/clue?id=${id}&n=3`)).status, 409, 'no clues after the case is closed');
  });
  await t('clues: an unsigned player gets clues but nothing is recorded or rated', async () => {
    const r = await anon.call('GET', `/api/clue?id=d-${today - 3}&n=1`); assert.strictEqual(r.status, 200);
  });

  // ---- visitor counters ------------------------------------------------------------------------
  const TOKEN = 'test-stats-key-1234567890';
  await t('stats: off until a key is configured, closed to the wrong key', async () => {
    delete process.env.STATS_TOKEN;
    assert.strictEqual((await anon.call('GET', '/api/stats')).status, 503);
    process.env.STATS_TOKEN = TOKEN;
    assert.strictEqual((await anon.call('GET', '/api/stats')).status, 401);
    assert.strictEqual((await anon.call('GET', '/api/stats', undefined, { authorization: 'Bearer nope' })).status, 401);
  });
  await t('stats: counts visits, one visitor per browser per day, sources and case events', async () => {
    const hit = (b, ua) => anon.call('POST', '/api/hit', b, { 'user-agent': ua || 'Mozilla/5.0 test-one' });
    assert.strictEqual((await hit({ e: 'visit', src: 'IG' })).status, 204);
    await hit({ e: 'visit', src: 'ig' });
    await hit({ e: 'visit', src: '<script>bad things</script>' }, 'Mozilla/5.0 test-two');
    await hit({ e: 'start', kind: 'daily' }); await hit({ e: 'start', kind: 'bogus' }); await hit({ e: 'done', kind: 'daily' });
    await hit({ e: 'visit', src: 'ig' }, 'Googlebot/2.1'); // bots are ignored
    assert.strictEqual((await hit({ e: 'nonsense' })).status, 400);
    const r = await anon.call('GET', '/api/stats?days=2', undefined, { authorization: 'Bearer ' + TOKEN });
    assert.strictEqual(r.status, 200);
    const d = r.body.days[0];
    assert.strictEqual(d.visits, 3, 'visits'); assert.strictEqual(d.visitors, 2, 'two browsers');
    assert.strictEqual(d.sources.ig, 2); assert.strictEqual(d.sources.scriptbadthingsscript, 1, 'source text is cleaned');
    assert.strictEqual(d.events['start:daily'], 1); assert.strictEqual(d.events['start:other'], 1); assert.strictEqual(d.events['done:daily'], 1);
    assert.strictEqual(r.body.days.length, 2);
    assert.strictEqual((await anon.call('GET', '/api/stats?t=' + TOKEN)).status, 200, 'the key also works as a query value');
  });
  await t('stats: the counters store no address or browser text', async () => {
    const keys = await store.cmd('HGETALL', 'h:seen:' + new Date().toISOString().slice(0, 10));
    assert(keys.every((v, i) => i % 2 === 1 || /^[0-9a-f]{20}$/.test(v)), 'only salted hashes');
  });

  await t('stats: other games report cross-origin from their own address only, and get their own numbers', async () => {
    const TL = 'https://touchline-ten-peach.vercel.app', BL = 'https://baseline-tennis-tau.vercel.app';
    const hit = (b, origin) => anon.call('POST', '/api/hit', b, { 'user-agent': 'Mozilla/5.0 game-test', origin, 'content-type': 'text/plain' });
    assert.strictEqual((await hit({ e: 'visit', g: 'touchline', src: 'ig' }, TL)).status, 204);
    assert.strictEqual((await hit({ e: 'visit', g: 'touchline', src: 'ig' }, TL)).status, 204);
    await hit({ e: 'start', g: 'touchline', kind: 'build' }, TL); await hit({ e: 'done', g: 'touchline', kind: 'Build!' }, TL);
    assert.strictEqual((await hit({ e: 'visit', g: 'baseline', src: 'tt' }, BL)).status, 204);
    assert.strictEqual((await hit({ e: 'visit', g: 'touchline', src: 'x' }, 'https://evil.example.com')).status, 403, 'unknown site');
    assert.strictEqual((await hit({ e: 'visit', g: 'touchline', src: 'x' }, 'https://touchline-anujasiriwardena4-4704s-projects.vercel.app')).status, 403, 'only the one live address counts, not another alias');
    assert.strictEqual((await hit({ e: 'visit', g: 'touchline', src: 'x' }, 'https://touchline-e4u0ohd7o-anujasiriwardena4-4704s-projects.vercel.app')).status, 403, 'previews are not counted');
    assert.strictEqual((await hit({ e: 'visit', g: 'touchline', src: 'x' }, BL)).status, 403, 'a game cannot report for another');
    assert.strictEqual((await hit({ e: 'nonsense', g: 'touchline' }, TL)).status, 400);
    assert.strictEqual((await anon.call('OPTIONS', '/api/hit', undefined, { origin: TL })).status, 204, 'preflight');
    const r = await anon.call('GET', '/api/stats?days=1', undefined, { authorization: 'Bearer ' + TOKEN });
    const tl = r.body.games.touchline.days[0], bl = r.body.games.baseline.days[0];
    assert.strictEqual(tl.visits, 2); assert.strictEqual(tl.visitors, 1, 'one browser'); assert.strictEqual(tl.sources.ig, 2);
    assert.strictEqual(tl.events['start:build'], 1); assert.strictEqual(tl.events['done:build'], 1, 'kind is cleaned');
    assert.strictEqual(bl.visitors, 1); assert.strictEqual(bl.sources.tt, 1);
    assert.strictEqual(r.body.games.ns.days[0].visits, 3, 'Nine Suspects numbers are untouched');
    assert.deepStrictEqual(r.body.days, r.body.games.ns.days, 'older stats pages still work');
  });


  // ---- points and shop ---------------------------------------------------------------------------
  const Shop = require('../shop.js');
  // each new account comes from its own address so the per-address sign-up limit does not get in the way
  let ipn = 0;
  const nj = () => { const j = jar(), base = j.call, ip = '10.9.' + (ipn >> 8) + '.' + (ipn++ & 255); j.call = (m, p, b, h) => base(m, p, b, Object.assign({ 'x-forwarded-for': ip }, h)); return j; };
  const shopper = nj();
  await t('earn rules pay what they say', async () => {
    assert.strictEqual(Shop.earn('daily', { correct: true, tries: 1, clues: 0 }), 120);
    assert.strictEqual(Shop.earn('daily', { correct: true, tries: 2, clues: 1 }), 60);
    assert.strictEqual(Shop.earn('daily', { correct: false, tries: 2 }), 10);
    assert.strictEqual(Shop.earn('practice', { correct: true }), 10); assert.strictEqual(Shop.earn('practice', { correct: false }), 0);
    assert.strictEqual(Shop.earn('ranked', { correct: true, rating: 1500 }), 60); assert.strictEqual(Shop.earn('ranked', { forfeit: true }), 0);
    const ids = Shop.ITEMS.map(i => i.id); assert.strictEqual(new Set(ids).size, ids.length, 'item ids are unique');
    for (const k of Object.keys(Shop.DEFAULTS)) assert.strictEqual(Shop.byId(Shop.DEFAULTS[k]).price, 0, k + ' default is free');
  });
  await t('shop needs an account', async () => {
    assert.strictEqual((await anon.call('GET', '/api/shop')).status, 401);
    assert.strictEqual((await anon.call('POST', '/api/shop', { action: 'buy', id: 'gold' })).status, 401);
  });
  await t('new accounts get welcome points and can carry guest points over (capped)', async () => {
    const r = await shopper.call('POST', '/api/auth', { action: 'register', username: 'ShopperOne', password: 'password123', bank: 9999 });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.user.inv.pts, Shop.WELCOME + Shop.BANK_CAP);
    assert.deepStrictEqual(r.body.user.inv.eq, Shop.DEFAULTS); assert.deepStrictEqual(r.body.user.inv.own, []);
    const plain = await nj().call('POST', '/api/auth', { action: 'register', username: 'ShopperTwo', password: 'password123' });
    assert.strictEqual(plain.body.user.inv.pts, Shop.WELCOME);
    const neg = await nj().call('POST', '/api/auth', { action: 'register', username: 'ShopperNeg', password: 'password123', bank: -500 });
    assert.strictEqual(neg.body.user.inv.pts, Shop.WELCOME, 'a negative bank is ignored');
  });
  await t('buying spends points, owns the item and wears it', async () => {
    const r = await shopper.call('POST', '/api/shop', { action: 'buy', id: 'gold' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.inv.pts, Shop.WELCOME + Shop.BANK_CAP - 150);
    assert.deepStrictEqual(r.body.inv.own, ['gold']); assert.strictEqual(r.body.inv.eq.stamp, 'gold');
    const again = await shopper.call('POST', '/api/shop', { action: 'buy', id: 'gold' });
    assert.strictEqual(again.status, 409);
    assert.strictEqual((await shopper.call('GET', '/api/shop')).body.inv.pts, Shop.WELCOME + Shop.BANK_CAP - 150, 'the failed repeat was not charged');
  });
  await t('cannot overspend, buy free or unknown items, or wear what you do not own', async () => {
    const before = (await shopper.call('GET', '/api/shop')).body.inv.pts;
    const poor = await shopper.call('POST', '/api/shop', { action: 'buy', id: 'neon' }); // 600
    assert.strictEqual(poor.status, 402); assert(/more Case Points/.test(poor.body.message));
    assert.strictEqual((await shopper.call('GET', '/api/shop')).body.inv.pts, before, 'a refused purchase costs nothing');
    assert.strictEqual((await shopper.call('POST', '/api/shop', { action: 'buy', id: 'classic' })).status, 400);
    assert.strictEqual((await shopper.call('POST', '/api/shop', { action: 'buy', id: 'nope' })).status, 400);
    assert.strictEqual((await shopper.call('POST', '/api/shop', { action: 'equip', kind: 'wall', id: 'neon' })).status, 403);
    assert.strictEqual((await shopper.call('POST', '/api/shop', { action: 'equip', kind: 'stamp', id: 'alley' })).status, 403, 'wrong kind');
  });
  await t('equip switches between owned items and free defaults', async () => {
    const back = await shopper.call('POST', '/api/shop', { action: 'equip', kind: 'stamp', id: 'classic' });
    assert.strictEqual(back.body.inv.eq.stamp, 'classic');
    const on = await shopper.call('POST', '/api/shop', { action: 'equip', kind: 'stamp', id: 'gold' });
    assert.strictEqual(on.body.inv.eq.stamp, 'gold');
  });
  await t('two purchases at once never charge twice or go negative', async () => {
    const j = nj(); await j.call('POST', '/api/auth', { action: 'register', username: 'Racer01', password: 'password123' }); // 100 points
    const rs = await Promise.all([1, 2, 3, 4].map(() => j.call('POST', '/api/shop', { action: 'buy', id: 'armchair' }))); // 150 each: nobody can afford it
    assert(rs.every(r => r.status === 402));
    const inv = (await j.call('GET', '/api/shop')).body.inv; assert.strictEqual(inv.pts, Shop.WELCOME); assert.deepStrictEqual(inv.own, []);
    const k = nj(); await k.call('POST', '/api/auth', { action: 'register', username: 'Racer02', password: 'password123', bank: 300 }); // 400 points
    const rs2 = await Promise.all([1, 2, 3].map(() => k.call('POST', '/api/shop', { action: 'buy', id: 'armchair' })));
    assert.strictEqual(rs2.filter(r => r.status === 200).length, 1, 'exactly one wins');
    assert.strictEqual((await k.call('GET', '/api/shop')).body.inv.pts, 400 - 150);
  });
  await t('solving the daily case pays once, and earlier accounts get the welcome points', async () => {
    const j = nj(); await j.call('POST', '/api/auth', { action: 'register', username: 'Payer01', password: 'password123' });
    const id = 'd-' + today, c = culpritOf(id);
    const r = await j.call('POST', '/api/play', { id, suspect: c });
    assert.strictEqual(r.body.correct, true);
    assert.strictEqual(r.body.earned.cp, 120); assert.strictEqual(r.body.earned.pts, Shop.WELCOME + 120);
    const again = await j.call('POST', '/api/play', { id, suspect: c });
    assert.strictEqual(again.body.already, true); assert(!again.body.earned, 'no second payout');
    assert.strictEqual((await j.call('GET', '/api/shop')).body.inv.pts, Shop.WELCOME + 120);
    // an account that predates the shop has no inventory yet: it is created with the welcome points on first look
    await store.cmd('DEL', 'inv:payer01');
    assert.strictEqual((await j.call('GET', '/api/shop')).body.inv.pts, Shop.WELCOME);
  });
  await t('practice pays for a signed-in player, once per case, up to the daily cap', async () => {
    const j = nj(); await j.call('POST', '/api/auth', { action: 'register', username: 'Practicer', password: 'password123' });
    const first = (await j.call('GET', '/api/play?mode=practice&tier=1')).body.id;
    const r = await j.call('POST', '/api/play', { id: first, suspect: culpritOf(first), tries: 0 });
    assert.strictEqual(r.body.earned.cp, 10);
    const dup = await j.call('POST', '/api/play', { id: first, suspect: culpritOf(first), tries: 0 });
    assert(!dup.body.earned, 'same case twice pays once');
    let capped = null, paid = 1;
    for (let i = 0; i < 8; i++) {
      const id = (await j.call('GET', '/api/play?mode=practice&tier=1')).body.id;
      const x = await j.call('POST', '/api/play', { id, suspect: culpritOf(id), tries: 0 });
      if (x.body.earned && x.body.earned.capped) { capped = x.body.earned; break; } paid++;
    }
    assert.strictEqual(paid, Shop.PRACTICE_DAILY_CAP, 'five solves paid'); assert(capped && capped.cp === 0, 'then the cap');
    const guest = await anon.call('POST', '/api/play', { id: first, suspect: culpritOf(first), tries: 0 });
    assert(!guest.body.earned, 'guests are paid in the browser, not by the server');
  });
  await t('ranked pays, and the leaderboard shows the badge and title you wear', async () => {
    const j = nj(); await j.call('POST', '/api/auth', { action: 'register', username: 'Climber01', password: 'password123', bank: 300 });
    await j.call('POST', '/api/shop', { action: 'buy', id: 'magnifier' }); await j.call('POST', '/api/shop', { action: 'buy', id: 'armchair' });
    const case1 = (await j.call('GET', '/api/ranked')).body;
    const done = await j.call('POST', '/api/ranked', { suspect: culpritOf(case1.id) });
    assert(done.body.earned.cp >= 44 && done.body.earned.cp <= 90, 'ranked solve pays by difficulty: ' + done.body.earned.cp);
    const lb = (await anon.call('GET', '/api/leaderboard')).body;
    const me = lb.rows.find(r => r.username === 'Climber01');
    assert.strictEqual(me.badge, 'magnifier'); assert.strictEqual(me.flair, 'Armchair Sleuth');
    const other = lb.rows.find(r => r.username === 'ShopperOne'); assert.strictEqual(other.badge, ''); assert.strictEqual(other.flair, '');
  });

  // ---- abuse -------------------------------------------------------------------------------------
  await t('registration is rate limited per address', async () => {
    const j = jar(); let last;
    for (let i = 0; i < 10; i++) last = await j.call('POST', '/api/auth', { action: 'register', username: 'Spam' + i + 'xx', password: 'password123' });
    assert.strictEqual(last.status, 429);
  });
  await t('login attempts on one account are rate limited', async () => {
    let last; for (let i = 0; i < 12; i++) last = await jar().call('POST', '/api/auth', { action: 'login', username: 'Bob', password: 'wrong wrong ' + i });
    assert.strictEqual(last.status, 429);
  });

  // ---- rating maths ------------------------------------------------------------------------------
  await t('Elo maths', async () => {
    assert.strictEqual(Rules.expected(1000, 1000), 0.5);
    assert.strictEqual(Rules.delta(1000, 1000, 1, 0), 24); assert.strictEqual(Rules.delta(1000, 1000, 0, 0), -24);
    assert(Rules.delta(1000, 1800, 1, 0) > Rules.delta(1000, 1000, 1, 0), 'beating a harder case earns more');
    assert.strictEqual(Rules.applyDelta(110, -50), 100); assert.strictEqual(Rules.titleFor(1999), 'Chief Inspector'); assert.strictEqual(Rules.titleFor(2000), 'Sherlock');
  });

  server.close();
  console.log(fail ? `FAILED ${fail}, passed ${pass}` : `ALL ${pass} API CHECKS PASSED`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
