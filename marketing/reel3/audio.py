"""Sound for reel 3 (find the thief in 10 seconds, big hook): bed, a riser into the countdown, one tick a second that gets urgent
   in the last five, statement pops, a buzzer at time up, the stamp thud and chimes, and an end chord.
   python3 marketing/reel2/audio.py out.wav   (all synthesised, nothing sampled)"""
import sys, wave
import numpy as np

SR = 48000
HOOK, COUNT, UP, REVEAL, END = 1.7, 10.0, 0.7, 2.8, 2.4
T_COUNT = HOOK; T_UP = HOOK + COUNT; T_REV = T_UP + UP; T_END = T_REV + REVEAL
DUR = T_END + END
rng = np.random.default_rng(11)
out = np.zeros(int(SR * DUR) + SR)

def add(t0, sig, gain=1.0):
    i = int(t0 * SR); j = min(len(out), i + len(sig))
    if i < len(out): out[i:j] += gain * sig[:j - i]
def tt(d): return np.arange(int(d * SR)) / SR
def env_exp(d, k): return np.exp(-k * tt(d))
def lowpass(x, a):
    y = np.zeros_like(x); acc = 0.0; a = np.broadcast_to(a, x.shape)
    for n in range(len(x)):
        acc += a[n] * (x[n] - acc); y[n] = acc
    return y
def tone(f, d, k, harm=(1.0, 0.0)):
    t = tt(d); s = np.zeros_like(t)
    for h, g in enumerate(harm, start=1):
        if g: s += g * np.sin(2 * np.pi * f * h * t)
    return s * env_exp(d, k)

# bed: low drone, swells slowly, cut at the reveal
t = tt(DUR)
bed = (np.sin(2*np.pi*55*t) + 0.7*np.sin(2*np.pi*55.4*t) + 0.5*np.sin(2*np.pi*82.4*t)) * (0.75 + 0.25*np.sin(2*np.pi*0.2*t))
bed *= np.minimum(1, t / 0.8) * 0.07
k0 = int(T_REV*SR); bed[k0:] *= np.exp(-3.0 * np.arange(len(bed) - k0) / SR)
add(0, bed)

# three punch-in ticks, then a riser into the slam at 0.6 s
for k in range(3): add(0.2 * k, tone(900 + 160 * k, 0.07, 45, (1.0, 0.3)), 0.16)
d = 0.6; t = tt(d)
f = 180 * (4.5 ** (t / d))
ris = np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / d) ** 2
nz = lowpass(rng.standard_normal(len(t)), np.linspace(0.02, 0.45, len(t))) * (t / d) ** 2.2
add(0, 0.15 * ris + 0.30 * nz)
t = tt(0.9)
sl = np.sin(2 * np.pi * np.cumsum(50 + 80 * np.exp(-t * 16)) / SR) * np.exp(-t * 5)
sn = lowpass(rng.standard_normal(len(t)), 0.4) * np.exp(-t * 30)
add(0.6, 1.0 * sl + 0.7 * sn)

# one tick a second, accent and higher in the last five; statement pops as each appears
for k in range(10):
    t0 = T_COUNT + k
    last5 = k >= 7
    n = rng.standard_normal(int(0.014 * SR)) * env_exp(0.014, 330)
    add(t0, np.diff(n, prepend=0) * 0.6, 0.30 if last5 else 0.20)
    if last5: add(t0, tone(1480, 0.09, 40, (1.0, 0.2)), 0.07)
for k in range(6):
    add(T_COUNT + 0.45 * k, tone(660 + 90 * k, 0.12, 30, (1.0, 0.3)), 0.10)

# time up: a short low buzzer
d = 0.55; t = tt(d)
buz = np.sign(np.sin(2 * np.pi * 110 * t)) * 0.5 + np.sin(2 * np.pi * 220 * t) * 0.3
add(T_UP, buz * np.exp(-3.2 * t) * np.minimum(1, t / 0.01), 0.22)

# reveal: thud, then chimes
t = tt(0.9)
thud = np.sin(2 * np.pi * np.cumsum(46 + 70 * np.exp(-t * 14)) / SR) * np.exp(-t * 5.5)
slap = lowpass(rng.standard_normal(len(t)), 0.35) * np.exp(-t * 38)
add(T_REV, 1.0 * thud + 0.8 * slap)
for i, f0 in enumerate([523.25, 659.25, 783.99, 1046.5]):
    add(T_REV + 0.35 + i * 0.11, tone(f0, 1.1, 4.2, (1.0, 0.35, 0.12)), 0.20)

# end card
add(T_END + 0.05, tone(1318.5, 1.6, 3.0, (1.0, 0.25)), 0.18)
for f0, g in [(261.63, 1.0), (329.63, 0.8), (392.0, 0.8), (493.88, 0.6)]:
    t = tt(DUR - T_END)
    sw = np.minimum(1, t / 0.6) * np.exp(-0.45 * t)
    add(T_END, np.sin(2 * np.pi * f0 * t) * sw, 0.05 * g)

out = np.tanh(out * 1.4)[:int(DUR * SR)]
out *= np.minimum(1, (DUR - tt(DUR)[:len(out)]) / 0.5)
out = out / np.max(np.abs(out)) * 0.8
pcm = (out * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', sys.argv[1], round(len(out) / SR, 2), 's')
