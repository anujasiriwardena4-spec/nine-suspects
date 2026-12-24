/* Nine Suspects: rules shared by the browser and the server (ranks, rating maths, schedule). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EPOCH = Date.UTC(2026, 0, 1); // daily case no. 1
  const START_MMR = 1000;
  const FLOOR_MMR = 100;
  const SHERLOCK = 2000;
  const MAX_TRIES = { daily: 2, practice: 2, ranked: 1 };

  // MMR titles. 2000 is the top rung: Sherlock.
  const TITLES = [
    { min: 0, name: 'Rookie' },
    { min: 900, name: 'Constable' },
    { min: 1200, name: 'Detective' },
    { min: 1500, name: 'Inspector' },
    { min: 1800, name: 'Chief Inspector' },
    { min: SHERLOCK, name: 'Sherlock' },
  ];
  function titleFor(mmr) {
    let t = TITLES[0];
    for (const x of TITLES) if (mmr >= x.min) t = x;
    return t.name;
  }
  function nextTitle(mmr) {
    for (const x of TITLES) if (mmr < x.min) return x;
    return null;
  }

  // Practice tiers: the target case rating for each.
  const TIERS = [
    { key: 1, name: 'Constable', target: 1000 },
    { key: 2, name: 'Detective', target: 1350 },
    { key: 3, name: 'Inspector', target: 1650 },
    { key: 4, name: 'Chief Inspector', target: 1950 },
    { key: 5, name: 'Sherlock', target: 2250 },
    { key: 6, name: 'Legend', target: 2550 },
  ];

  // Daily case difficulty by UTC weekday (0 = Sunday). Gets harder through the week.
  const DAILY_TARGET = [2150, 1000, 1150, 1350, 1550, 1750, 1950];
  const weekdayOf = n => new Date(EPOCH + (n - 1) * 86400000).getUTCDay();
  const dailyTarget = n => DAILY_TARGET[weekdayOf(n)];
  const dayNumberUTC = ms => Math.floor((ms - EPOCH) / 86400000) + 1;
  function dayNumber(date) {
    return Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH) / 86400000) + 1;
  }

  // Elo against the case's rating. score: 1 solved first try, 0.5 second try, 0 failed.
  const expected = (player, caseRating) => 1 / (1 + Math.pow(10, (caseRating - player) / 400));
  const kFactor = played => (played < 20 ? 48 : 32);
  const delta = (player, caseRating, score, played) => Math.round(kFactor(played) * (score - expected(player, caseRating)));
  const applyDelta = (player, d) => Math.max(FLOOR_MMR, player + d);
  const scoreFor = (correct, tries) => (!correct ? 0 : tries <= 1 ? 1 : 0.5);

  return {
    EPOCH, START_MMR, FLOOR_MMR, SHERLOCK, MAX_TRIES, TITLES, TIERS, DAILY_TARGET,
    titleFor, nextTitle, weekdayOf, dailyTarget, dayNumberUTC, dayNumber,
    expected, kFactor, delta, applyDelta, scoreFor,
  };
});
