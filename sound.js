/* Nine Suspects: tiny synthesised sound effects (Web Audio, no audio files). Starts only after a tap or click,
 * stays quiet when the person mutes it, and the choice is remembered on this device. */
(function () {
  'use strict';
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem('ns:v2:sound') !== '0'; } catch (e) { /* storage blocked: stay on */ }

  function ac() {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      try {
        ctx = new A();
        master = ctx.createDynamicsCompressor();
        const g = ctx.createGain(); g.gain.value = 0.55;
        master.connect(g); g.connect(ctx.destination);
      } catch (e) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(c, t, f, d, o) {
    o = o || {};
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    const v = o.vol === undefined ? 0.2 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let node = osc;
    if (o.lp) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp; osc.connect(lp); node = lp; }
    node.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + d + 0.02);
  }
  function noise(c, t, d, o) {
    o = o || {};
    const n = Math.max(1, Math.floor(c.sampleRate * d)), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, o.decay || 2);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = o.type || 'bandpass'; f.frequency.value = o.f || 2000; f.Q.value = o.q || 0.8;
    g.gain.value = o.vol === undefined ? 0.25 : o.vol;
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
  }

  const SFX = {
    tap: (c, t) => tone(c, t, 540, 0.06, { vol: 0.13 }),
    mark: (c, t) => { tone(c, t, 420, 0.06, { vol: 0.12 }); tone(c, t + 0.05, 630, 0.08, { vol: 0.12 }); },
    cross: (c, t) => { noise(c, t, 0.14, { f: 3200, q: 0.6, vol: 0.22 }); tone(c, t + 0.02, 170, 0.1, { type: 'triangle', vol: 0.16, to: 110 }); },
    clue: (c, t) => { noise(c, t, 0.16, { f: 1800, q: 0.5, vol: 0.14 }); tone(c, t + 0.1, 880, 0.35, { vol: 0.1 }); tone(c, t + 0.17, 1320, 0.4, { vol: 0.08 }); },
    accuse: (c, t) => { [0, 0.15, 0.3].forEach((d, i) => tone(c, t + d, 120 - i * 10, 0.16, { type: 'triangle', vol: 0.26, to: 70 })); },
    wrong: (c, t) => { tone(c, t, 150, 0.38, { type: 'sawtooth', vol: 0.14, lp: 700, to: 95 }); tone(c, t + 0.02, 158, 0.38, { type: 'sawtooth', vol: 0.1, lp: 600, to: 98 }); },
    stamp: (c, t) => { tone(c, t, 95, 0.32, { vol: 0.42, to: 42, attack: 0.004 }); noise(c, t, 0.09, { f: 1200, q: 0.4, vol: 0.3, decay: 3 }); },
    correct: (c, t) => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, t + i * 0.1, f, 0.9, { type: 'triangle', vol: 0.15 })); },
    lose: (c, t) => { [392, 349.23, 293.66].forEach((f, i) => tone(c, t + i * 0.16, f, 0.5, { type: 'triangle', vol: 0.13 })); },
  };

  window.NS_Sound = {
    enabled: () => on,
    play(name) {
      if (!on || !SFX[name]) return;
      const c = ac(); if (!c) return;
      try { SFX[name](c, c.currentTime + 0.01); } catch (e) { /* audio can fail on odd devices */ }
    },
    set(v) {
      on = !!v;
      try { localStorage.setItem('ns:v2:sound', on ? '1' : '0'); } catch (e) { /* ignore */ }
      if (on) this.play('tap');
      return on;
    },
  };
})();
