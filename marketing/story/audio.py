"""Story reel sound. Voices sit on the cues from timing.json; around them: a low tension bed, a power-down as the lights go out, pops as
each suspect card lands, whooshes between scenes, a tick and a riser through the 5 second countdown, a buzzer at time's up, the stamp
thud and chimes at the reveal.
   python3 marketing/story/audio.py <timing.json> <vo dir with t_*.wav> <out.wav>"""
import json, sys, os
import numpy as np
import soundfile as sf

SR = 44100
J = json.load(open(sys.argv[1])); VD = sys.argv[2]
T, cue, DUR = J['T'], J['cue'], J['total']
buf = np.zeros(int(DUR * SR) + SR, dtype=np.float32)
rng = np.random.default_rng(7)
def tt(d): return np.arange(int(d * SR)) / SR
def add(at, x, g=1.0):
    i = int(at * SR)
    if i < 0: x = x[-i:]; i = 0
    x = x[: max(0, len(buf) - i)]; buf[i:i + len(x)] += g * x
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
def whoosh(at, d=0.38, vol=0.3):
    n = int(d * SR); x = rng.standard_normal(n).astype(np.float32); x = x - lowpass(x, 0.18)
    env = np.sin(np.pi * np.arange(n) / n) ** 2; add(at, (x * env * vol).astype(np.float32), 1.0)
def pop(at, f=620, g=0.8):
    add(at, tone(f, 0.08, 0.5, to=f * 1.7), g); add(at + 0.015, noise(0.08, 0.2, 0.55), g * 0.9)
def voice(name, at, g=1.0):
    x, sr = sf.read(os.path.join(VD, f't_{name}.wav'), dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    if sr != SR: x = np.interp(np.linspace(0, len(x) - 1, int(len(x) * SR / sr)), np.arange(len(x)), x).astype(np.float32)
    x *= 0.9 / max(1e-6, float(np.abs(x).max())); add(at, x, g)

# 0. bed: a low two-note drone that swells slowly, gentle tremolo
t = tt(DUR); bed = (np.sin(2 * np.pi * 55 * t) * 0.5 + np.sin(2 * np.pi * 82.4 * t) * 0.35 + np.sin(2 * np.pi * 110.4 * t) * 0.12) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.35 * t))
bed *= np.minimum(1, t / 0.6) * np.clip((DUR - t) / 0.4, 0, 1) * 0.10
add(0, bed.astype(np.float32), 1.0)
# 1. lights go out: a falling power-down and a few relay clicks
add(0.0, tone(520, 1.0, 0.35, to=70, wave='tri', attack=0.01), 0.6)
for k in range(4): add(0.05 + k * 0.23, noise(0.03, 0.4, 0.7, 2.0), 0.45)
# 2. suspects arrive: a pop per card, whooshes between scenes
for i in range(3): pop(T['s2'] + 0.1 + i * 0.36, 560 + 90 * i)
for k in ('s2', 's3', 's4', 's5', 's6'): whoosh(T[k] - 0.12)
for i in range(3): pop(T['s6'] + i * 0.12 + 0.03, 480 + 70 * i, 0.5)
# 3. countdown: a firm tick per number, quiet clock ticks between, a riser into time's up
CD0, UP = T['cd'], T['up']
for k in range(5):
    add(CD0 + k, tone(1000 - 60 * k, 0.07, 0.5), 0.55); add(CD0 + k, tone(110, 0.16, 0.5, to=70), 0.6)
tk = CD0
while tk < UP - 0.05:
    add(tk + 0.5, tone(2200, 0.02, 0.4), 0.18); tk += 1.0
n = int(3.4 * SR); r = rng.standard_normal(n).astype(np.float32); r = (r - lowpass(r, 0.45)) * (np.arange(n) / n) ** 2 * 0.4
add(UP - 3.4, r, 0.7)
add(UP, tone(150, 0.4, 0.45, wave='square'), 0.5); add(UP, tone(100, 0.4, 0.7, to=45), 0.8); add(UP, noise(0.15, 0.4, 0.5, 2.5), 0.7)
# 4. reveal: a swell, the stamp, chimes
rv = T['rev'] + 0.12
add(rv - 0.2, noise(0.5, 0.3, 0.55, 1.2), 0.3)
add(rv, tone(95, 0.34, 0.95, to=42, attack=0.004), 0.9); add(rv, noise(0.09, 0.45, 0.4, 2.5), 0.9)
for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]): add(rv + 0.12 + i * 0.1, tone(f, 0.9, 0.3, wave='tri'), 0.45)
# 5. the question at the end
add(cue['r4'], noise(0.18, 0.2, 0.5), 0.8); add(cue['r4'] + 0.04, tone(880, 0.5, 0.3, wave='tri'), 0.5)
# 6. voices
for n in ['n1', 'n2', 'n3', 'n4', 'q1', 'a1', 'q2', 'a2', 'q3', 'a3', 'n5', 'r1', 'r2', 'r3', 'r4']: voice(n, cue[n], 1.0)
out = buf[: int(DUR * SR)]
out = np.tanh(out * 1.3) / np.tanh(1.3)
out *= 0.9 / max(1e-6, float(np.abs(out).max()))
sf.write(sys.argv[3], out, SR); print('audio', round(len(out) / SR, 2), 's')
