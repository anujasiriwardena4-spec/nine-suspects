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
    const n = parseInt(hex.slice(1), 16), c = v => Math.max(0, Math.min(255, Math.round(v)));
    const r = c((n >> 16) * f), g = c(((n >> 8) & 255) * f), b = c((n & 255) * f);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  let uid = 0;
  function lin(id, a, b, x2, y2) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (x2 || 1) + '" y2="' + (y2 || 1) + '"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>';
  }

  // A suspect, drawn so that every trait can be read by eye. Hair sits behind the head so it
  // stays visible at the sides even when a hat covers the top. Light comes from the top left.
  function suspect(s) {
    const id = 'g' + (++uid);
    const skin = s.skin, skinD = shade(skin, 0.84), skinL = shade(skin, 1.1);
    const coat = COAT[s.coat], hair = HAIR[s.hair], hairD = shade(hair, 0.68), hairL = shade(hair, 1.6);
    const o = ['<svg class="figure" viewBox="0 0 100 130" aria-hidden="true" focusable="false">'];
    o.push('<defs>' + lin(id + 'c', shade(coat, 1.16), shade(coat, 0.8)) + lin(id + 'h', shade(hair, 1.12), shade(hair, 0.82)) +
      '<radialGradient id="' + id + 'f" cx=".38" cy=".32" r=".85"><stop offset="0" stop-color="' + skinL + '"/><stop offset=".55" stop-color="' + skin + '"/><stop offset="1" stop-color="' + skinD + '"/></radialGradient>' +
      '</defs>');
    // coat, lapels and shoulder light
    o.push('<path d="M8 130C8 98 28 90 50 90S92 98 92 130Z" fill="url(#' + id + 'c)" stroke="' + shade(coat, 0.62) + '" stroke-width="1.2"/>');
    o.push('<path d="M14 120C16 104 28 96 40 94" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="2.6" stroke-linecap="round"/>');
    // held items sit in front of the coat
    if (s.hold === 'umbrella') {
      o.push('<path d="M85 130V88" stroke="#1e2028" stroke-width="3" stroke-linecap="round"/><path d="M85 130v-4" stroke="#8a8f9c" stroke-width="3" stroke-linecap="round"/>');
      o.push('<defs>' + lin(id + 'u', '#6a7388', '#3a4152') + '</defs><path d="M71 91Q85 62 99 91Q92 87 85 91Q78 87 71 91Z" fill="url(#' + id + 'u)"/><path d="M85 91V70M78 90Q80 78 85 70M92 90Q90 78 85 70" fill="none" stroke="rgba(0,0,0,.28)" stroke-width=".8"/>');
    } else if (s.hold === 'briefcase') {
      o.push('<defs>' + lin(id + 'b', '#9a6a3d', '#5e3a1d', 0, 1) + '</defs><rect x="60" y="108" width="36" height="22" rx="2.5" fill="url(#' + id + 'b)" stroke="#3f2713" stroke-width="1"/><path d="M71 108v-5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5" fill="none" stroke="#573519" stroke-width="3"/><path d="M62 114H94" stroke="rgba(0,0,0,.25)" stroke-width="1" stroke-dasharray="2 1.6"/><rect x="75" y="116" width="8" height="5" rx="1" fill="#e2c05a" stroke="#8d6f1f" stroke-width=".6"/><path d="M62 110h30" stroke="#fff" stroke-opacity=".22" stroke-width="1.2"/>');
    } else if (s.hold === 'flower') {
      o.push('<path d="M17 130V102" stroke="#2f7a3f" stroke-width="2.6" stroke-linecap="round"/><path d="M17 118q-8-2-9-9q8 0 9 9Z" fill="#4aa35c" stroke="#2f7a3f" stroke-width=".7"/>');
      [[0, -5], [4.7, -1.5], [2.9, 4], [-2.9, 4], [-4.7, -1.5]].forEach(function (p) {
        o.push('<circle cx="' + (17 + p[0]) + '" cy="' + (97 + p[1]) + '" r="3.6" fill="#ec6f8e" stroke="#b9476a" stroke-width=".6"/>');
      });
      o.push('<circle cx="17" cy="97" r="3" fill="#f6cf4a" stroke="#c49a1b" stroke-width=".6"/>');
    }
    // neck, shirt, lapels, button
    o.push('<rect x="43" y="74" width="14" height="20" rx="4" fill="' + skinD + '"/>');
    o.push('<ellipse cx="50" cy="80" rx="13" ry="5" fill="#000" opacity=".2"/>');
    o.push('<path d="M40 92L50 111L60 92Z" fill="#f2f3ee"/><path d="M45 94L50 111L55 94Z" fill="#000" opacity=".06"/><path d="M40 92L50 111L60 92" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="1.4"/>');
    o.push('<path d="M38 91L47 112L30 104L26 97Z" fill="#000" opacity=".16"/><path d="M62 91L53 112L70 104L74 97Z" fill="#000" opacity=".16"/>');
    o.push('<circle cx="50" cy="122" r="1.9" fill="' + shade(coat, 0.55) + '"/><circle cx="49.4" cy="121.4" r=".6" fill="#fff" opacity=".5"/>');
    // hair behind the head, then ears and face
    o.push('<path d="M24 60C20 30 36 21 50 21S80 30 76 60L76 74Q76 80 70 80L30 80Q24 80 24 74Z" fill="url(#' + id + 'h)" stroke="' + hairD + '" stroke-width="1.2"/>');
    o.push('<circle cx="29" cy="58" r="4" fill="' + skinD + '"/><circle cx="71" cy="58" r="4" fill="' + skinD + '"/><circle cx="29.6" cy="58.4" r="1.7" fill="#000" opacity=".16"/><circle cx="70.4" cy="58.4" r="1.7" fill="#000" opacity=".16"/>');
    o.push('<ellipse cx="50" cy="56" rx="21" ry="24" fill="url(#' + id + 'f)"/>');
    o.push('<path d="M28.5 56C25 30 40 26 50 26S75 30 71.5 56C69 46 63 40 50 40S31 46 28.5 56Z" fill="url(#' + id + 'h)"/>');
    o.push('<path d="M34 34C41 28 53 26 63 31" fill="none" stroke="' + hairL + '" stroke-opacity=".42" stroke-width="2.4" stroke-linecap="round"/>');
    // face: brows, eyes, nose, cheeks, mouth
    o.push('<path d="M36.5 52Q41.5 49.5 46.5 51.5M53.5 51.5Q58.5 49.5 63.5 52" fill="none" stroke="' + hairD + '" stroke-width="2" stroke-linecap="round"/>');
    [42, 58].forEach(function (x) {
      o.push('<ellipse cx="' + x + '" cy="58" rx="3.6" ry="2.8" fill="#fbfbf7" stroke="rgba(0,0,0,.28)" stroke-width=".6"/><circle cx="' + x + '" cy="58" r="2.2" fill="#3a2a1f"/><circle cx="' + x + '" cy="58" r="1.1" fill="#0e0e10"/><circle cx="' + (x - .8) + '" cy="57.2" r=".7" fill="#fff"/>');
    });
    o.push('<path d="M50 60q-3.4 6.4 0 8.2" fill="none" stroke="' + skinD + '" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="48.6" cy="63" rx="1.1" ry="2.3" fill="' + skinL + '" opacity=".7"/>');
    o.push('<circle cx="36" cy="66" r="5" fill="#e0705f" opacity=".16"/><circle cx="64" cy="66" r="5" fill="#e0705f" opacity=".16"/>');
    o.push('<path d="M44 71.4Q50 77.6 56 71.4Q50 74.4 44 71.4Z" fill="#b24f46"/><path d="M43 71Q50 76 57 71" fill="none" stroke="#6b2d25" stroke-width="1.6" stroke-linecap="round"/>');
    if (s.glasses === 'yes') {
      o.push('<circle cx="42" cy="58" r="7.5" fill="rgba(255,255,255,.18)" stroke="#15151a" stroke-width="2"/><circle cx="58" cy="58" r="7.5" fill="rgba(255,255,255,.18)" stroke="#15151a" stroke-width="2"/><path d="M49.5 58h1M34.5 58L29 57M65.5 58L71 57" stroke="#15151a" stroke-width="2"/><path d="M37.5 54.5l3-1.6M53.5 54.5l3-1.6" stroke="#fff" stroke-opacity=".75" stroke-width="1.3" stroke-linecap="round"/>');
    }
    // hats: a soft shadow on the forehead first, so the hat sits on the head
    if (s.hat && s.hat !== 'none') o.push('<ellipse cx="50" cy="46.5" rx="20" ry="3.6" fill="#000" opacity=".16"/>');
    if (s.hat === 'cap') {
      o.push('<defs>' + lin(id + 'p', shade(CAP, 1.25), shade(CAP, 0.78)) + '</defs><path d="M28 44C28 24 72 24 72 44Z" fill="url(#' + id + 'p)"/><path d="M36 33C42 28 54 27 62 30" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2" stroke-linecap="round"/><circle cx="50" cy="26.5" r="1.7" fill="' + shade(CAP, 0.7) + '"/><path d="M46 43H82Q85 50 76 50H46Z" fill="' + shade(CAP, 0.7) + '"/><path d="M48 44.5H80" stroke="#fff" stroke-opacity=".18" stroke-width="1.2"/>');
    } else if (s.hat === 'tophat') {
      o.push('<defs>' + lin(id + 't', '#34343e', '#101014', 1, 0) + '</defs><rect x="33" y="6" width="34" height="32" rx="2" fill="url(#' + id + 't)"/><rect x="38" y="8" width="3" height="28" fill="#fff" opacity=".14"/><rect x="33" y="28" width="34" height="6" fill="#8b1e2d"/><rect x="33" y="28" width="34" height="2" fill="#fff" opacity=".18"/><rect x="24" y="36" width="52" height="6" rx="3" fill="url(#' + id + 't)"/><path d="M27 37.2H73" stroke="#fff" stroke-opacity=".2" stroke-width="1"/>');
    } else if (s.hat === 'beanie') {
      o.push('<defs>' + lin(id + 'n', shade(BEANIE, 1.2), shade(BEANIE, 0.82)) + '</defs><path d="M28 46C28 20 72 20 72 46Z" fill="url(#' + id + 'n)"/><path d="M36 42V27M43 42V23M50 42V22M57 42V23M64 42V27" stroke="#000" stroke-opacity=".1" stroke-width="1.4"/><rect x="27" y="40" width="46" height="9" rx="4.5" fill="' + shade(BEANIE, 0.8) + '"/><path d="M31 44h38" stroke="#000" stroke-opacity=".14" stroke-width="1.2" stroke-dasharray="2.2 2"/><circle cx="50" cy="19" r="5.5" fill="' + shade(BEANIE, 0.8) + '"/><circle cx="48.4" cy="17.4" r="1.8" fill="#fff" opacity=".3"/>');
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
