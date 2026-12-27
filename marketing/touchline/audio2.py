"""Touchline reel 2 sound: clock ticks and a riser through the 5 second countdown, a buzzer at time's up, a pop on the pick,
quick pops for the build, the stamp and chimes at the reveal, a soft ding on the question. Voiceover placed by hand.
   python3 marketing/touchline/audio2.py <timing.json> <vo dir with t_u1..t_u5.wav> <out.wav>"""
import json, sys, os
import numpy as np
import soundfile as sf

SR = 44100
T = json.load(open(sys.argv[1])); VD = sys.argv[2]
DUR = T['total']; CD0 = T['cd0']; UP = T['up']
buf = np.zeros(int(DUR * SR) + SR, dtype=np.float32)
rng = np.random.default_rng(23)
def tt(d): return np.arange(int(d * SR)) / SR
def add(at, x, g=1.0):
    i = int(at * SR); x = x[: max(0, len(buf) - i)]; buf[i:i + len(x)] += g * x
def lowpass(x, a):
    y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x): s += a * (v - s); y[i] = s
    return y
def tone(f, d, vol=0.3, to=None, wave='sine', attack=0.006):
    t = tt(d); fr = f if to is None else f * (to / f) ** (t / d)
    ph = 2 * np.pi * np.cumsum(fr) / SR
    x = np.sin(ph) if wave == 'sine' else (np.sign(np.sin(ph)) if wave == 'square' else 2 * np.abs(2 * (ph / (2 * np.pi) % 1) - 1) - 1)
    return (x * np.minimum(1, t / attack) * np.exp(-t * (5.0 / d)) * vol).astype(np.float32)
def noise(d, vol=0.25, bright=0.5, decay=3.0):
    t = tt(d); x = rng.standard_normal(len(t)).astype(np.float32); x = x - lowpass(x, 1 - bright)
    return (x * np.exp(-t * decay / d * 3) * vol).astype(np.float32)
def voice(name, at, g=1.0):
    x, sr = sf.read(os.path.join(VD, f't_{name}.wav'), dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    if sr != SR: x = np.interp(np.linspace(0, len(x) - 1, int(len(x) * SR / sr)), np.arange(len(x)), x).astype(np.float32)
    x *= 0.9 / max(1e-6, float(np.abs(x).max())); add(at, x, g)

# 1. countdown: a firm tick on each number, quiet clock ticks between, a riser into time's up
for k in range(5):
    add(CD0 + k, tone(1000 - 60 * k, 0.07, 0.5), 0.55); add(CD0 + k, tone(110, 0.16, 0.5, to=70), 0.6)
t = CD0
while t < UP - 0.05:
    add(t + 0.5, tone(2200, 0.02, 0.4), 0.18); t += 1.0
n = int((UP - 3.4) * SR); r = rng.standard_normal(n).astype(np.float32); r = (r - lowpass(r, 0.45)) * (np.arange(n) / n) ** 2 * 0.4
add(3.4, r, 0.7)
# 2. time's up: buzzer and thud
add(UP, tone(150, 0.4, 0.45, wave='square'), 0.5); add(UP, tone(100, 0.4, 0.7, to=45), 0.8); add(UP, noise(0.15, 0.4, 0.5, 2.5), 0.7)
# 3. the pick, then the build ticking up
picks = [s for s in T['segs'] if s['pick']]
pick1 = next(s for s in picks if s['pl'] == 'p1')['a']
add(pick1, tone(520, 0.09, 0.5, to=900), 0.8); add(pick1 + 0.02, noise(0.1, 0.22, 0.55), 1.0)
for k, pl in enumerate(['b4', 'b7']):
    a = next(s for s in picks if s['pl'] == pl)['a']
    add(a, tone(700 + 120 * k, 0.09, 0.5, to=1000 + 140 * k), 0.8); add(a + 0.02, noise(0.1, 0.22, 0.55), 0.9)
# 4. the reveal: stamp and chimes
rv = next(s for s in picks if s['pl'] == 'rv')['a']
add(rv - 0.05, noise(0.5, 0.3, 0.55, 1.2), 0.3)
add(rv, tone(95, 0.34, 0.95, to=42, attack=0.004), 0.9); add(rv, noise(0.09, 0.45, 0.4, 2.5), 0.9)
for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]): add(rv + 0.12 + i * 0.1, tone(f, 0.9, 0.3, wave='tri'), 0.45)
# 5. the question
end = next(s for s in T['segs'] if s['pl'] == 'end')['a']
add(end, noise(0.18, 0.2, 0.5), 0.8); add(end + 0.04, tone(880, 0.5, 0.3, wave='tri'), 0.5)
# 6. voiceover
for n, at in [('u1', 0.10), ('u2', 1.55), ('u3', 6.10), ('u4', 8.50), ('u5', 10.25)]: voice(n, at, 1.0)

out = buf[: int(DUR * SR)].copy()
n = int(0.18 * SR); out[-n:] *= np.linspace(1, 0, n)
out *= 0.92 / max(1e-6, float(np.abs(out).max()))
sf.write(sys.argv[3], np.stack([out, out], axis=1), SR, subtype='PCM_16')
print('audio', round(len(out) / SR, 2), 's, peak', round(float(np.abs(out).max()), 2))
