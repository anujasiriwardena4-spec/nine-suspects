/* Visitor counter for the other games. One line on a game's page:
 *   <script defer src="https://ninesuspects.vercel.app/t.js" data-game="touchline"></script>
 * It counts one visit per browser session (with where it came from: ?src=ig, else the referring site, else direct), plus
 * "Build a player" clicks (start) and finished players (done). No cookies, nothing about the person is sent or stored. */
(function () {
  try {
    var s = document.currentScript, g = s && s.getAttribute('data-game');
    if (!/^(touchline|baseline)$/.test(g || '')) return;
    var ENDPOINT = (s.src || '').replace(/\/t\.js(\?.*)?$/, '') + '/api/hit';
    var send = function (o) {
      try { o.g = g; fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(o) }).catch(function () {}); } catch (e) { /* ignore */ }
    };
    var K = 'nsc:' + g;
    var seen = false; try { seen = !!sessionStorage.getItem(K); sessionStorage.setItem(K, '1'); } catch (e) { /* private mode: count each load */ }
    if (!seen) {
      var ref = ''; try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) { /* ignore */ }
      if (ref === location.hostname) ref = '';
      send({ e: 'visit', src: new URLSearchParams(location.search).get('src') || ref || 'direct' });
    }
    var was = false; // is the finished-player card showing? a new build starts from empty, so the next fill counts again
    document.addEventListener('click', function (ev) { var t = ev.target; if (t && t.closest && t.closest('#btn-new')) { was = false; send({ e: 'start', kind: 'build' }); } }, true);
    var watch = function () {
      var card = document.getElementById('reveal-card'); if (!card) return false;
      was = card.childElementCount > 0;
      new MutationObserver(function () { var now = card.childElementCount > 0; if (now && !was) send({ e: 'done', kind: 'build' }); was = now; }).observe(card, { childList: true });
      return true;
    };
    if (!watch()) { var n = 0, iv = setInterval(function () { if (watch() || ++n > 20) clearInterval(iv); }, 1000); }
  } catch (e) { /* the counter must never break a game */ }
})();
