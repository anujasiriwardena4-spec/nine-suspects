/* Nine Suspects: Case Points and the shop catalogue. Shared by the browser and the server (the server is the one that counts).
   Everything here is cosmetic. Nothing in the shop changes a case, a clue or a rating. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Shop = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WELCOME = 100;            // given to every account once
  const BANK_CAP = 300;           // most a guest can carry over when they sign up
  const PRACTICE_DAILY_CAP = 5;   // practice solves that pay out per day

  const KINDS = [
    { key: 'wall', label: 'Walls', blurb: 'The wall behind the lineup.' },
    { key: 'stamp', label: 'Stamps', blurb: 'The GUILTY stamp.' },
    { key: 'badge', label: 'Badges', blurb: 'An icon beside your name.' },
    { key: 'title', label: 'Titles', blurb: 'A line under your name on the leaderboard.' },
  ];
  const DEFAULTS = { wall: 'case-room', stamp: 'classic', badge: 'no-badge', title: 'no-title' };

  const ITEMS = [
    { id: 'case-room', kind: 'wall', name: 'Case room', price: 0, note: 'The plain police wall.' },
    { id: 'alley', kind: 'wall', name: 'Rainy alley', price: 300, note: 'Night, wet brick, a light somewhere.' },
    { id: 'study', kind: 'wall', name: 'Oak study', price: 300, note: 'Panelled wood and a green lamp.' },
    { id: 'board', kind: 'wall', name: 'Evidence board', price: 450, note: 'Cork and red string.' },
    { id: 'neon', kind: 'wall', name: 'Neon precinct', price: 600, note: 'Late shift under the signs.' },

    { id: 'classic', kind: 'stamp', name: 'Classic red', price: 0, note: 'The usual.' },
    { id: 'gold', kind: 'stamp', name: 'Gold foil', price: 150, note: 'For a case worth framing.' },
    { id: 'ink', kind: 'stamp', name: 'Ink blue', price: 150, note: 'Filed in triplicate.' },
    { id: 'jade', kind: 'stamp', name: 'Jade seal', price: 200, note: 'Approved by the commissioner.' },

    { id: 'no-badge', kind: 'badge', name: 'No badge', price: 0, note: '' },
    { id: 'magnifier', kind: 'badge', name: 'Magnifier', price: 200, note: 'Looks closer.' },
    { id: 'fedora', kind: 'badge', name: 'Fedora', price: 250, note: 'Never takes it off.' },
    { id: 'key', kind: 'badge', name: 'Skeleton key', price: 250, note: 'Opens any alibi.' },
    { id: 'print', kind: 'badge', name: 'Fingerprint', price: 350, note: 'Left at the scene on purpose.' },
    { id: 'star', kind: 'badge', name: 'Gold star', price: 500, note: 'Top of the class.' },

    { id: 'no-title', kind: 'title', name: 'No title', price: 0, note: '' },
    { id: 'armchair', kind: 'title', name: 'Armchair Sleuth', price: 150, note: '' },
    { id: 'bloodhound', kind: 'title', name: 'The Bloodhound', price: 250, note: '' },
    { id: 'night-owl', kind: 'title', name: 'Night Owl', price: 250, note: '' },
    { id: 'closer', kind: 'title', name: 'Case Closer', price: 400, note: '' },
  ];

  const byId = id => ITEMS.find(i => i.id === id) || null;
  const ofKind = k => ITEMS.filter(i => i.kind === k);
  const isDefault = id => Object.keys(DEFAULTS).some(k => DEFAULTS[k] === id);
  // true when `id` is a real item of that kind that the player may wear (free default or owned)
  const canWear = (kind, id, own) => { const it = byId(id); return !!it && it.kind === kind && (it.price === 0 || (own || []).indexOf(id) >= 0); };

  // Points for a finished case. The server uses this for signed-in players; the browser uses it to show guests what they would have earned.
  function earn(kind, o) {
    o = o || {};
    if (kind === 'daily') return o.correct ? 60 + (o.tries <= 1 ? 40 : 0) + (o.clues ? 0 : 20) : 10;
    if (kind === 'practice') return o.correct ? 10 : 0;
    if (kind === 'ranked') return o.forfeit ? 0 : o.correct ? 30 + Math.round((o.rating || 1000) / 50) : 5;
    return 0;
  }

  // 24 x 24 line icons for the badges, drawn in currentColor.
  const BADGE_PATHS = {
    magnifier: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/>',
    fedora: '<path d="M3 17h18"/><path d="M6 17c0-6 2-10 6-10s6 4 6 10"/><path d="M6.4 13.5h11.2"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4M15 12v3"/>',
    print: '<path d="M5 12a7 7 0 0 1 14 0v2"/><path d="M8.5 12a3.5 3.5 0 0 1 7 0v3a8 8 0 0 1-1.2 3.6"/><path d="M12 12v3.5a9 9 0 0 1-2 5"/><path d="M5 15.5a12 12 0 0 1-.5 3"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  };
  function badgeSvg(id, size) {
    const p = BADGE_PATHS[id];
    if (!p) return '';
    const s = size || 18;
    return '<svg class="bdg" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }

  return { WELCOME, BANK_CAP, PRACTICE_DAILY_CAP, KINDS, DEFAULTS, ITEMS, byId, ofKind, isDefault, canWear, earn, badgeSvg };
});
