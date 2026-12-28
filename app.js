/* Nine Suspects: the game screens. Cases and answers live on the server; this file only draws and records notes. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = $('#view'), dlg = $('#dlg'), dlgBody = $('#dlgBody');
  const TIERS = Rules.TIERS;
  const CLUE_MAX = 3, FREE_CLUES = 1;
  // Rewarded ads are optional. Until a publisher id is set in ads-config.js every clue is free.
  const Ads = window.NS_Ads || { enabled: () => false, rewarded: () => Promise.resolve('unavailable') };

  // ---- local storage (notes, finished cases, your record when signed out) ---------------------------------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const local = { cases: LS.get('ns:v2:cases', {}), stats: LS.get('ns:v2:stats', { played: 0, solved: 0, streak: 0, best: 0, last: 0, tries: { 1: 0, 2: 0, 0: 0 } }) };
  function saveLocal() {
    const ids = Object.keys(local.cases);
    if (ids.length > 80) ids.slice(0, ids.length - 80).forEach(k => delete local.cases[k]);
    LS.set('ns:v2:cases', local.cases); LS.set('ns:v2:stats', local.stats);
  }
  // Case Points: signed-in players have them on the server; guests keep a count here and can carry it into a new account.
  const cpLocal = LS.get('ns:v2:cp', { pts: 0 });
  const saveCp = () => LS.set('ns:v2:cp', cpLocal);
  const myInv = () => (S.me && S.me.inv) || { pts: cpLocal.pts, own: [], eq: Shop.DEFAULTS, guest: true };
  const points = () => myInv().pts;
  function applyLook() { const eq = myInv().eq, r = document.documentElement; r.dataset.wall = eq.wall; r.dataset.stamp = eq.stamp; }
  const Snd = n => { try { if (window.NS_Sound) window.NS_Sound.play(n); } catch (e) { /* sound is optional */ } };
  const shakeWall = () => { const w = $('.wall'); if (!w) return; w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); w.addEventListener('animationend', () => w.classList.remove('shake'), { once: true }); };
  const buzz = p => { try { if (navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(p); } catch (e) { /* not supported */ } };
  const blankRec = () => ({ out: [], marks: {}, picks: [], wrong: [], tries: 0, done: false, correct: false, reveal: null, mmr: null, clues: [] });

  // ---- server ----------------------------------------------------------------------------------------------
  async function api(path, body) {
    const opts = { credentials: 'same-origin', headers: { 'content-type': 'application/json' } };
    if (body !== undefined) { opts.method = 'POST'; opts.body = JSON.stringify(body); }
    let r, j = null;
    try { r = await fetch(path, opts); } catch (e) { const err = new Error('You seem to be offline. Check your connection and try again.'); err.status = 0; throw err; }
    try { j = await r.json(); } catch (e) { /* not json */ }
    if (!r.ok) { const err = new Error((j && j.message) || 'Something went wrong. Please try again.'); err.status = r.status; err.body = j; throw err; }
    return j;
  }
  const S = { me: null, ladder: false, cur: null, busy: false };
  async function refreshMe() {
    try { const j = await api('/api/auth'); S.me = j.user; S.ladder = j.ladder; } catch (e) { /* keep what we had */ }
    drawAccount();
  }

  // ---- small helpers ---------------------------------------------------------------------------------------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg;
    try { t.hidePopover(); } catch (e) { /* not open, or no popover support */ }
    t.hidden = false;
    try { t.showPopover(); } catch (e) { /* older browsers show it as a plain fixed element */ }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; try { t.hidePopover(); } catch (e) { /* already closed */ } }, 3600);
    $('#sr').textContent = msg;
  }
  const ordinal = n => ['', 'first', 'second', 'third'][n] || n + 'th';
  const HAT = { none: 'no hat', cap: 'flat cap', tophat: 'top hat', beanie: 'beanie' };
  const HOLD = { nothing: 'empty hands', umbrella: 'umbrella', briefcase: 'briefcase', flower: 'flower' };
  const traits = s => [s.coat + ' coat', s.hair + ' hair', HAT[s.hat], s.glasses === 'yes' ? 'glasses' : 'no glasses', HOLD[s.hold]];
  const today = () => Rules.dayNumber(new Date());
  const initials = n => n.split(' ').map(p => p[0]).join('').slice(0, 2);
  const AVATARS = ['#2f6db5', '#2f8a5b', '#7a4fa3', '#c0392b', '#b8860b', '#2a8c8c', '#a2509a', '#6b7280'];
  function kicker(cur) {
    if (cur.kind === 'tutorial') return 'Practice \u00b7 your first case';
    if (cur.kind === 'daily') return `Case #${cur.number} \u00b7 Daily`;
    if (cur.kind === 'ranked') return 'Ranked \u00b7 one accusation';
    const t = TIERS[Number((cur.id.match(/^p-(\d)/) || [0, 2])[1]) - 1];
    return `Practice \u00b7 ${t ? t.name : 'case'} tier`;
  }

  // ---- header ----------------------------------------------------------------------------------------------
  function drawAccount() {
    const b = $('#btnAcct');
    if (S.me) { const bd = S.me.inv && S.me.inv.eq.badge !== Shop.DEFAULTS.badge ? Shop.badgeSvg(S.me.inv.eq.badge, 16) : ''; b.innerHTML = `${bd}<span class="acct-name">${esc(S.me.username)}</span><span class="acct-mmr">${S.me.mmr}</span>`; b.setAttribute('aria-label', `Your account: ${S.me.username}, rating ${S.me.mmr}`); }
    else { b.textContent = 'Sign in'; b.setAttribute('aria-label', 'Sign in or create an account'); }
    const pill = $('#cpPill'); if (pill) { pill.textContent = points(); pill.hidden = !points(); }
    applyLook();
    if (route.name === 'home') drawHome();
  }

  // ---- routing ---------------------------------------------------------------------------------------------
  const route = { name: 'home' };
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    if (h === 'ranked') return { name: 'ranked' };
    if (h === 'learn') return { name: 'learn' };
    const m = h.match(/^c\/([a-z0-9-]+)$/);
    return m ? { name: 'case', id: m[1] } : { name: 'home' };
  }
  function go(h) { if (location.hash === h) onRoute(); else location.hash = h; }
  async function onRoute() {
    const r = parseHash();
    Object.assign(route, { name: r.name, id: r.id });
    window.scrollTo(0, 0);
    if (r.name === 'home') { S.cur = null; drawHome(); return; }
    if (r.name === 'learn') { startTutorial(); return; }
    view.innerHTML = '<p class="loading" role="status">Opening the case file\u2026</p>';
    try {
      if (r.name === 'ranked') {
        if (!S.me) { go('#/'); openAuth('login', 'Sign in to play ranked.'); return; }
        const d = await api('/api/ranked');
        S.me = Object.assign({ username: S.me.username, inv: S.me.inv }, d.ladder);
        drawAccount(); startCase(d);
      } else {
        startCase(await api('/api/play?id=' + encodeURIComponent(r.id)));
      }
    } catch (e) {
      if (e.status === 401) { S.me = null; drawAccount(); go('#/'); openAuth('login', 'Your session ended. Sign in again.'); return; }
      view.innerHTML = `<div class="card"><h2>Case not available</h2><p>${esc(e.status === 404 ? 'That case does not exist.' : e.message)}</p><button class="btn primary" data-act="home">Back to the menu</button></div>`;
    }
  }

  // ---- home ------------------------------------------------------------------------------------------------
  let clock;
  function untilMidnight() {
    const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
    const p = x => String(Math.floor(x)).padStart(2, '0');
    return `${p(m / 3600000)}:${p((m / 60000) % 60)}:${p((m / 1000) % 60)}`;
  }
  function recOf(id) { return local.cases[id]; }
  function liveStreak(n) { const st = local.stats; return st.last >= n - 1 ? st.streak : 0; }
  function drawHome() {
    clearInterval(clock);
    if (route.name !== 'home') return;
    const n = today(), id = 'd-' + n, rec = recOf(id);
    const dailyState = rec && rec.done ? (rec.correct ? `Solved on try ${rec.tries}` : 'Not solved') : rec && rec.tries ? `${rec.tries} wrong so far` : 'Not started';
    const past = [];
    for (let k = 1; k <= 14 && n - k >= 1; k++) {
      const r = recOf('d-' + (n - k));
      past.push(`<button class="past-btn ${r && r.done ? (r.correct ? 'won' : 'lost') : ''}" data-act="open" data-id="d-${n - k}"><span class="n">#${n - k}</span><span class="s">${r && r.done ? (r.correct ? 'Solved' : 'Missed') : 'Play'}</span></button>`);
    }
    let ladder;
    if (S.me) {
      const nt = Rules.nextTitle(S.me.mmr);
      const pct = Math.max(0, Math.min(100, Math.round((S.me.mmr / Rules.SHERLOCK) * 100)));
      ladder = `<h2>Ranked ladder</h2>
        <p class="big-mmr"><span>${S.me.mmr}</span> <small>${esc(S.me.title)}${S.me.rank ? ` \u00b7 rank ${S.me.rank}` : ''}</small></p>
        <div class="bar-track" role="img" aria-label="${S.me.mmr} of ${Rules.SHERLOCK} rating to reach Sherlock"><i style="width:${pct}%"></i></div>
        <p class="muted">${nt ? `${nt.min - S.me.mmr} to ${esc(nt.name)}.` : 'You have reached the top rung.'} One accusation per case, and the case is picked near your rating.</p>
        <button class="btn primary" data-act="ranked">Play ranked</button>`;
    } else if (S.ladder) {
      ladder = `<h2>Ranked ladder</h2><p>Sign in to get a rating, climb from 1000 to Sherlock (2000) and join the live leaderboard.</p><button class="btn primary" data-act="auth">Sign in or create an account</button>`;
    } else {
      ladder = `<h2>Ranked ladder</h2><p class="muted">The ladder and leaderboard are opening soon. Daily and practice cases work now.</p>`;
    }
    view.innerHTML = `
      <section class="home">
        <p class="lede">Nine suspects stand in a photograph. Witnesses tell you what they saw, but some of them are lying. Work out who did it.</p>
        ${!LS.get('ns:v2:learned', false) && !Object.keys(local.cases).length ? `<article class="card learn"><h2>New here?</h2><p>Solve a one-minute practice case that shows you how it works.</p><button class="btn primary big" data-act="learn">Start the tutorial</button></article>` : ''}
        <article class="card daily">
          <p class="kicker">Today \u00b7 Case #${n}</p>
          <h2>The daily case</h2>
          <p>Same case for everyone, two accusations. ${S.me ? 'Your result is rated.' : 'Sign in to have it rated.'}</p>
          <p class="state">${esc(dailyState)}${liveStreak(n) > 1 ? ` <span class="streak" title="Daily cases solved on consecutive days">\ud83d\udd25 ${liveStreak(n)} day streak</span>` : ''}</p>
          <button class="btn primary big" data-act="open" data-id="${id}">${rec && rec.done ? 'Review the case' : rec && rec.tries ? 'Continue the case' : 'Open the case file'}</button>
          <p class="muted next">Next case in <span id="clock">${untilMidnight()}</span></p>
        </article>
        <article class="card ladder">${ladder}</article>
        <article class="card shopcard"><h2>Case Points</h2><p class="big-mmr"><span>${points()}</span> <small>to spend</small></p>
          <p class="muted">Solve cases to earn points. Spend them on wall themes, stamps, badges and titles. They never change a case or your rating.</p>
          <button class="btn primary" data-act="shop">Open the shop</button></article>
        <section class="card practice">
          <h2>Practice</h2>
          <p class="muted">Unrated cases. Pick how hard you want it.</p>
          <div class="tiers">${TIERS.map(t => `<button class="tier" data-act="practice" data-tier="${t.key}"><b>${esc(t.name)}</b><span>${t.target}</span></button>`).join('')}</div>
        </section>
        ${past.length ? `<section class="card"><h2>Earlier daily cases</h2><div class="past-grid">${past.join('')}</div></section>` : ''}
      </section>`;
    clock = setInterval(() => { const c = $('#clock'); if (c) { c.textContent = untilMidnight(); if (c.textContent.startsWith('00:00:0')) drawHome(); } else clearInterval(clock); }, 1000);
  }

  // ---- the case file ---------------------------------------------------------------------------------------
  // ---- the first-time tutorial: one fixed, all-truthful case with coach notes, answered locally ---------------------
  function startTutorial() {
    const T = window.NS_TUTORIAL;
    if (!T) { go('#/'); return; }
    const rec = blankRec(); local.cases.tutorial = rec;
    hit('start', { kind: 'tutorial' });
    S.cur = { id: 'tutorial', kind: 'tutorial', number: null, max: 99, data: T.case, rec, selected: null, doubtCap: 0, coachStarted: false };
    drawCase();
  }
  function coachStep(c) {
    const rec = c.rec, T = window.NS_TUTORIAL, left = 9 - rec.out.length;
    if (!c.coachStarted) return { text: 'Welcome, detective. One of these nine people took the chronometer. In this first case every witness tells the truth.', btn: 'Start' };
    if (!Object.keys(rec.marks).length) return { text: 'Read a statement. If you believe it, tap Trust. If you think it is false, tap Doubt. These marks are just your notes.' };
    if (!rec.out.length) return { text: 'Now use one. "Wasn\u2019t wearing glasses" rules out anyone with glasses. Tap a suspect with glasses, then Cross off.' };
    if (rec.out.includes(T.reveal.culprit)) return { text: 'Careful, you have crossed off the culprit. Select them and tap Put back, then read the statements again.', warn: true };
    if (left > 1) return { text: `${left} suspects are still standing. "Front row" and "left side" cut it down fast. Keep crossing people off.` };
    return { text: 'One suspect is left. Select them and press Accuse.' };
  }
  function coachHtml(c) {
    if (c.kind !== 'tutorial' || c.rec.done) return '';
    const st = coachStep(c);
    return `<aside class="coach ${st.warn ? 'warn' : ''}" role="status"><p>${esc(st.text)}</p>${st.btn ? `<button class="btn primary" type="button" data-act="coachgo">${esc(st.btn)}</button>` : ''}</aside>`;
  }
  function tutorialResult(i) {
    const T = window.NS_TUTORIAL, c = S.cur, right = i === T.reveal.culprit;
    return right ? { correct: true, final: true, tries: c.rec.tries + 1, reveal: T.reveal } : { correct: false, final: false, tries: c.rec.tries + 1 };
  }

  function startCase(d) {
    hit('start', { kind: d.kind });
    const rec = local.cases[d.id] || (local.cases[d.id] = blankRec());
    if (d.state) { // signed in: the server's count of tries wins
      rec.tries = d.state.tries; rec.picks = d.state.picks || rec.picks; rec.done = d.state.done; rec.correct = d.state.correct;
      if (d.state.reveal) rec.reveal = d.state.reveal;
      rec.wrong = rec.picks.filter((p, i) => !(rec.done && rec.correct && i === rec.picks.length - 1));
    }
    rec.rating = d.case.rating; rec.title = d.case.title;
    if (!Array.isArray(rec.clues)) rec.clues = [];
    S.cur = { id: d.id, kind: d.kind, number: d.number, max: d.maxTries, data: d.case, rec, selected: null, doubtCap: d.case.liars };
    saveLocal();
    drawCase();
    if (d.state && !rec.done && d.state.clues > rec.clues.length) restoreClues(S.cur, d.state.clues);
  }
  function linkify(text, data) {
    const names = data.suspects.map(s => s.short).concat(data.witnesses.map(w => w.short));
    const re = new RegExp('\\b(' + names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'g');
    const sIdx = {}, wIdx = {};
    data.suspects.forEach(s => { sIdx[s.short] = s.i; }); data.witnesses.forEach(w => { wIdx[w.short] = w.i; });
    let out = '', last = 0, m;
    while ((m = re.exec(text))) {
      out += esc(text.slice(last, m.index));
      out += m[1] in sIdx ? `<button type="button" class="ref" data-act="ref" data-i="${sIdx[m[1]]}">${esc(m[1])}</button>` : `<button type="button" class="ref wref" data-act="wref" data-w="${wIdx[m[1]]}">${esc(m[1])}</button>`;
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }
  function drawCase() {
    const c = S.cur, d = c.data, rec = c.rec, done = rec.done, rv = rec.reveal;
    const liars = rv ? new Set(rv.liars) : new Set();
    const doubts = Object.keys(rec.marks).filter(w => rec.marks[w] === 'd').length;
    const slots = d.suspects.map(s => {
      const out = rec.out.includes(s.i), wrong = rec.wrong.includes(s.i), guilty = done && rv && rv.culprit === s.i, sel = c.selected === s.i;
      const cls = ['slot', out && 'is-out', out && c.justOut === s.i && 'just-out', wrong && 'is-wrong', guilty && 'is-culprit', sel && 'is-selected'].filter(Boolean).join(' ');
      return `<div class="${cls}" data-slot="${s.i}">
        <button class="pick" type="button" data-act="pick" data-i="${s.i}" aria-pressed="${sel}" aria-label="Suspect ${s.i + 1}, ${esc(s.name)}, ${esc(s.role)}. ${esc(traits(s).join(', '))}.${out ? ' Crossed off.' : ''}${wrong ? ' Cleared by a wrong accusation.' : ''}">${Figures.suspect(s)}<span class="plate">${s.i + 1}</span>${guilty ? '<span class="stamp guilty">Guilty</span>' : wrong ? '<span class="stamp alibi">Innocent</span>' : ''}</button>
        <span class="nm">${esc(s.short)}</span></div>`;
    }).join('');
    const sel = c.selected !== null ? d.suspects[c.selected] : null;
    const strip = sel
      ? `<div class="strip"><div class="strip-main"><b>${sel.i + 1}. ${esc(sel.name)}</b><span class="role">${esc(sel.role)}</span><p class="note">${esc(sel.note)}</p><p class="traits">${traits(sel).map(t => `<span>${esc(t)}</span>`).join('')}</p></div>
          ${done ? '' : `<button class="btn" type="button" data-act="cross" data-i="${sel.i}" aria-pressed="${rec.out.includes(sel.i)}">${rec.out.includes(sel.i) ? 'Put back' : 'Cross off'}</button>`}</div>`
      : `<div class="strip empty"><p>Tap a suspect to read their file. ${done ? '' : 'Cross people off as you rule them out.'}</p></div>`;
    const stmts = d.witnesses.map(w => {
      const mk = rec.marks[w.i] || '', lied = done && rv ? liars.has(w.i) : null;
      return `<li class="stmt ${mk === 't' ? 'trust' : mk === 'd' ? 'doubt' : ''} ${lied === true ? 'lied' : lied === false ? 'honest' : ''}" data-w="${w.i}">
        <div class="stmt-head"><span class="avatar" style="--av:${AVATARS[w.i % AVATARS.length]}" aria-hidden="true">${esc(initials(w.name))}</span>
          <div class="who"><b>${esc(w.name)}</b><span class="role">${esc(w.role)}</span></div>
          ${done ? `<span class="verdict ${lied ? 'bad' : 'good'}">${lied ? 'Lied' : 'Honest'}</span>` : `<div class="seg" role="group" aria-label="Your verdict on ${esc(w.short)}">
            <button type="button" data-act="mark" data-w="${w.i}" data-m="t" aria-pressed="${mk === 't'}">Trust</button><button type="button" data-act="mark" data-w="${w.i}" data-m="d" aria-pressed="${mk === 'd'}">Doubt</button></div>`}
        </div><blockquote>${linkify(w.text, d)}</blockquote></li>`;
    }).join('');
    const left = c.max - rec.tries;
    const nextN = rec.clues.length + 1;
    const cluePanel = rec.clues.length ? `<aside class="clues" aria-label="Clues you have taken"><h3>Clues</h3><ol>${rec.clues.map((t, i) => `<li><b>Clue ${i + 1}</b> ${linkify(t, d)}</li>`).join('')}</ol></aside>` : '';
    const clueBtn = c.kind === 'ranked' || c.kind === 'tutorial' || nextN > CLUE_MAX ? '' : `<button class="btn" type="button" data-act="clue">Clue ${nextN} of ${CLUE_MAX}${clueGated(nextN) ? ' (watch ad)' : ''}</button>`;
    let bar;
    if (done) {
      bar = `<p class="bar-msg">${rec.correct ? 'Case closed.' : 'The ' + esc(d.word) + ' got away.'}</p><div class="bar-btns"><button class="btn primary" data-act="results">See results</button></div>`;
    } else {
      bar = `<p class="bar-msg" id="feedback">${rec.tries ? `Not ${esc(d.suspects[rec.picks[rec.picks.length - 1]].short)}. ` : ''}${c.kind === 'tutorial' ? 'Wrong guesses cost nothing here.' : c.kind === 'ranked' ? 'You get one accusation. Make it count.' : left === 1 ? 'One accusation left.' : `${left} accusations.`}</p>
        <div class="bar-btns">${c.kind === 'ranked' ? '<button class="btn quiet" data-act="giveup">Give up</button>' : clueBtn}<button class="btn primary big" id="btnAccuse" data-act="accuse" ${sel && !rec.out.includes(sel.i) ? '' : 'disabled'}>${sel ? (rec.out.includes(sel.i) ? esc(sel.short) + ' is crossed off' : 'Accuse ' + esc(sel.short)) : 'Select a suspect'}</button></div>`;
    }
    view.innerHTML = `
      <section class="case" data-id="${esc(c.id)}">
        <div class="case-top"><button class="btn quiet back" data-act="home">\u2190 Menu</button><span class="chip" title="Estimated difficulty of this case"><b>${d.rating}</b> ${esc(d.tier)}</span></div>
        <p class="kicker">${esc(kicker(c))}</p>
        <h2 class="case-title">${esc(d.title)}</h2>
        ${coachHtml(c)}
        <article class="brief"><p>${esc(d.intro)}</p><p>${esc(d.photo)}</p>
          <p class="rule"><strong>${esc(d.rule)}</strong> Honest witnesses say true things. Liars say false things.</p></article>
        ${cluePanel}
        <div class="stage">
          <section class="witnesses" aria-labelledby="wHead">
            <div class="panel-head"><h3 id="wHead">Witness statements</h3>${d.liars && !done ? `<span class="count ${doubts > d.liars ? 'over' : ''}" title="How many witnesses you currently doubt">Doubting ${doubts} of ${d.liars}</span>` : ''}</div>
            <ol class="stmts">${stmts}</ol>
          </section>
          <section class="lineup-col" aria-label="The photograph">
            <div class="wall" id="wall">${slots}</div>${strip}
          </section>
        </div>
        <div class="actionbar">${bar}</div>
      </section>`;
  }

  // ---- actions ---------------------------------------------------------------------------------------------
  const save = () => { saveLocal(); };
  function pulse(sel) {
    const el = $(sel); if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  function pick(i) { const c = S.cur; c.selected = c.selected === i ? null : i; Snd('tap'); drawCase(); const b = $(`.pick[data-i="${i}"]`); if (b) b.focus({ preventScroll: true }); }
  function mark(w, m) { const r = S.cur.rec; buzz(6); Snd('mark'); r.marks[w] = r.marks[w] === m ? '' : m; if (!r.marks[w]) delete r.marks[w]; save(); drawCase(); const b = $(`[data-act="mark"][data-w="${w}"][data-m="${m}"]`); if (b) b.focus({ preventScroll: true }); }
  function cross(i) { const c = S.cur, r = c.rec; const k = r.out.indexOf(i); if (k >= 0) r.out.splice(k, 1); else { r.out.push(i); c.justOut = i; buzz(8); Snd('cross'); } save(); drawCase(); c.justOut = null; }

  function confirmAccuse() {
    const c = S.cur, s = c.data.suspects[c.selected];
    const left = c.max - c.rec.tries;
    dlgBody.innerHTML = `<h2>Accuse ${esc(s.name)}?</h2>
      <p>${esc(s.role.charAt(0).toUpperCase() + s.role.slice(1))}, suspect ${s.i + 1}.</p>
      <p>${c.kind === 'tutorial' ? 'Wrong guesses cost nothing in the tutorial.' : c.kind === 'ranked' ? 'This is your only accusation. A wrong one costs rating.' : left > 1 ? `You will have ${left - 1} accusation left if you are wrong.` : 'This is your last accusation.'}</p>
      <div class="dlg-actions"><button class="btn primary" data-act="doaccuse">Accuse ${esc(s.short)}</button><button class="btn" data-act="close">Keep thinking</button></div>`;
    openDlg();
  }
  async function doAccuse() {
    const c = S.cur;
    if (!c || S.busy || c.rec.done || c.selected === null) return;
    S.busy = true; Snd('accuse');
    const i = c.selected;
    try {
      const r = c.kind === 'tutorial' ? tutorialResult(i) : c.kind === 'ranked' ? await api('/api/ranked', { suspect: i }) : await api('/api/play', { id: c.id, suspect: i, tries: c.rec.tries });
      closeDlg(); applyResult(r, i);
    } catch (e) {
      closeDlg();
      if (e.status === 429 && e.body && e.body.error === 'too-fast') toast(`Read the statements first. You can accuse in ${Math.ceil((e.body.wait || 1000) / 1000)} seconds.`);
      else toast(e.message);
    } finally { S.busy = false; }
  }
  async function giveUp() {
    dlgBody.innerHTML = `<h2>Give up this case?</h2><p>It counts as a failed case and costs rating, then you can start a new one.</p>
      <div class="dlg-actions"><button class="btn primary" data-act="dogiveup">Give up</button><button class="btn" data-act="close">Keep thinking</button></div>`;
    openDlg();
  }
  async function doGiveUp() {
    if (S.busy) return; S.busy = true;
    try { const r = await api('/api/ranked', { forfeit: true }); closeDlg(); applyResult(r, null); } catch (e) { closeDlg(); toast(e.message); } finally { S.busy = false; }
  }
  function applyResult(r, i) {
    const c = S.cur, rec = c.rec;
    if (i !== null && !rec.picks.includes(i)) rec.picks.push(i);
    rec.tries = r.tries !== undefined ? r.tries : rec.tries + 1;
    if (!r.correct && i !== null) { if (!rec.wrong.includes(i)) rec.wrong.push(i); rec.out = rec.out.filter(x => x !== i); }
    if (r.final) {
      buzz(r.correct ? [18, 40, 28] : 70); hit('done', { kind: c.kind });
      if (c.kind === 'tutorial') LS.set('ns:v2:learned', true);
      rec.done = true; rec.correct = !!r.correct; rec.reveal = r.reveal; rec.mmr = r.mmr || null;
      if (r.ladder && S.me) S.me = Object.assign({ username: S.me.username, inv: S.me.inv }, r.ladder);
      if (r.mmr && S.me) { S.me.mmr = r.mmr.after; S.me.title = r.mmr.title; }
      if (r.rank && S.me) S.me.rank = r.rank;
      if (c.kind === 'daily') recordDaily(c, rec);
      if (c.kind !== 'tutorial') {
        if (r.earned && S.me) { rec.earned = { cp: r.earned.cp, capped: !!r.earned.capped }; if (S.me.inv) S.me.inv.pts = r.earned.pts; }
        else if (!S.me) {
          const cp = Shop.earn(c.kind, { correct: !!r.correct, tries: rec.tries, clues: rec.clues ? rec.clues.length : 0 });
          cpLocal.pts += cp; saveCp(); rec.earned = { cp, guest: true };
        }
      }
      c.selected = rec.reveal.culprit;
    } else { c.selected = null; }
    save(); drawAccount(); drawCase();
    if (r.final) {
      if (r.correct) { Snd('correct'); setTimeout(() => Snd('stamp'), 260); } else { Snd('wrong'); shakeWall(); setTimeout(() => Snd('lose'), 420); }
      const wait = navigator.webdriver || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1150;
      if (wait) setTimeout(() => { if (S.cur === c && c.rec.done) showResults(); }, wait); else showResults();
    } else { Snd('wrong'); shakeWall(); toast(`Not ${c.data.suspects[i].short}. They are cleared.`); }
  }
  function recordDaily(c, rec) {
    const st = local.stats;
    if (rec.counted) return;
    rec.counted = true;
    st.played++; st.tries[rec.correct ? rec.tries : 0] = (st.tries[rec.correct ? rec.tries : 0] || 0) + 1;
    if (rec.correct) { st.solved++; st.streak = st.last === c.number - 1 || st.last === c.number ? st.streak + 1 : 1; st.best = Math.max(st.best, st.streak); }
    else st.streak = 0;
    st.last = c.number;
  }

  // ---- clues -----------------------------------------------------------------------------------------------
  const clueGated = n => n > FREE_CLUES && Ads.enabled();
  const fetchClue = async (id, n) => (await api(`/api/clue?id=${encodeURIComponent(id)}&n=${n}`)).text;
  function askClue() {
    const c = S.cur;
    if (!c || S.busy || c.restoring || c.rec.done || c.kind === 'ranked') return;
    const n = c.rec.clues.length + 1;
    if (n > CLUE_MAX) return;
    const rated = c.kind === 'daily' && !!S.me;
    if (!rated && !clueGated(n)) { takeClue(); return; }
    dlgBody.innerHTML = `<h2>Clue ${n} of ${CLUE_MAX}</h2>
      ${rated ? '<p>This daily case is rated. If you use a clue, a solve counts as a second-try solve, so your rating gain is capped.</p>' : ''}
      ${clueGated(n) ? '<p>Watch a short ad to unlock this clue.</p>' : ''}
      <div class="dlg-actions"><button class="btn primary" data-act="clueyes">${clueGated(n) ? 'Watch ad, get clue' : 'Show clue'}</button><button class="btn" data-act="close">Not yet</button></div>`;
    openDlg();
  }
  async function takeClue() {
    const c = S.cur;
    if (!c || S.busy || c.restoring || c.rec.done || c.kind === 'ranked') return;
    const n = c.rec.clues.length + 1;
    if (n > CLUE_MAX) return;
    S.busy = true;
    try {
      if (clueGated(n)) {
        const r = await Ads.rewarded('clue-' + n);
        if (r !== 'viewed') { closeDlg(); toast(r === 'dismissed' ? 'Watch the whole ad to unlock the clue.' : 'No ad is available right now. Try again in a moment.'); return; }
      }
      const text = await fetchClue(c.id, n);
      c.rec.clues.push(text); save(); closeDlg(); Snd('clue');
      if (S.cur === c) { drawCase(); pulse('.clues'); }
    } catch (e) { closeDlg(); toast(e.status === 409 ? 'This case is already closed.' : e.message); }
    finally { S.busy = false; }
  }
  async function restoreClues(c, upTo) { // a signed-in player opens a daily case where the server already counted clues
    c.restoring = true;
    try {
      for (let n = c.rec.clues.length + 1; n <= Math.min(upTo, CLUE_MAX); n++) c.rec.clues.push(await fetchClue(c.id, n));
      save();
    } catch (e) { /* they come back the next time the case opens */ }
    c.restoring = false;
    if (S.cur === c) drawCase();
  }

  // ---- results & sharing -----------------------------------------------------------------------------------
  function shareText() {
    const c = S.cur, rec = c.rec, d = c.data;
    const head = c.kind === 'daily' ? `Nine Suspects #${c.number}` : c.kind === 'ranked' ? 'Nine Suspects ranked' : 'Nine Suspects practice';
    const row = (c.kind === 'ranked' ? '' : '\ud83d\udfe5'.repeat(Math.max(0, rec.tries - (rec.correct ? 1 : 0)))) + (rec.correct ? '\ud83d\udfe9' : '\u2b1b');
    const lines = [`${head} \u00b7 ${d.title}`, `Rated ${d.rating} (${d.tier}) \u00b7 ${d.liars ? d.liars + ' of ' + d.witnesses.length + ' witnesses lying' : 'no liars'}`,
      `${row} ${rec.correct ? (c.kind === 'ranked' ? 'Solved' : 'Solved on try ' + rec.tries) : 'Got away'}${rec.clues && rec.clues.length ? ' \u00b7 ' + rec.clues.length + ' clue' + (rec.clues.length === 1 ? '' : 's') : ''}${c.kind === 'daily' && rec.correct && local.stats.streak > 1 ? ' \u00b7 ' + local.stats.streak + ' day streak' : ''}${rec.mmr ? ` \u00b7 ${rec.mmr.delta >= 0 ? '+' : ''}${rec.mmr.delta} rating` : ''}`, location.origin];
    return lines.join('\n');
  }
  const walkHtml = (d, rv) => !rv.steps ? '' : `<details class="walk"><summary>How it was solved</summary>
      <p class="muted">Fix who lies, then each statement keeps the suspects it describes (honest) or removes them (liar).</p>
      <ol>${rv.steps.map(st => { const w = d.witnesses[st.w]; return `<li><b>${esc(w.short)}</b> <span class="v ${st.honest ? 'good' : 'bad'}">${st.honest ? 'honest' : 'lied'}</span><q>${esc(w.text)}</q>
        <span class="mini" role="img" aria-label="${st.left.length} suspects left">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<i class="${st.left.includes(i) ? 'on' : ''}"></i>`).join('')}</span><span class="muted left">${st.left.length} left</span></li>`; }).join('')}</ol></details>`;
  function showResults() {
    const c = S.cur, rec = c.rec, d = c.data, rv = rec.reveal;
    if (!rv) return;
    const cul = d.suspects[rv.culprit], liars = rv.liars.map(w => d.witnesses[w].short);
    if (c.kind === 'tutorial') {
      dlgBody.innerHTML = `<h2>Case closed</h2>
        <p class="culprit-line"><b>${esc(cul.name)}</b>, ${esc(cul.role)}, was the ${esc(d.word)}.</p>
        ${walkHtml(d, rv)}
        <p>Real cases are harder: some witnesses <b>lie</b>, and the rule line tells you how many. That is what the Doubt button is for.</p>
        <div class="dlg-actions"><button class="btn primary" data-act="open" data-id="d-${today()}">Play today\u2019s case</button><button class="btn" data-act="practice" data-tier="1">Another practice case</button></div>`;
      openDlg(); return;
    }
    const m = rec.mmr;
    const next = c.kind === 'ranked' ? '<button class="btn primary" data-act="ranked">Next ranked case</button>'
      : c.kind === 'practice' ? `<button class="btn primary" data-act="practice" data-tier="${(c.id.match(/^p-(\d)/) || [0, 2])[1]}">Another practice case</button>` : '';
    dlgBody.innerHTML = `
      <h2>${rec.correct ? 'Case closed' : `The ${esc(d.word)} got away`}</h2>
      <p class="culprit-line"><b>${esc(cul.name)}</b>, ${esc(cul.role)}, was the ${esc(d.word)}. Suspect ${cul.i + 1}: ${esc(traits(cul).join(', '))}.</p>
      <p>${liars.length ? `Lying: <b>${esc(liars.join(', '))}</b>. Everyone else told the truth.` : 'Everyone told the truth.'}</p>
      ${walkHtml(d, rv)}
      ${m ? `<div class="mmr-line"><span class="mmr-new">${m.after}</span><span class="mmr-d ${m.delta >= 0 ? 'up' : 'down'}">${m.delta >= 0 ? '+' : ''}${m.delta}</span><span class="muted">${esc(m.title)}${S.me && S.me.rank ? ` \u00b7 rank ${S.me.rank}` : ''}</span></div>`
        : c.kind === 'daily' && !S.me && S.ladder ? '<p class="muted">Sign in before your next daily case to have it rated.</p>' : ''}
      ${rec.earned ? earnHtml(rec.earned) : ''}
      ${m && rec.correct && rec.clues && rec.clues.length ? '<p class="muted">You used a clue, so this solve was scored as a second-try solve.</p>' : ''}
      <pre class="share" id="shareText">${esc(shareText())}</pre>
      <div class="dlg-actions"><button class="btn primary" data-act="share">Share result</button><button class="btn" data-act="shareimg">Share image</button>${next}<button class="btn" data-act="home">Menu</button></div>`;
    openDlg();
  }
  function earnHtml(e) {
    if (e.capped) return `<p class="muted">Practice pays up to ${Shop.PRACTICE_DAILY_CAP * Shop.earn('practice', { correct: true })} points a day and you have reached it. Daily and ranked cases still pay.</p>`;
    if (!e.cp) return '';
    if (e.guest) return `<div class="earn-line"><span><b>+${e.cp}</b> Case Points</span><span class="muted">Create an account to keep them and get ${Shop.WELCOME} bonus points.</span><button class="btn" data-act="authmode" data-mode="register">Create account</button></div>`;
    return `<div class="earn-line"><span><b>+${e.cp}</b> Case Points</span><span class="muted">${points()} to spend</span><button class="btn" data-act="shop">Open the shop</button></div>`;
  }
  async function shareImage() {
    const c = S.cur;
    if (!c || !c.rec.done || c.kind === 'tutorial') return;
    const rec = c.rec, d = c.data;
    try { await Promise.all([document.fonts.load('800 120px "Big Shoulders Display"'), document.fonts.load('700 40px Archivo'), document.fonts.load('400 40px "Courier Prime"')]); } catch (e) { /* fall back to system fonts */ }
    const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const F = (w, px, fam) => `${w} ${px}px ${fam}, sans-serif`, DISP = '"Big Shoulders Display", Impact', BODY = 'Archivo, system-ui', TYPE = '"Courier Prime", "Courier New"';
    g.fillStyle = '#101715'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f0c000'; g.fillRect(0, 0, W, 18);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#f0c000'; g.font = F(800, 120, DISP); g.fillText('NINE SUSPECTS', W / 2, 250);
    g.fillStyle = '#9db1a6'; g.font = F(700, 38, BODY);
    g.fillText(c.kind === 'daily' ? `CASE #${c.number}` : c.kind === 'ranked' ? 'RANKED CASE' : 'PRACTICE CASE', W / 2, 320);
    g.fillStyle = '#ffffff'; g.font = F(800, 110, DISP);
    const wrap = (t, mw) => { const out = []; let line = ''; for (const w of t.split(' ')) { const tr = line ? line + ' ' + w : w; if (g.measureText(tr).width > mw && line) { out.push(line); line = w; } else line = tr; } out.push(line); return out; };
    wrap(d.title.toUpperCase(), 900).slice(0, 3).forEach((ln, i) => g.fillText(ln, W / 2, 470 + i * 112));
    // nine plates, all alike, so nothing about the answer leaks
    for (let i = 0; i < 9; i++) { const x = 270 + (i % 3) * 190, y = 780 + Math.floor(i / 3) * 190; g.fillStyle = '#fbfbf4'; g.fillRect(x, y, 150, 150); g.fillStyle = '#111'; g.font = F(800, 110, DISP); g.fillText(String(i + 1), x + 75, y + 112); }
    const ok = rec.correct, col = ok ? '#3fbf7f' : '#e2493e';
    g.save(); g.translate(W / 2, 1230); g.rotate(-0.1); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 14;
    g.font = F(800, 170, DISP); const label = ok ? 'CASE CLOSED' : 'GOT AWAY'; const tw = g.measureText(label).width;
    g.strokeRect(-tw / 2 - 40, -150, tw + 80, 210); g.fillText(label, 0, 0); g.restore();
    g.fillStyle = '#ffffff'; g.font = F(700, 60, BODY);
    const bits = [ok ? (c.kind === 'ranked' ? 'Solved' : `Solved on try ${rec.tries}`) : 'The culprit got away'];
    if (rec.clues && rec.clues.length) bits.push(`${rec.clues.length} clue${rec.clues.length === 1 ? '' : 's'}`);
    g.fillText(bits.join('  \u00b7  '), W / 2, 1420);
    g.fillStyle = '#9db1a6'; g.font = F(700, 46, BODY);
    g.fillText(`${d.liars ? d.liars + ' of ' + d.witnesses.length + ' witnesses lying' : 'No liars'}  \u00b7  rated ${d.rating}`, W / 2, 1495);
    const streak = local.stats.streak;
    if (c.kind === 'daily' && ok && streak > 1) { g.fillStyle = '#f0c000'; g.font = F(800, 80, DISP); g.fillText(`${streak} DAY STREAK`, W / 2, 1600); }
    if (rec.mmr) { g.fillStyle = rec.mmr.delta >= 0 ? '#3fbf7f' : '#e2493e'; g.font = F(800, 80, DISP); g.fillText(`${rec.mmr.delta >= 0 ? '+' : ''}${rec.mmr.delta} RATING  \u00b7  ${rec.mmr.after}`, W / 2, 1690); }
    g.fillStyle = '#f0c000'; g.font = F(700, 52, BODY); g.fillText('Can you solve it?', W / 2, 1790);
    g.fillStyle = '#ffffff'; g.font = F(400, 44, TYPE); g.fillText(location.host, W / 2, 1855);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (!blob) { toast('Could not make the image.'); return; }
    try {
      const file = new File([blob], 'nine-suspects.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: shareText() }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nine-suspects.png';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Image saved.');
  }
  async function share() {
    const txt = shareText();
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text: txt }); return; }
      await navigator.clipboard.writeText(txt); toast('Result copied.');
    } catch (e) {
      const el = $('#shareText'); if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      toast('Select the text above and copy it.');
    }
  }

  // ---- dialogs ---------------------------------------------------------------------------------------------
  let boardTimer;
  function openDlg() { if (!dlg.open) dlg.showModal(); }
  function closeDlg() { clearInterval(boardTimer); if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', () => clearInterval(boardTimer));
  dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });

  function openHelp() {
    dlgBody.innerHTML = `<h2>How to play</h2>
      <p><button class="btn primary" data-act="learn">Play the 1-minute tutorial</button></p>
      <ul class="help-list">
        <li>One of the nine people in the photograph did it. Every witness gives one statement about the culprit.</li>
        <li>The case file tells you <b>how many witnesses lie</b>. Honest witnesses are always right. Liars are always wrong.</li>
        <li>Statements can describe looks, where someone stands, who it was not, or even other witnesses. Use <b>Trust</b> and <b>Doubt</b> to keep track of who you believe, and <b>Cross off</b> to rule suspects out. The game never checks your notes. The thinking is yours.</li>
        <li>Each case has exactly one story that fits every statement, so there is always one culprit.</li>
        <li>Tap a name inside a statement to find that person.</li>
        <li>Stuck? <b>Clue</b> gives you one true fact about the case, up to three per case. Ranked cases have no clues. On a rated daily case, a solve with a clue counts as a second-try solve.</li>
      </ul>
      <h3>Reading the photograph</h3>
      <ul class="help-list">
        <li><b>Beside</b> means directly left, right, in front or behind. Never diagonal.</li>
        <li>Left and right are as you see the photograph. The <b>back row</b> is the top row, the <b>front row</b> is the bottom.</li>
        <li><b>Directly behind Vale</b> means the person standing in the row above Vale, in the same column.</li>
        <li>Motives and background notes are flavour. Only the statements decide the case.</li>
      </ul>
      <h3>Scoring</h3>
      <ul class="help-list"><li><b>Daily:</b> two accusations. <b>Ranked:</b> one. Your rating moves up when you solve a case rated above you and down when you miss one rated below you. Sherlock starts at 2000.</li></ul>`;
    openDlg();
  }
  function openRecord() {
    const st = local.stats;
    if (S.me) {
      const m = S.me;
      dlgBody.innerHTML = `<h2>${esc(m.username)}</h2>
        <p class="big-mmr"><span>${m.mmr}</span> <small>${esc(m.title)}${m.rank ? ` \u00b7 rank ${m.rank}` : ''}</small></p>
        <div class="stat-grid"><div class="stat"><span class="num">${m.played}</span><span class="lbl">Rated cases</span></div><div class="stat"><span class="num">${m.solved}</span><span class="lbl">Solved</span></div><div class="stat"><span class="num">${m.played ? Math.round(100 * m.solved / m.played) : 0}</span><span class="lbl">Solve %</span></div><div class="stat"><span class="num">${m.peak}</span><span class="lbl">Peak</span></div></div>
        <p class="muted cp-sub">${Shop.badgeSvg(m.inv.eq.badge, 16)}${m.inv.pts} Case Points${m.inv.eq.title !== Shop.DEFAULTS.title ? ` \u00b7 ${esc(Shop.byId(m.inv.eq.title).name)}` : ''}</p>
        <h3>Daily record on this device</h3>${dailyStats()}
        <div class="dlg-actions"><button class="btn primary" data-act="shop">Open the shop</button><button class="btn" data-act="logout">Sign out</button></div>`;
    } else {
      dlgBody.innerHTML = `<h2>Your record</h2>${dailyStats()}${S.ladder ? '<p>Sign in to get a rating and join the leaderboard.</p><div class="dlg-actions"><button class="btn primary" data-act="auth">Sign in or create an account</button></div>' : ''}`;
    }
    openDlg();
  }
  function dailyStats() {
    const st = local.stats, mx = Math.max(1, st.tries[1] || 0, st.tries[2] || 0, st.tries[0] || 0);
    const row = (l, n, cls) => `<div class="dist-row"><span>${l}</span><div class="bar ${cls || ''}" style="width:${Math.max(8, Math.round(100 * n / mx))}%">${n}</div></div>`;
    return `<div class="stat-grid"><div class="stat"><span class="num">${st.played}</span><span class="lbl">Played</span></div><div class="stat"><span class="num">${st.played ? Math.round(100 * st.solved / st.played) : 0}</span><span class="lbl">Solved %</span></div><div class="stat"><span class="num">${st.streak}</span><span class="lbl">Streak</span></div><div class="stat"><span class="num">${st.best}</span><span class="lbl">Best</span></div></div>
      <div class="dist"><h3>Solved on</h3>${row('1', st.tries[1] || 0)}${row('2', st.tries[2] || 0)}${row('\u2715', st.tries[0] || 0)}</div>`;
  }
  function openAuth(mode, note) {
    const reg = mode === 'register';
    dlgBody.innerHTML = `<h2>${reg ? 'Create an account' : 'Sign in'}</h2>
      ${note ? `<p class="muted">${esc(note)}</p>` : ''}
      ${reg ? `<p class="bonus">Free. You start with <b>${Shop.WELCOME} Case Points</b> for the shop${cpLocal.pts ? `, plus the <b>${Math.min(cpLocal.pts, Shop.BANK_CAP)}</b> you have already earned` : ''}.</p>` : ''}
      <div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="${!reg}" data-act="authmode" data-mode="login">Sign in</button><button type="button" role="tab" aria-selected="${reg}" data-act="authmode" data-mode="register">Create account</button></div>
      <form id="authForm" class="form" novalidate>
        <label for="fUser">Username</label><input id="fUser" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="16" required>
        ${reg ? '<p class="hint">3 to 16 letters, numbers or underscores. Shown on the leaderboard.</p>' : ''}
        <label for="fPass">Password</label><input id="fPass" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" maxlength="128" required>
        ${reg ? '<p class="hint">At least 8 characters.</p>' : ''}
        <p class="form-error" id="fErr" role="alert" hidden></p>
        <button class="btn primary big" type="submit" id="fGo">${reg ? 'Create account' : 'Sign in'}</button>
      </form>`;
    openDlg();
    setTimeout(() => { const u = $('#fUser'); if (u) u.focus(); }, 30);
  }
  async function submitAuth(form) {
    const reg = $('[role=tab][aria-selected=true]', form.parentNode).dataset.mode === 'register';
    const err = $('#fErr'), go = $('#fGo');
    err.hidden = true; go.disabled = true;
    try {
      const j = await api('/api/auth', { action: reg ? 'register' : 'login', username: form.username.value.trim(), password: form.password.value, bank: reg ? cpLocal.pts : undefined });
      S.me = j.user; if (reg) { cpLocal.pts = 0; saveCp(); }
      closeDlg(); drawAccount(); toast(reg ? `Welcome, ${j.user.username}. ${j.user.inv.pts} Case Points are ready to spend.` : `Welcome back, ${j.user.username}.`);
    } catch (e) { err.textContent = e.message; err.hidden = false; go.disabled = false; }
  }
  async function openBoard() {
    dlgBody.innerHTML = '<h2>Leaderboard</h2><p class="muted" role="status">Loading\u2026</p>';
    openDlg();
    const draw = async () => {
      let j;
      try { j = await api('/api/leaderboard'); } catch (e) { return; }
      if (!dlg.open || !$('#boardBody')) return;
      const me = S.me && S.me.username;
      $('#boardBody').innerHTML = j.offline ? '<p>The leaderboard opens soon.</p>' : !j.rows.length ? '<p>Nobody has played ranked yet. Be the first.</p>'
        : `<ol class="board">${j.rows.map((r, i) => `<li class="${r.username === me ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="un">${r.badge ? Shop.badgeSvg(r.badge, 16) : ''}${esc(r.username)}<small>${esc(r.title)}${r.flair ? ' \u00b7 ' + esc(r.flair) : ''}</small></span><span class="sv">${r.solved}/${r.played}</span><b class="mm">${r.mmr}</b></li>`).join('')}</ol><p class="muted">${j.total} player${j.total === 1 ? '' : 's'}. Updates every few seconds.</p>`;
    };
    dlgBody.innerHTML = '<h2>Leaderboard</h2><div id="boardBody"><p class="muted" role="status">Loading\u2026</p></div>';
    await draw();
    boardTimer = setInterval(draw, 10000);
  }

  // ---- shop ------------------------------------------------------------------------------------------------
  const SAMPLE = [
    { skin: '#e0a97a', coat: 'blue', hair: 'brown', hat: 'none', glasses: 'no', hold: 'nothing' },
    { skin: '#a56a43', coat: 'red', hair: 'black', hat: 'cap', glasses: 'yes', hold: 'briefcase' },
    { skin: '#f2c9a0', coat: 'green', hair: 'gray', hat: 'none', glasses: 'no', hold: 'umbrella' },
  ];
  let shopTab = 'wall';
  function previewHtml(it) {
    if (it.kind === 'wall') return `<div class="wall mini-wall" data-wall="${it.id}">${SAMPLE.map(x => `<div class="slot">${Figures.suspect(x)}</div>`).join('')}</div>`;
    if (it.kind === 'stamp') return `<div class="pv pv-stamp" data-stamp="${it.id}"><span class="stamp guilty">Guilty</span></div>`;
    if (it.kind === 'badge') return `<div class="pv pv-badge">${it.price ? Shop.badgeSvg(it.id, 40) : '<span class="muted">none</span>'}</div>`;
    return `<div class="pv pv-title">${it.price ? esc(it.name) : '<span class="muted">none</span>'}</div>`;
  }
  function itemHtml(it, inv) {
    const owned = it.price === 0 || inv.own.indexOf(it.id) >= 0, worn = inv.eq[it.kind] === it.id;
    let btn;
    if (worn) btn = '<button class="btn" disabled>Worn</button>';
    else if (owned) btn = `<button class="btn" data-act="equip" data-kind="${it.kind}" data-id="${it.id}">Wear</button>`;
    else if (inv.guest) btn = `<button class="btn" data-act="authmode" data-mode="register">${it.price} points</button>`;
    else if (inv.pts < it.price) btn = `<button class="btn" disabled>Need ${it.price - inv.pts} more</button>`;
    else btn = `<button class="btn primary" data-act="buy" data-id="${it.id}">Buy \u00b7 ${it.price}</button>`;
    return `<article class="item ${worn ? 'worn' : ''}">${previewHtml(it)}<h3>${esc(it.name)}</h3>${it.note ? `<p class="muted">${esc(it.note)}</p>` : ''}${btn}</article>`;
  }
  function renderShop() {
    if (!dlg.open || !$('#shopRoot')) return;
    const inv = myInv(), kind = Shop.KINDS.find(k => k.key === shopTab) || Shop.KINDS[0];
    $('#shopRoot').innerHTML = `
      <p class="cp-line"><b class="cp-num">${inv.pts}</b> Case Points</p>
      ${inv.guest ? `<p class="bonus">${S.ladder ? `Points you earn as a guest are kept on this device. <button class="link" data-act="authmode" data-mode="register">Create a free account</button> to spend them and get ${Shop.WELCOME} bonus points.` : 'Accounts open soon. Your points are kept on this device until then.'}</p>` : '<p class="muted">Cosmetic only. Nothing here changes a case, a clue or your rating.</p>'}
      <div class="tabs" role="tablist">${Shop.KINDS.map(k => `<button type="button" role="tab" aria-selected="${k.key === kind.key}" data-act="shoptab" data-kind="${k.key}">${k.label}</button>`).join('')}</div>
      <p class="muted">${kind.blurb}</p>
      <div class="shop-grid">${Shop.ofKind(kind.key).map(it => itemHtml(it, inv)).join('')}</div>
      <p class="muted earn-help">Earn points: daily case up to ${Shop.earn('daily', { correct: true, tries: 1, clues: 0 })}, ranked case ${Shop.earn('ranked', { correct: true, rating: 1000 })} to ${Shop.earn('ranked', { correct: true, rating: 2600 })}, practice case ${Shop.earn('practice', { correct: true })} (up to ${Shop.PRACTICE_DAILY_CAP} a day).</p>`;
  }
  async function openShop(kind) {
    if (kind) shopTab = kind;
    dlgBody.innerHTML = '<h2>Shop</h2><div id="shopRoot"></div>';
    openDlg(); renderShop();
    if (S.me) { try { const j = await api('/api/shop'); S.me.inv = j.inv; drawAccount(); renderShop(); } catch (e) { /* keep what we have */ } }
  }
  async function shopAct(a, d) {
    if (S.busy) return; S.busy = true;
    try {
      const it = Shop.byId(d.id);
      const j = await api('/api/shop', a === 'buy' ? { action: 'buy', id: d.id } : { action: 'equip', kind: d.kind, id: d.id });
      S.me.inv = j.inv; Snd(a === 'buy' ? 'stamp' : 'tap'); drawAccount(); renderShop();
      toast(a === 'buy' ? `${it.name} is yours, and it is on.` : `Now wearing ${it.name}.`);
    } catch (e) { toast(e.message); } finally { S.busy = false; }
  }

  // ---- events ----------------------------------------------------------------------------------------------
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const a = t.dataset.act;
    if (a === 'home') { closeDlg(); go('#/'); }
    else if (a === 'open') { closeDlg(); go('#/c/' + t.dataset.id); }
    else if (a === 'ranked') { closeDlg(); if (location.hash === '#/ranked') { S.cur = null; onRoute(); } else go('#/ranked'); }
    else if (a === 'practice') {
      closeDlg(); t.disabled = true;
      try { const d = await api('/api/play?mode=practice&tier=' + t.dataset.tier); location.hash = '#/c/' + d.id; } catch (er) { toast(er.message); t.disabled = false; }
    }
    else if (a === 'pick') pick(Number(t.dataset.i));
    else if (a === 'ref') { const i = Number(t.dataset.i); S.cur.selected = i; drawCase(); pulse(`.slot[data-slot="${i}"]`); }
    else if (a === 'wref') pulse(`.stmt[data-w="${t.dataset.w}"]`);
    else if (a === 'mark') mark(Number(t.dataset.w), t.dataset.m);
    else if (a === 'cross') cross(Number(t.dataset.i));
    else if (a === 'accuse') confirmAccuse();
    else if (a === 'doaccuse') doAccuse();
    else if (a === 'giveup') giveUp();
    else if (a === 'clue') askClue();
    else if (a === 'clueyes') takeClue();
    else if (a === 'dogiveup') doGiveUp();
    else if (a === 'results') showResults();
    else if (a === 'share') share();
    else if (a === 'shareimg') shareImage();
    else if (a === 'learn') { closeDlg(); go('#/learn'); }
    else if (a === 'coachgo') { S.cur.coachStarted = true; drawCase(); }
    else if (a === 'close') closeDlg();
    else if (a === 'shop') openShop();
    else if (a === 'shoptab') { shopTab = t.dataset.kind; renderShop(); }
    else if (a === 'buy' || a === 'equip') shopAct(a, t.dataset);
    else if (a === 'auth') openAuth('login');
    else if (a === 'authmode') openAuth(t.dataset.mode);
    else if (a === 'logout') { try { await api('/api/auth', { action: 'logout' }); } catch (er) { /* ignore */ } S.me = null; closeDlg(); drawAccount(); if (route.name !== 'home') go('#/'); toast('Signed out.'); }
  });
  document.addEventListener('submit', e => { if (e.target.id === 'authForm') { e.preventDefault(); submitAuth(e.target); } });
  (function () {
    const b = $('#btnSound'); if (!b || !window.NS_Sound) { if (b) b.hidden = true; return; }
    const sync = () => { const on = window.NS_Sound.enabled(); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Sound on. Tap to mute.' : 'Sound off. Tap to turn on.'); };
    sync(); b.addEventListener('click', () => { window.NS_Sound.set(!window.NS_Sound.enabled()); sync(); });
  })();
  $('#btnHelp').addEventListener('click', openHelp);
  $('#btnBoard').addEventListener('click', openBoard);
  $('#btnShop').addEventListener('click', () => openShop());
  $('#btnAcct').addEventListener('click', () => (S.me || !S.ladder ? openRecord() : openAuth('login')));
  $('#brand').addEventListener('click', () => go('#/'));
  window.addEventListener('hashchange', onRoute);

  // keyboard: 1 to 9 select a suspect while playing
  document.addEventListener('keydown', e => {
    if (!S.cur || dlg.open || e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target.tagName)) return;
    if (/^[1-9]$/.test(e.key) && route.name !== 'home') pick(Number(e.key) - 1);
  });

  // ---- start -----------------------------------------------------------------------------------------------
  // anonymous counters for the owner's stats page (see api/hit.js): one visit per browser session, plus case opens and finishes
  const hit = (e, extra) => { try { const body = JSON.stringify(Object.assign({ e }, extra)); if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' })); else fetch('/api/hit', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }); } catch (err) { /* counting is best effort */ } };
  try {
    if (!sessionStorage.getItem('ns:hit')) {
      sessionStorage.setItem('ns:hit', '1');
      let ref = ''; try { ref = new URL(document.referrer).hostname.replace(/^(www|l|m)\./, ''); } catch (err) { /* no referrer */ }
      hit('visit', { src: new URLSearchParams(location.search).get('src') || ref || 'direct' });
    }
  } catch (err) { hit('visit', { src: 'direct' }); }
  if (!LS.get('ns:v2:seen', false)) { LS.set('ns:v2:seen', true); setTimeout(openHelp, 400); }
  // The ranked page needs to know who you are, so wait for the account check before drawing it.
  if (parseHash().name === 'ranked') refreshMe().then(onRoute);
  else { refreshMe().then(() => { if (route.name === 'home') drawHome(); }); onRoute(); }
  window.__NS = { S, local, api, go };
})();
