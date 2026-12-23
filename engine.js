/* Nine Suspects: game engine. Pure logic, no DOM. Runs in browsers and Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SUSPECT_COUNT = 9;
  const MAX_STRIKES = 3;
  const WRONG_COST = 2;
  const EPOCH = Date.UTC(2026, 0, 1); // case no. 1
  const PRACTICE_MIN = 100000; // shared practice cases live above every daily case number
  const SKINS = ['#f2c9a0', '#e0a97a', '#c68a5b', '#a56a43', '#7c4a2d'];
  const DIFFICULTY = ['Easy', 'Medium', 'Hard', 'Expert'];
  // How many witnesses are unsure, by weekday (0 = Sunday).
  const UNSURE_BY_WEEKDAY = [2, 0, 0, 1, 1, 2, 3];

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // One witness per attribute, in the order they appear on screen.
  const ORDER = ['coat', 'hair', 'hat', 'glasses', 'hold'];
  const ATTRS = {
    coat: {
      witness: 'tailor', topic: 'the coat',
      values: ['red', 'blue', 'green', 'yellow', 'purple'],
      lines: { any: [v => `A ${v} coat. I'd know the cloth anywhere.`, v => `${cap(v)}, collar to hem. No doubt.`] },
      pair: (a, b) => `${cap(a)} or ${b}. Couldn't say which.`,
      short: v => v,
      phrase: v => v + ' coat',
    },
    hair: {
      witness: 'barber', topic: 'the hair',
      values: ['black', 'brown', 'blonde', 'gray'],
      lines: { any: [v => `${cap(v)} hair. I got a good look.`, v => `Hair was ${v}. I notice hair.`] },
      pair: (a, b) => `${cap(a)} or ${b} hair. Couldn't say which.`,
      short: v => v,
      phrase: v => v + ' hair',
    },
    hat: {
      witness: 'hatter', topic: 'headwear',
      values: ['none', 'cap', 'tophat', 'beanie'],
      lines: {
        none: ['No hat at all.', 'Bareheaded. Not a hat in sight.'],
        cap: ['A cap, pulled low.', 'A flat cap. Teal, I think.'],
        tophat: ['A top hat, tall as a chimney.', 'A top hat. Very fancy.'],
        beanie: ['A knitted beanie.', 'A woolly beanie, orange as a carrot.'],
      },
      pair: (a, b) => `${cap(a)} or ${b}. Couldn't say which.`,
      short: v => ({ none: 'no hat', cap: 'a cap', tophat: 'a top hat', beanie: 'a beanie' })[v],
      phrase: v => ({ none: 'no hat', cap: 'a cap', tophat: 'a top hat', beanie: 'a beanie' })[v],
    },
    glasses: {
      witness: 'optician', topic: 'eyewear',
      values: ['yes', 'no'],
      lines: {
        yes: ['Glasses. Round ones.', 'Spectacles. Definitely spectacles.'],
        no: ['No glasses.', 'Bare-faced. No spectacles.'],
      },
      pair: null,
      phrase: v => (v === 'yes' ? 'glasses' : 'no glasses'),
    },
    hold: {
      witness: 'porter', topic: 'what they carried',
      values: ['nothing', 'umbrella', 'briefcase', 'flower'],
      lines: {
        nothing: ['Empty-handed.', 'Nothing in their hands.'],
        umbrella: ["An umbrella. It wasn't even raining.", 'They carried an umbrella.'],
        briefcase: ['A briefcase, held tight.', 'They had a briefcase.'],
        flower: ['A flower, of all things.', 'They were holding a flower.'],
      },
      pair: (a, b) => `${cap(a)} or ${b}. Couldn't say which.`,
      short: v => ({ nothing: 'empty hands', umbrella: 'an umbrella', briefcase: 'a briefcase', flower: 'a flower' })[v],
      phrase: v => ({ nothing: 'empty hands', umbrella: 'an umbrella', briefcase: 'a briefcase', flower: 'a flower' })[v],
    },
  };
  const UNSURE_ELIGIBLE = ['coat', 'hair', 'hat', 'hold'];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  function shuffled(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // Each case draws a smaller pool of values per trait, so no single question gives too much away.
  const DEFAULT_POOL = { coat: 3, hair: 3, hat: 3, glasses: 2, hold: 3 };
  function makePools(rng, sizes) {
    const pools = {};
    for (const k of ORDER) pools[k] = shuffled(rng, ATTRS[k].values).slice(0, sizes[k]);
    return pools;
  }

  function makeSuspects(rng, pools) {
    const seen = new Set();
    const out = [];
    while (out.length < SUSPECT_COUNT) {
      const s = {};
      for (const k of ORDER) s[k] = pick(rng, pools[k]);
      const key = ORDER.map(k => s[k]).join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      s.skin = pick(rng, SKINS);
      out.push(s);
    }
    return out;
  }

  const fits = (s, st) => st.allowed.indexOf(s[st.attr]) !== -1;

  function consistent(cs, asked) {
    const out = [];
    cs.suspects.forEach((s, i) => {
      if (asked.every(a => fits(s, cs.statements[a]))) out.push(i);
    });
    return out;
  }

  function subsets(n) {
    const out = [];
    for (let m = 1; m < (1 << n); m++) {
      const set = [];
      for (let b = 0; b < n; b++) if (m & (1 << b)) set.push(ORDER[b]);
      out.push(set);
    }
    return out.sort((a, b) => a.length - b.length);
  }
  const ALL_SUBSETS = subsets(ORDER.length);

  function buildStatements(rng, suspects, culpritIdx, unsure, pools) {
    const culprit = suspects[culpritIdx];
    const unsureSet = new Set(shuffled(rng, UNSURE_ELIGIBLE).slice(0, unsure));
    const statements = {};
    for (const attr of ORDER) {
      const def = ATTRS[attr];
      const truth = culprit[attr];
      if (unsureSet.has(attr)) {
        let pool = pools[attr].filter(v => v !== truth && suspects.some((s, i) => i !== culpritIdx && s[attr] === v));
        if (!pool.length) pool = pools[attr].filter(v => v !== truth);
        const decoy = pick(rng, pool);
        const pair = shuffled(rng, [truth, decoy]);
        statements[attr] = { attr, allowed: [truth, decoy], unsure: true, text: def.pair(def.short(pair[0]), def.short(pair[1])) };
      } else {
        const bank = def.lines.any || def.lines[truth];
        const line = pick(rng, bank);
        statements[attr] = { attr, allowed: [truth], unsure: false, text: typeof line === 'function' ? line(truth) : line };
      }
    }
    return statements;
  }

  function solveFastest(cs) {
    let best = null;
    for (const set of ALL_SUBSETS) {
      const left = consistent(cs, set);
      if (left.length === 1 && left[0] === cs.culprit) {
        if (!best) best = { size: set.length, sets: [] };
        if (set.length === best.size) best.sets.push(set); else break;
      }
    }
    return best;
  }

  function makeCase(seed, unsure, sizes) {
    unsure = Math.max(0, Math.min(3, unsure | 0));
    sizes = sizes || DEFAULT_POOL;
    for (let attempt = 0; attempt < 400; attempt++) {
      const rng = mulberry32((Math.imul(seed, 7919) + Math.imul(attempt, 104729) + 12345) >>> 0);
      const pools = makePools(rng, sizes);
      const suspects = makeSuspects(rng, pools);
      const culprit = Math.floor(rng() * SUSPECT_COUNT);
      const statements = buildStatements(rng, suspects, culprit, unsure, pools);
      const cs = { seed, suspects, culprit, statements, unsure, pools, difficulty: DIFFICULTY[unsure] };
      const everyone = consistent(cs, ORDER);
      if (everyone.length !== 1) continue;
      const best = solveFastest(cs);
      cs.par = best.size;
      cs.fastest = best.sets[0];
      return cs;
    }
    throw new Error('Could not build case ' + seed);
  }

  function weekdayOf(n) { return new Date(EPOCH + (n - 1) * 86400000).getUTCDay(); }
  function unsureFor(n) { return n >= PRACTICE_MIN ? n % 4 : UNSURE_BY_WEEKDAY[weekdayOf(n)]; }
  function caseFor(n) { return makeCase(n, unsureFor(n)); }
  function dayNumber(date) {
    return Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH) / 86400000) + 1;
  }
  const isPractice = n => n >= PRACTICE_MIN;

  const points = (asked, wrong) => asked + WRONG_COST * wrong;

  // Titles by points. Lower is better. Calibrated by tests/sim.js.
  const RATINGS = [
    { max: 1, title: 'Psychic' },
    { max: 2, title: 'Sherlock' },
    { max: 3, title: 'Inspector' },
    { max: 4, title: 'Detective' },
    { max: 5, title: 'Constable' },
    { max: Infinity, title: 'Rookie' },
  ];
  function rating(pts) {
    for (const r of RATINGS) if (pts <= r.max) return r.title;
    return 'Rookie';
  }

  const describe = s => [
    ATTRS.hat.phrase(s.hat) === 'no hat' ? 'is bareheaded' : 'is wearing ' + ATTRS.hat.phrase(s.hat),
    s.glasses === 'yes' ? 'is wearing glasses' : 'is not wearing glasses',
    'is in a ' + s.coat + ' coat',
    'has ' + s.hair + ' hair',
    s.hold === 'nothing' ? 'is empty-handed' : 'is carrying ' + ATTRS.hold.phrase(s.hold),
  ];

  return {
    SUSPECT_COUNT, MAX_STRIKES, WRONG_COST, PRACTICE_MIN, DIFFICULTY, ORDER, ATTRS,
    makeCase, caseFor, consistent, dayNumber, weekdayOf, unsureFor, isPractice,
    points, rating, RATINGS, describe, fits,
  };
});
