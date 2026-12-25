"""Synthesises the reel's sound: suspense bed, ticks, whooshes, a riser into the stamp thud, rating chimes and an end chord.
   python3 marketing/reel/audio.py out.wav   (all sound is generated here, nothing is sampled)"""
import sys, wave
import numpy as np

SR = 48000
DUR = 26.6
CUTS = [3.2, 8.6, 12.0, 15.6, 19.2, 23.0]
STAMP = 17.1
rng = np.random.default_rng(7)
out = np.zeros(int(SR * DUR) + SR)

def add(t0, sig, gain=1.0):
    i = int(t0 * SR)
    j = min(len(out), i + len(sig))
    if i < len(out): out[i:j] += gain * sig[:j - i]

def tt(d): return np.arange(int(d * SR)) / SR
def env_exp(d, k): return np.exp(-k * tt(d))

def lowpass(x, a):  # one-pole, a may be an array
    y = np.zeros_like(x); acc = 0.0
    a = np.broadcast_to(a, x.shape)
    for n in range(len(x)):
        acc += a[n] * (x[n] - acc); y[n] = acc
    return y

def tone(f, d, k, harm=(1.0, 0.0)):
    t = tt(d); s = np.zeros_like(t)
    for h, g in enumerate(harm, start=1):
        if g: s += g * np.sin(2 * np.pi * f * h * t)
    return s * env_exp(d, k)

# 1. drone bed (A1 + E2, slightly detuned, slow swell)
t = tt(DUR)
bed = (np.sin(2*np.pi*55*t) + 0.7*np.sin(2*np.pi*55.4*t) + 0.5*np.sin(2*np.pi*82.4*t)) * (0.75 + 0.25*np.sin(2*np.pi*0.18*t))
bed *= np.minimum(1, t / 1.2) * 0.07
bed[int(STAMP*SR):] *= np.exp(-3.0 * tt(DUR - STAMP)[:len(bed) - int(STAMP*SR)])
add(0, bed)

# 2. clock ticks every half second until the stamp, accent on the beat
k = 0.0
while k < STAMP - 0.4:
    n = rng.standard_normal(int(0.012 * SR)) * env_exp(0.012, 400)
    add(k, np.diff(n, prepend=0) * 0.5, 0.20 if int(round(k * 2)) % 2 == 0 else 0.12)
    k += 0.5

# 3. whooshes into each cut except the stamp
for c in CUTS:
    d = 0.32
    nz = rng.standard_normal(int(d * SR))
    a = np.linspace(0.01, 0.45, len(nz)) ** 1.5
    w = lowpass(nz, a) * np.sin(np.pi * np.linspace(0, 1, len(nz))) ** 1.6
    add(c - d + 0.04, w, 0.5)

# 4. riser into the stamp, then the thud
d = STAMP - 15.6
t = tt(d)
f = 220 * (5.4 ** (t / d))
ris = np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / d) ** 2
nz = lowpass(rng.standard_normal(len(t)), np.linspace(0.02, 0.5, len(t))) * (t / d) ** 2.2
add(15.6, 0.16 * ris + 0.35 * nz)
t = tt(0.9)
thud = np.sin(2 * np.pi * np.cumsum(46 + 70 * np.exp(-t * 14)) / SR) * np.exp(-t * 5.5)
slap = lowpass(rng.standard_normal(len(t)), 0.35) * np.exp(-t * 38)
add(STAMP, 1.0 * thud + 0.8 * slap)

# 5. rating chime arpeggio when the results appear, then a rising coin count
for i, f0 in enumerate([523.25, 659.25, 783.99, 1046.5]):
    add(19.32 + i * 0.11, tone(f0, 1.1, 4.2, (1.0, 0.35, 0.12)), 0.20)
for i in range(8):
    add(19.95 + i * 0.075, tone(880 * (2 ** (i / 7.0)), 0.09, 38, (1.0, 0.3)), 0.16)

# 6. end card: ping and a soft major-seventh chord
add(23.05, tone(1318.5, 1.6, 3.0, (1.0, 0.25)), 0.18)
for f0, g in [(261.63, 1.0), (329.63, 0.8), (392.0, 0.8), (493.88, 0.6)]:
    t = tt(DUR - 23.0)
    sw = np.minimum(1, t / 0.6) * np.exp(-0.45 * t)
    add(23.0, np.sin(2 * np.pi * f0 * t) * sw, 0.05 * g)

# master: soft clip, fade the very end, normalise
out = np.tanh(out * 1.4)
out = out[:int(DUR * SR)]
out *= np.minimum(1, (DUR - tt(DUR)[:len(out)]) / 0.5)
out = out / np.max(np.abs(out)) * 0.8
pcm = (out * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', sys.argv[1], round(len(out) / SR, 2), 's')
