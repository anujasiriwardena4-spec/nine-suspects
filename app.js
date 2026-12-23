/* Nine Suspects: interface. Uses Engine (engine.js) and Figures (figures.js). */
(function () {
  'use strict';
  const E = window.Engine, F = window.Figures;
  const FAST = !!window.__NS_FAST__; // set by automated tests to skip animation delays
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const INSTANT = FAST || REDUCED;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const pad = n => String(n).padStart(2, '0');
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const joinList = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const after = (ms, fn) => { if (FAST) fn(); else setTimeout(fn, ms); };

  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const KEY_STATS = 'ns:v1:stats';
  const KEY_HELP = 'ns:v1:help';
  const keyCase = n => 'ns:v1:case:' + n;

  const wall = $('#wall'), cards = $('#cards'), caseLabel = $('#caseLabel'), diffPill = $('#diff');
  const remain = $('#remain'), pips = $('#pips'), feedback = $('#feedback'), wCount = $('#wCount'), sr = $('#sr');
  const btnAccuse = $('#btnAccuse'), btnDaily = $('#btnDaily'), btnPractice = $('#btnPractice'), btnPast = $('#btnPast');
  const footNote = $('#footNote');
  const dlg = $('#dlg'), dlgBody = $('#dlgBody');

  let mode = 'daily';   // daily | past | practice
  let number = 0;
  let cs = null;        // the case
  let st = null;        // progress: { asked, wrong, log, status, selected }
  let msg = '';
  let timer = null;
  let lastFocus = null;

  const freshState = () => ({ asked: [], wrong: [], log: [], status: 'playing', selected: null });
  function validSaved(s) {
    if (!s || typeof s !== 'object') return false;
    if (!Array.isArray(s.asked) || !Array.isArray(s.wrong) || !Array.isArray(s.log)) return false;
    if (s.asked.some((a, i) => E.ORDER.indexOf(a) === -1 || s.asked.indexOf(a) !== i)) return false;
    if (s.wrong.some((w, i) => !Number.isInteger(w) || w < 0 || w >= E.SUSPECT_COUNT || s.wrong.indexOf(w) !== i)) return false;
    return ['playing', 'won', 'lost'].indexOf(s.status) !== -1;
  }
  const live = () => E.consistent(cs, st.asked).filter(i => st.wrong.indexOf(i) === -1);
  const pointsNow = () => E.points(st.asked.length, st.wrong.length);
  const finished = () => st.status !== 'playing';

  /* ---------- Starting a case ---------- */
  function startCase(n) {
    const today = E.dayNumber(new Date());
    number = n;
    mode = E.isPractice(n) ? 'practice' : (n === today ? 'daily' : 'past');
    cs = E.caseFor(n);
    st = freshState();
    const saved = store.get(keyCase(n));
    if (validSaved(saved)) Object.assign(st, saved, { selected: null });
    const r = live();
    if (st.status === 'playing' && r.length === 1) st.selected = r[0];
    msg = situation();
    buildWall();
    setHash();
    render();
  }
  function situation() {
    if (finished()) return '';
    const r = live();
    if (!st.asked.length) return 'Question a witness to start ruling suspects out.';
    if (r.length === 1) return 'Only suspect ' + (r[0] + 1) + ' fits. Make the accusation.';
    return r.length + ' suspects still fit. Who will you question next?';
  }
  function route() {
    const today = E.dayNumber(new Date());
    const m = /^#case-(\d{1,9})$/.exec(location.hash || '');
    let n = m ? parseInt(m[1], 10) : today;
    if (!(n >= 1 && (n <= today || E.isPractice(n)))) n = today;
    startCase(n);
  }
  function setHash() {
    try {
      const want = mode === 'daily' ? '' : '#case-' + number;
      if ((location.hash || '') !== want) history.replaceState(null, '', location.pathname + location.search + want);
    } catch (e) { /* history unavailable */ }
  }
  function persist() { store.set(keyCase(number), { asked: st.asked, wrong: st.wrong, log: st.log, status: st.status }); }

  /* ---------- Rendering ---------- */
  function buildWall() {
    wall.textContent = '';
    cs.suspects.forEach(function (s, i) {
      const slot = el('div', 'slot');
      const btn = el('button', 'pick');
      btn.type = 'button';
      btn.dataset.i = String(i);
      btn.insertAdjacentHTML('beforeend', F.suspect(s));
      btn.appendChild(el('span', 'plate', String(i + 1)));
      const stamp = el('span', 'stamp');
      stamp.hidden = true;
      btn.appendChild(stamp);
      slot.appendChild(btn);
      wall.appendChild(slot);
    });
    pips.textContent = '';
    for (let k = 0; k < E.MAX_STRIKES; k++) pips.appendChild(el('span', 'pip'));
  }

  function typeInto(node, text) {
    if (INSTANT) { node.textContent = text; return; }
    const a = el('span'), b = el('span');
    b.style.visibility = 'hidden'; // the untyped rest holds the card's final height so nothing jumps
    node.textContent = '';
    node.append(a, b);
    let i = 0;
    const step = function () {
      i++;
      a.textContent = text.slice(0, i);
      b.textContent = text.slice(i);
      if (i < text.length) setTimeout(step, 16); else node.textContent = text;
    };
    step();
  }

  function renderHeader() {
    caseLabel.textContent = mode === 'daily' ? 'Case no. ' + number : mode === 'past' ? 'Past case no. ' + number : 'Practice case ' + number;
    diffPill.hidden = false;
    diffPill.textContent = '';
    const meter = el('span', 'meter');
    meter.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < 4; k++) meter.appendChild(el('i', k <= cs.unsure ? 'on' : ''));
    diffPill.append(meter, document.createTextNode(cs.difficulty));
    btnDaily.hidden = mode === 'daily';
    btnPractice.textContent = mode === 'practice' ? 'Another practice case' : 'Practice case';
    footNote.textContent = mode === 'daily' ? 'A new case opens every day at midnight.' : 'Only today\u2019s case counts towards your streak.';
  }

  function witnessCard(attr, kind, freshAttr, cut) {
    const def = E.ATTRS[attr];
    const holder = kind === 'open' ? el('button', 'wcard') : el('div', 'wcard ' + kind + (attr === freshAttr ? ' fresh' : ''));
    if (kind === 'open') { holder.type = 'button'; holder.dataset.attr = attr; holder.disabled = false; }
    const ico = el('span', 'wicon');
    ico.insertAdjacentHTML('beforeend', F.icon(attr));
    const body = el('span');
    body.appendChild(el('span', 'wrole', 'The ' + def.witness));
    if (kind === 'open') {
      body.appendChild(el('span', 'wprompt', 'Ask about ' + def.topic));
      holder.append(ico, body, el('span', 'wgo', 'Ask'));
    } else {
      const say = el('span', 'wsay');
      say.dataset.full = cs.statements[attr].text;
      body.appendChild(say);
      if (kind === 'asked') {
        if (attr === freshAttr) typeInto(say, cs.statements[attr].text); else say.textContent = cs.statements[attr].text;
        const badge = el('span', 'wcut' + (cut ? '' : ' zero'), cut ? '\u2212' + cut : '0');
        badge.setAttribute('aria-label', cut ? 'ruled out ' + plural(cut, 'suspect') : 'ruled out nobody');
        badge.title = cut ? 'Ruled out ' + plural(cut, 'suspect') : 'Ruled out nobody';
        holder.append(ico, body, badge);
      } else {
        say.textContent = cs.statements[attr].text;
        holder.append(ico, body);
      }
    }
    return holder;
  }

  function renderCards(freshAttr) {
    cards.textContent = '';
    E.ORDER.forEach(function (attr) {
      const li = el('li');
      const idx = st.asked.indexOf(attr);
      if (idx !== -1) {
        const cut = E.consistent(cs, st.asked.slice(0, idx)).length - E.consistent(cs, st.asked.slice(0, idx + 1)).length;
        li.appendChild(witnessCard(attr, 'asked', freshAttr, cut));
      } else if (finished()) {
        li.appendChild(witnessCard(attr, 'missed', null, 0));
      } else {
        li.appendChild(witnessCard(attr, 'open', null, 0));
      }
      cards.appendChild(li);
    });
    wCount.textContent = st.asked.length + ' of ' + E.ORDER.length + ' questioned';
  }

  function renderWall(newlyOut) {
    const r = live();
    const done = finished();
    let k = 0;
    Array.prototype.forEach.call(wall.children, function (slot, i) {
      const wrong = st.wrong.indexOf(i) !== -1;
      const out = !wrong && r.indexOf(i) === -1;
      const selected = st.selected === i;
      const culprit = done && i === cs.culprit;
      slot.classList.toggle('is-out', out);
      slot.classList.toggle('is-wrong', wrong);
      slot.classList.toggle('is-selected', selected);
      slot.classList.toggle('is-culprit', culprit);
      slot.style.setProperty('--d', (newlyOut && newlyOut.indexOf(i) !== -1 ? k++ * 45 : 0) + 'ms');
      const pick = $('.pick', slot), stamp = $('.stamp', slot);
      let label = 'Suspect ' + (i + 1) + ' ' + joinList(E.describe(cs.suspects[i])) + '.';
      if (wrong) label += ' Alibi confirmed.';
      else if (out) label += ' Ruled out.';
      if (culprit) label += ' The culprit.';
      pick.setAttribute('aria-label', label);
      pick.setAttribute('aria-pressed', String(selected));
      pick.disabled = done || wrong || out;
      stamp.hidden = !(wrong || culprit);
      stamp.className = 'stamp ' + (culprit ? 'guilty' : 'alibi');
      stamp.textContent = culprit ? 'Guilty' : 'Alibi';
    });
  }

  function renderStatus() {
    const r = live();
    remain.textContent = '';
    if (st.status === 'won') remain.textContent = 'Case closed';
    else if (st.status === 'lost') remain.textContent = 'Culprit at large';
    else { remain.append(document.createTextNode(String(r.length)), el('span', null, r.length === 1 ? 'suspect left' : 'suspects left')); }
    Array.prototype.forEach.call(pips.children, function (p, k) { p.classList.toggle('used', k < st.wrong.length); });
    pips.setAttribute('aria-label', st.wrong.length + ' of ' + E.MAX_STRIKES + ' used');
  }

  function renderActions() {
    if (finished()) { btnAccuse.textContent = 'View results'; btnAccuse.disabled = false; }
    else if (st.selected == null) { btnAccuse.textContent = 'Select a suspect to accuse'; btnAccuse.disabled = true; }
    else { btnAccuse.textContent = 'Accuse suspect ' + (st.selected + 1); btnAccuse.disabled = false; }
    feedback.textContent = msg;
  }

  function render(freshAttr, newlyOut) {
    renderHeader();
    renderCards(freshAttr);
    renderWall(newlyOut);
    renderStatus();
    renderActions();
  }

  /* ---------- Actions ---------- */
  function ask(attr) {
    if (st.status !== 'playing' || st.asked.indexOf(attr) !== -1) return;
    const before = live();
    st.asked.push(attr);
    st.log.push('a');
    const r = live();
    const gone = before.filter(function (i) { return r.indexOf(i) === -1; });
    const who = 'The ' + E.ATTRS[attr].witness;
    if (r.length === 1) {
      st.selected = r[0];
      msg = who + ' rules out ' + plural(gone.length, 'suspect') + '. Only suspect ' + (r[0] + 1) + ' fits. Make the accusation.';
    } else {
      if (st.selected != null && r.indexOf(st.selected) === -1) st.selected = null;
      msg = gone.length
        ? who + ' rules out ' + plural(gone.length, 'suspect') + '. ' + r.length + ' still fit.'
        : who + ' ruled nobody out. ' + r.length + ' still fit.';
    }
    sr.textContent = who + ' says: ' + cs.statements[attr].text + ' ' + msg;
    persist();
    render(attr, gone);
  }

  function select(i) {
    if (st.status !== 'playing' || live().indexOf(i) === -1) return;
    // The last suspect standing stays selected, so a second tap never undoes the obvious accusation.
    st.selected = (st.selected === i && live().length > 1) ? null : i;
    renderWall();
    renderActions();
  }

  function accuse() {
    if (finished()) { openResult(); return; }
    if (st.selected == null) return;
    const i = st.selected;
    st.selected = null;
    if (i === cs.culprit) {
      st.status = 'won';
      st.log.push('w');
      msg = 'Case closed.';
      if (mode === 'daily') recordResult(true);
      persist();
      render();
      sr.textContent = 'Suspect ' + (i + 1) + ' is guilty. Case closed.';
      after(INSTANT ? 0 : 900, openResult);
      return;
    }
    st.wrong.push(i);
    st.log.push('x');
    if (st.wrong.length >= E.MAX_STRIKES) {
      st.status = 'lost';
      st.log.push('l');
      msg = 'The culprit got away.';
      if (mode === 'daily') recordResult(false);
      persist();
      render();
      after(INSTANT ? 0 : 900, openResult);
      return;
    }
    msg = 'Suspect ' + (i + 1) + ' has an alibi. That costs ' + E.WRONG_COST + ' points.';
    const r = live();
    if (r.length === 1) { st.selected = r[0]; msg += ' Only suspect ' + (r[0] + 1) + ' is left.'; }
    sr.textContent = msg;
    persist();
    render();
  }

  /* ---------- Record ---------- */
  function emptyStats() { return { played: 0, wins: 0, streak: 0, best: 0, lastWinDay: 0, dist: {} }; }
  function loadStats() {
    const s = store.get(KEY_STATS);
    return s && typeof s === 'object' ? Object.assign(emptyStats(), s, { dist: Object.assign({}, s.dist) }) : emptyStats();
  }
  function recordResult(won) {
    const s = loadStats();
    s.played++;
    if (won) {
      s.wins++;
      s.streak = s.lastWinDay === number - 1 ? s.streak + 1 : 1;
      s.lastWinDay = number;
      s.best = Math.max(s.best, s.streak);
      const k = Math.min(pointsNow(), 6);
      s.dist[k] = (s.dist[k] || 0) + 1;
    } else {
      s.streak = 0;
    }
    store.set(KEY_STATS, s);
  }

  /* ---------- Dialogs ---------- */
  function stopCountdown() { if (timer) { clearInterval(timer); timer = null; } }
  function openDialog(build) {
    lastFocus = document.activeElement;
    stopCountdown();
    dlgBody.textContent = '';
    build(dlgBody);
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
  }
  function closeDialog() {
    stopCountdown();
    if (typeof dlg.close === 'function') { if (dlg.open) dlg.close(); }
    else dlg.removeAttribute('open');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }
  const dialogOpen = () => dlg.open || dlg.hasAttribute('open');
  function heading(text) { const h = el('h2', null, text); h.id = 'dlgTitle'; return h; }
  function button(label, cls, onClick) {
    const b = el('button', 'btn' + (cls ? ' ' + cls : ''), label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function statsBlock(parent, highlight) {
    const s = loadStats();
    const today = E.dayNumber(new Date());
    const current = s.lastWinDay >= today - 1 ? s.streak : 0;
    const grid = el('div', 'stat-grid');
    [[s.played, 'Played'], [s.played ? Math.round(100 * s.wins / s.played) : 0, 'Win %'], [current, 'Streak'], [s.best, 'Best streak']].forEach(function (p) {
      const box = el('div', 'stat');
      box.append(el('span', 'num', String(p[0])), el('span', 'lbl', p[1]));
      grid.appendChild(box);
    });
    parent.appendChild(grid);
    const dist = el('div', 'dist');
    dist.appendChild(el('h3', null, 'Solved in this many points'));
    const counts = [];
    for (let k = 1; k <= 6; k++) counts.push(s.dist[k] || 0);
    const max = Math.max.apply(null, counts.concat([1]));
    counts.forEach(function (c, idx) {
      const row = el('div', 'dist-row');
      const bar = el('span', 'bar' + (highlight === idx + 1 ? ' now' : ''), String(c));
      bar.style.width = Math.max(8, Math.round(100 * c / max)) + '%';
      row.append(el('span', null, idx === 5 ? '6+' : String(idx + 1)), bar);
      dist.appendChild(row);
    });
    parent.appendChild(dist);
  }

  function shareUrl() {
    if (!/^https?:$/.test(location.protocol)) return '';
    return location.origin + location.pathname + (mode === 'daily' ? '' : '#case-' + number);
  }
  function shareText() {
    const squares = [];
    st.log.forEach(function (x) {
      if (x === 'a') squares.push('\uD83D\uDFE8');
      else if (x === 'x') squares.push('\uD83D\uDFE5', '\uD83D\uDFE5');
      else if (x === 'w') squares.push('\uD83D\uDFE9');
      else if (x === 'l') squares.push('\u2B1B');
    });
    const head = mode === 'practice'
      ? 'Nine Suspects, practice case ' + number + ' (' + cs.difficulty + ')'
      : 'Nine Suspects No. ' + number + ' (' + cs.difficulty + ')';
    const lines = [head, st.status === 'won' ? E.rating(pointsNow()) + ': ' + plural(pointsNow(), 'point') : 'The culprit got away', squares.join('')];
    const url = shareUrl();
    if (url) lines.push(url);
    return lines.join('\n');
  }
  function copyShare(pre, btn) {
    const label = btn.textContent;
    const done = function (text) { btn.textContent = text; setTimeout(function () { btn.textContent = label; }, 2500); };
    const fallback = function () {
      try { const r = document.createRange(); r.selectNodeContents(pre); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) { /* ignore */ }
      done('Selected. Copy it now');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pre.textContent).then(function () { done('Copied'); }, fallback);
    else fallback();
  }

  function openResult() {
    openDialog(function (body) {
      const won = st.status === 'won';
      const pts = pointsNow();
      body.appendChild(heading(won ? 'Case closed' : 'The culprit got away'));
      if (won) {
        const line = el('p', 'rating-line');
        line.append(el('span', 'rating', E.rating(pts)), el('span', 'pts', plural(pts, 'point')));
        body.appendChild(line);
        body.appendChild(el('p', null, plural(st.asked.length, 'witness', 'witnesses').replace('witnesss', 'witnesses') + ' questioned, ' + plural(st.wrong.length, 'wrong accusation') + '.'));
      } else {
        body.appendChild(el('p', null, 'Three wrong accusations. The culprit was suspect ' + (cs.culprit + 1) + '.'));
      }
      body.appendChild(el('p', 'culprit-line', 'Suspect ' + (cs.culprit + 1) + ' ' + joinList(E.describe(cs.suspects[cs.culprit])) + '.'));
      const names = cs.fastest.map(function (a) { return 'the ' + E.ATTRS[a].witness; });
      body.appendChild(el('p', 'route', won && pts === cs.par
        ? 'You found the fastest route: ' + joinList(names) + '.'
        : 'Fastest route: ' + joinList(names) + ' (' + plural(cs.par, 'point') + ').'));
      const pre = el('pre', 'share', shareText());
      body.appendChild(pre);
      const actions = el('div', 'dlg-actions');
      if (navigator.share) {
        actions.appendChild(button('Share', 'primary', function () {
          navigator.share({ text: pre.textContent }).catch(function () { /* share cancelled */ });
        }));
      }
      const copy = button('Copy result', navigator.share ? '' : 'primary', function () { copyShare(pre, copy); });
      actions.append(copy, button('Practice case', '', function () { closeDialog(); startPractice(); }));
      body.appendChild(actions);
      if (mode === 'daily') {
        statsBlock(body, won ? Math.min(pts, 6) : 0);
        const next = el('p', 'next');
        body.appendChild(next);
        const tick = function () {
          const now = new Date();
          if (E.dayNumber(now) !== number) { next.textContent = 'A new case is ready. Reload to play it.'; return; }
          const end = new Date(now); end.setHours(24, 0, 0, 0);
          const s = Math.max(0, Math.floor((end - now) / 1000));
          next.textContent = 'Next case in ' + pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
        };
        tick();
        timer = setInterval(tick, 1000);
      }
    });
  }
  function openStats() {
    openDialog(function (body) {
      body.appendChild(heading('Your record'));
      statsBlock(body, 0);
      body.appendChild(el('p', 'next', 'Results are kept in this browser only.'));
    });
  }
  function openHelp() {
    openDialog(function (body) {
      body.appendChild(heading('How to play'));
      body.appendChild(el('p', 'lead', 'One of nine suspects is the culprit. Find out who.'));
      const list = el('ul', 'help-list');
      [
        'Question a witness. Each one tells you one thing about the culprit, and suspects who do not fit are ruled out for you.',
        'Every witness you question costs 1 point. Every wrong accusation costs 2. Fewer points is better.',
        'Some witnesses are not sure and give two options. The culprit is always one of them.',
        'Look at who is left and ask the witness who can tell them apart.',
        'Three wrong accusations and the culprit gets away. There is a new case every day, the same for everyone.',
      ].forEach(function (t) { list.appendChild(el('li', null, t)); });
      body.appendChild(list);
      body.appendChild(button('Start investigating', 'primary', closeDialog));
    });
    store.set(KEY_HELP, 1);
  }
  function openPast() {
    openDialog(function (body) {
      body.appendChild(heading('Past cases'));
      const today = E.dayNumber(new Date());
      if (today < 2) { body.appendChild(el('p', null, 'There are no earlier cases yet. Come back tomorrow.')); return; }
      body.appendChild(el('p', 'next', 'Play any earlier case. These do not count towards your streak.'));
      const grid = el('div', 'past-grid');
      for (let n = today - 1; n >= Math.max(1, today - 29); n--) {
        const saved = store.get(keyCase(n));
        const ok = validSaved(saved);
        const cls = ok && saved.status === 'won' ? ' won' : ok && saved.status === 'lost' ? ' lost' : '';
        const sub = ok && saved.status === 'won' ? 'Solved in ' + E.points(saved.asked.length, saved.wrong.length)
          : ok && saved.status === 'lost' ? 'Got away'
          : E.DIFFICULTY[E.unsureFor(n)];
        const b = el('button', 'past-btn' + cls);
        b.type = 'button';
        b.append(el('span', 'n', String(n)), el('span', 's', sub));
        b.setAttribute('aria-label', 'Case ' + n + ', ' + sub);
        b.addEventListener('click', function () { closeDialog(); startCase(n); window.scrollTo(0, 0); });
        grid.appendChild(b);
      }
      body.appendChild(grid);
    });
  }

  function startPractice() {
    startCase(E.PRACTICE_MIN + Math.floor(Math.random() * 900000));
    window.scrollTo(0, 0);
  }

  /* ---------- Wiring ---------- */
  cards.addEventListener('click', function (e) {
    const b = e.target.closest('button.wcard');
    if (b && b.dataset.attr) ask(b.dataset.attr);
  });
  wall.addEventListener('click', function (e) {
    const b = e.target.closest('.pick');
    if (b) select(parseInt(b.dataset.i, 10));
  });
  btnAccuse.addEventListener('click', accuse);
  btnPractice.addEventListener('click', startPractice);
  btnPast.addEventListener('click', openPast);
  btnDaily.addEventListener('click', function () { startCase(E.dayNumber(new Date())); window.scrollTo(0, 0); });
  $('#btnHelp').addEventListener('click', openHelp);
  $('#btnStats').addEventListener('click', openStats);
  $('#dlgClose').addEventListener('click', closeDialog);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDialog(); });
  dlg.addEventListener('close', stopCountdown);

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return;
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (e.key >= '1' && e.key <= '9') select(parseInt(e.key, 10) - 1);
    else if (e.key === 'Enter' && st.status === 'playing' && st.selected != null && !(t && t.tagName === 'BUTTON')) accuse();
  });
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', function () {
    // The page was left open past midnight: move to the new daily case.
    if (document.visibilityState === 'visible' && mode === 'daily' && E.dayNumber(new Date()) !== number) { closeDialog(); route(); }
  });

  route();
  if (!store.get(KEY_HELP) && mode === 'daily' && !st.asked.length) openHelp();
})();
