"""Touchline reel sound: flick ticks and a riser into a slam, a pop plus swipe per stolen stat, a build-up into the player
card stamp and chimes, then a soft question ding. The voiceover lines are placed by hand (VO below). Mono synthesis,
written as 44.1 kHz stereo.   python3 marketing/touchline/audio.py <timing.json> <vo dir with t_v1..t_v7.wav> <out.wav>"""
import json, sys, os
import numpy as np
import soundfile as sf

SR = 44100
T = json.load(open(sys.argv[1])); VD = sys.argv[2]
DUR = T['total']
buf = np.zeros(int(DUR * SR) + SR, dtype=np.float32)
rng = np.random.default_rng(11)
def tt(d): return np.arange(int(d * SR)) / SR
def add(at, x, g=1.0):
    i = int(at * SR); x = x[: max(0, len(buf) - i)]; buf[i:i + len(x)] += g * x
def lowpass(x, a):
    y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x): s += a * (v - s); y[i] = s
    return y
def tone(f, d, vol=0.3, to=None, wave='sine', attack=0.006, lp=None):
    t = tt(d); fr = f if to is None else f * (to / f) ** (t / d)
    ph = 2 * np.pi * np.cumsum(fr) / SR
    x = np.sin(ph) if wave == 'sine' else (2 * (ph / (2 * np.pi) % 1) - 1 if wave == 'saw' else 2 * np.abs(2 * (ph / (2 * np.pi) % 1) - 1) - 1)
    env = np.minimum(1, t / attack) * np.exp(-t * (5.0 / d))
    x = (x * env * vol).astype(np.float32)
    return lowpass(x, lp) if lp else x
def noise(d, vol=0.25, bright=0.5, decay=3.0):
    t = tt(d); x = rng.standard_normal(len(t)).astype(np.float32)
    x = x - lowpass(x, 1 - bright)
    return (x * np.exp(-t * decay / d * 3) * vol).astype(np.float32)
def voice(name, at, g=1.0):
    x, sr = sf.read(os.path.join(VD, f't_{name}.wav'), dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    if sr != SR:
        x = np.interp(np.linspace(0, len(x) - 1, int(len(x) * SR / sr)), np.arange(len(x)), x).astype(np.float32)
    x *= 0.9 / max(1e-6, float(np.abs(x).max()))
    add(at, x, g)

# 1. the hook: seven wheel ticks (rising), a riser, the slam as the first legend lands at 1.40 s
H = 0.5
for k in range(7): add(0.2 * k, tone(700 + 95 * k, 0.07, 0.45), H)
t = tt(1.4); rs = rng.standard_normal(len(t)).astype(np.float32); rs = (rs - lowpass(rs, 0.5)) * (t / 1.4) ** 2 * 0.3
add(0.0, rs, H)
add(1.40, tone(85, 0.4, 0.8, to=40), H); add(1.40, noise(0.12, 0.5, 0.6, 2.0), H)

# 2. one pop plus swipe per stolen stat (segments marked pick), a thud as the last slot lands
picks = [s for s in T['segs'] if s['pick'] and s['pl'].startswith('p')]
for k, s in enumerate(picks):
    add(s['a'], tone(520 + 70 * k, 0.09, 0.5, to=880 + 110 * k), 0.8)
    add(s['a'] + 0.02, noise(0.1, 0.22, 0.55), 1.0)
    if s['pl'] in ('p1', 'p2', 'p3', 'p4'): add(s['a'] - 0.3, tone(300, 0.04, 0.3), 0.5)  # soft tick as the legend lands
land8 = next(s for s in T['segs'] if s['img'] == 'landed8')
add(land8['a'], tone(110, 0.3, 0.7, to=55), 0.8)

# 3. build-up and the player-card stamp with chimes at 7.55 s
rv = next(s for s in T['segs'] if s['pl'] == 'rv')['a']
t = tt(rv - land8['a']); r2 = rng.standard_normal(len(t)).astype(np.float32); r2 = (r2 - lowpass(r2, 0.55)) * (t / t[-1]) ** 2 * 0.35
add(land8['a'], r2, 0.7)
add(rv, tone(95, 0.34, 0.95, to=42, attack=0.004), 0.9); add(rv, noise(0.09, 0.45, 0.4, 2.5), 0.9)
for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]): add(rv + 0.12 + i * 0.1, tone(f, 0.9, 0.3, wave='tri'), 0.45)

# 4. the question: a soft swipe and ding
end = next(s for s in T['segs'] if s['pl'] == 'end')['a']
add(end, noise(0.18, 0.2, 0.5), 0.8); add(end + 0.04, tone(880, 0.5, 0.3, wave='tri'), 0.5)

# 5. voiceover, placed inside each beat
VO = [('v1', 0.12), ('v2', 1.55), ('v3', 2.58), ('v4', 3.62), ('v5', 4.66), ('v6', 7.68), ('v7', 10.12)]
for n, at in VO: voice(n, at, 1.0)

out = buf[: int(DUR * SR)].copy()
n = int(0.18 * SR); out[-n:] *= np.linspace(1, 0, n)
out *= 0.92 / max(1e-6, float(np.abs(out).max()))
sf.write(sys.argv[3], np.stack([out, out], axis=1), SR, subtype='PCM_16')
print('audio', round(len(out) / SR, 2), 's, peak', round(float(np.abs(out).max()), 2))
