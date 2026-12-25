/* Nine Suspects: optional rewarded ads (Google Ad Placement API). Does nothing until ads-config.js has a publisher id.
 * Exposes window.NS_Ads = { enabled(), rewarded(name) } where rewarded() resolves 'viewed', 'dismissed' or 'unavailable'. */
(function () {
  'use strict';
  const cfg = window.NS_ADS || {};
  const on = typeof cfg.client === 'string' && /^ca-pub-\d{6,}$/.test(cfg.client);
  if (on) {
    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak = window.adConfig = function (o) { window.adsbygoogle.push(o); };
    try { window.adConfig({ preloadAdBreaks: 'on', sound: 'off' }); } catch (e) { /* ignore */ }
    const s = document.createElement('script');
    s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(cfg.client);
    s.dataset.adClient = cfg.client;
    if (cfg.test) s.dataset.adbreakTest = 'on';
    document.head.appendChild(s);
  }
  function rewarded(name) {
    return new Promise(resolve => {
      if (!on || typeof window.adBreak !== 'function') { resolve('unavailable'); return; }
      let settled = false, shown = false;
      const done = r => { if (!settled) { settled = true; clearTimeout(timer); resolve(r); } };
      const timer = setTimeout(() => done('unavailable'), 15000); // no ad came back
      window.adBreak({
        type: 'reward', name: String(name || 'clue'),
        beforeReward: show => { shown = true; clearTimeout(timer); show(); },
        adViewed: () => done('viewed'),
        adDismissed: () => done('dismissed'),
        adBreakDone: info => { if (!shown && !settled) done('unavailable'); else if (info && info.breakStatus && info.breakStatus !== 'viewed' && !settled) done(info.breakStatus === 'dismissed' ? 'dismissed' : 'unavailable'); },
      });
    });
  }
  window.NS_Ads = { enabled: () => on, rewarded };
})();
