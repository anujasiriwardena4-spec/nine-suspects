/* Nine Suspects: suspect and witness artwork, as SVG strings. Runs in browsers and Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Figures = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COAT = { red: '#c0392b', blue: '#2f6db5', green: '#2f8a5b', yellow: '#e2b52c', purple: '#7a4fa3' };
  const HAIR = { black: '#1b1b1f', brown: '#6a4429', blonde: '#e1c36e', gray: '#b8bcc4' };
  const CAP = '#2a8c8c';
  const BEANIE = '#e07a2f';

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round((n >> 16) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  // A suspect, drawn so that every trait can be read by eye. Hair sits behind the head so it
  // stays visible at the sides even when a hat covers the top.
  function suspect(s) {
    const skin = s.skin, skinD = shade(skin, 0.86);
    const coat = COAT[s.coat], hair = HAIR[s.hair], hairD = shade(hair, 0.68);
    const o = ['<svg class="figure" viewBox="0 0 100 130" aria-hidden="true" focusable="false">'];
    o.push('<path d="M8 130C8 98 28 90 50 90S92 98 92 130Z" fill="' + coat + '" stroke="' + shade(coat, 0.7) + '" stroke-width="1.2"/>');
    if (s.hold === 'umbrella') {
      o.push('<path d="M85 130V86" stroke="#2a2d36" stroke-width="3" stroke-linecap="round"/><path d="M72 90Q85 64 98 90Z" fill="#4b5263"/>');
    } else if (s.hold === 'briefcase') {
      o.push('<rect x="60" y="108" width="36" height="22" rx="2.5" fill="#7b4e2c"/><path d="M71 108v-5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5" fill="none" stroke="#573519" stroke-width="3"/><rect x="75" y="116" width="8" height="5" fill="#d6b24a"/>');
    } else if (s.hold === 'flower') {
      o.push('<path d="M17 130V102" stroke="#3f8f4f" stroke-width="2.6" stroke-linecap="round"/><path d="M17 118q-8-2-9-9q8 0 9 9Z" fill="#4aa35c"/>');
      [[0, -5], [4.7, -1.5], [2.9, 4], [-2.9, 4], [-4.7, -1.5]].forEach(function (p) {
        o.push('<circle cx="' + (17 + p[0]) + '" cy="' + (97 + p[1]) + '" r="3.6" fill="#ec6f8e"/>');
      });
      o.push('<circle cx="17" cy="97" r="3" fill="#f6cf4a"/>');
    }
    o.push('<rect x="43" y="74" width="14" height="20" rx="4" fill="' + skinD + '"/>');
    o.push('<path d="M40 92L50 111L60 92Z" fill="#eef0ea"/><path d="M40 92L50 111L60 92" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>');
    o.push('<path d="M24 60C20 30 36 21 50 21S80 30 76 60L76 74Q76 80 70 80L30 80Q24 80 24 74Z" fill="' + hair + '" stroke="' + hairD + '" stroke-width="1.2"/>');
    o.push('<circle cx="29" cy="58" r="4" fill="' + skin + '"/><circle cx="71" cy="58" r="4" fill="' + skin + '"/>');
    o.push('<ellipse cx="50" cy="56" rx="21" ry="24" fill="' + skin + '"/>');
    o.push('<path d="M28.5 56C25 30 40 26 50 26S75 30 71.5 56C69 46 63 40 50 40S31 46 28.5 56Z" fill="' + hair + '"/>');
    o.push('<circle cx="42" cy="58" r="2.4" fill="#1b1b1f"/><circle cx="58" cy="58" r="2.4" fill="#1b1b1f"/>');
    o.push('<path d="M50 60q-3 6 0 8" fill="none" stroke="' + skinD + '" stroke-width="1.6" stroke-linecap="round"/>');
    o.push('<path d="M43 71Q50 76 57 71" fill="none" stroke="#6b2d25" stroke-width="2" stroke-linecap="round"/>');
    if (s.glasses === 'yes') {
      o.push('<circle cx="42" cy="58" r="7.5" fill="rgba(255,255,255,.2)" stroke="#15151a" stroke-width="2"/><circle cx="58" cy="58" r="7.5" fill="rgba(255,255,255,.2)" stroke="#15151a" stroke-width="2"/><path d="M49.5 58h1M34.5 58L29 57M65.5 58L71 57" stroke="#15151a" stroke-width="2"/>');
    }
    if (s.hat === 'cap') {
      o.push('<path d="M28 44C28 24 72 24 72 44Z" fill="' + CAP + '"/><path d="M46 43H82Q85 50 76 50H46Z" fill="' + shade(CAP, 0.74) + '"/>');
    } else if (s.hat === 'tophat') {
      o.push('<rect x="33" y="6" width="34" height="32" rx="2" fill="#17171c"/><rect x="33" y="28" width="34" height="6" fill="#8b1e2d"/><rect x="24" y="36" width="52" height="6" rx="3" fill="#17171c"/>');
    } else if (s.hat === 'beanie') {
      o.push('<path d="M28 46C28 20 72 20 72 46Z" fill="' + BEANIE + '"/><rect x="27" y="40" width="46" height="9" rx="4.5" fill="' + shade(BEANIE, 0.8) + '"/><circle cx="50" cy="19" r="5.5" fill="' + shade(BEANIE, 0.8) + '"/>');
    }
    o.push('</svg>');
    return o.join('');
  }

  // Witness icons on a 24 x 24 grid, drawn with currentColor.
  const ICONS = {
    coat: '<path d="M9 3 4 6v4l3 1v9h10v-9l3-1V6l-5-3-3 4z"/>',
    hair: '<rect x="3" y="7" width="18" height="5" rx="1.2"/><path d="M6 12v6M9 12v6M12 12v6M15 12v6M18 12v6"/>',
    hat: '<path d="M7 14.5v-9c0-.6.4-1 1-1h8c.6 0 1 .4 1 1v9M7 11h10"/><rect x="3" y="14.5" width="18" height="4" rx="2"/>',
    glasses: '<circle cx="7" cy="13" r="3.6"/><circle cx="17" cy="13" r="3.6"/><path d="M10.6 13h2.8M3.4 12 2 9M20.6 12 22 9"/>',
    hold: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13h18"/>',
  };
  function icon(attr) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + ICONS[attr] + '</svg>';
  }

  return { suspect, icon, COAT, HAIR, CAP, BEANIE, shade };
});
