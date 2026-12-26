"""Reel 4 sound: punch-in ticks and a slam under the voiceover, one pop plus a swipe per clue, a time-up buzzer, and the stamp
thud and chimes on the answer. Mono synthesis, written as 44.1 kHz stereo.
   python3 marketing/reel4/audio.py <timing.json> <voiceover.wav> <out.wav>"""
import json, sys
import numpy as np
import soundfile as sf

SR = 44100
T = json.load(open(sys.argv[1]))
vo, vsr = sf.read(sys.argv[2], dtype='float32')
if vo.ndim > 1: vo = vo.mean(axis=1)
try:
    from scipy.signal import resample_poly
    from math import gcd
    g = gcd(SR, vsr); vo = resample_poly(vo, SR // g, vsr // g).astype(np.float32)
except Exception:
    vo = np.interp(np.linspace(0, len(vo) - 1, int(len(vo) * SR / vsr)), np.arange(len(vo)), vo).astype(np.float32)
vo *= 0.9 / max(1e-6, float(np.abs(vo).max()))

DUR = T['total']
buf = np.zeros(int(DUR * SR) + SR, dtype=np.float32)
rng = np.random.default_rng(7)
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
    x = x - lowpass(x, 1 - bright)  # high-passed hiss
    return (x * np.exp(-t * decay / d * 3) * vol).astype(np.float32)

# 1. the hook: three punch-in ticks, a riser, then the slam at 0.6 s (kept quiet under the voice)
H = 0.55
for k in range(3): add(0.2 * k, tone(900 + 160 * k, 0.07, 0.4), H)
t = tt(0.6); rs = rng.standard_normal(len(t)).astype(np.float32); rs = (rs - lowpass(rs, 0.5)) * (t / 0.6) ** 2 * 0.35
add(0.0, rs, H)
add(0.6, tone(85, 0.4, 0.8, to=40), H); add(0.6, noise(0.12, 0.5, 0.6, 2.0), H)
add(0.08, vo, 1.0)

# 2. one clue per second: a pop, a swipe as the suspects cross off, and a soft tick half a second later
t0 = T['HOOK']
for k in range(T['clues']):
    at = t0 + k * 1.0
    add(at, tone(560 + 90 * k, 0.09, 0.5, to=900 + 120 * k), 0.8)
    add(at + 0.02, noise(0.1, 0.22, 0.55), 1.0)
    add(at + 0.5, tone(110 + 12 * k, 0.05, 0.4), 0.55 if k < 3 else 0.8)

# 3. time up
tu = t0 + T['COUNT']
add(tu, tone(150, 0.4, 0.55, to=100, wave='saw', lp=0.07), 0.9)
add(tu, tone(158, 0.4, 0.4, to=104, wave='saw', lp=0.07), 0.7)

# 4. the answer: stamp thud, then chimes
ta = tu + T['UP']
add(ta, tone(95, 0.34, 0.95, to=42, attack=0.004), 0.9); add(ta, noise(0.09, 0.45, 0.4, 2.5), 0.9)
for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]): add(ta + 0.12 + i * 0.1, tone(f, 0.9, 0.3, wave='tri'), 0.45)

out = buf[: int(DUR * SR)].copy()
n = int(0.18 * SR); out[-n:] *= np.linspace(1, 0, n)
out *= 0.92 / max(1e-6, float(np.abs(out).max()))
sf.write(sys.argv[3], np.stack([out, out], axis=1), SR, subtype='PCM_16')
print('audio', round(len(out) / SR, 2), 's, peak', round(float(np.abs(out).max()), 2))
