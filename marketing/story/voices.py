"""Story reel voices: one wav per line, a different voice for each character, plus a mouth-openness envelope (30 per second) for lip sync.
   python3 marketing/story/voices.py <kokoro dir with kokoro-v1.0.int8.onnx and voices-v1.0.bin> <out dir> <lines.json>
   lines.json: {"n1": {"voice": "bm_george", "speed": 1.0, "text": "..."}, ...}   writes <out>/t_<name>.wav and <out>/lines.json (duration + envelope)"""
import json, sys, os
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

kd, out, spec = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
os.makedirs(out, exist_ok=True)
k = Kokoro(os.path.join(kd, 'kokoro-v1.0.int8.onnx'), os.path.join(kd, 'voices-v1.0.bin'))

def trim(x, sr, thr=0.012, pad=0.03):
    a = np.abs(x); idx = np.where(a > thr)[0]
    if not len(idx): return x
    return x[max(0, idx[0] - int(pad * sr)): idx[-1] + int(pad * sr)]

res = {}
for name, s in spec.items():
    x, sr = k.create(s['text'], voice=s['voice'], speed=s.get('speed', 1.0), lang='en-us')
    x = trim(np.asarray(x, dtype=np.float32), sr)
    x = x * (0.9 / max(1e-6, float(np.abs(x).max())))
    sf.write(os.path.join(out, f't_{name}.wav'), x, sr, subtype='PCM_16')
    # mouth openness: smoothed loudness in 1/30 s windows, scaled 0..1
    win = sr // 30; n = len(x) // win + 1
    env = np.array([np.sqrt(np.mean(x[i * win:(i + 1) * win] ** 2)) if len(x[i * win:(i + 1) * win]) else 0 for i in range(n)])
    env = env / max(1e-6, np.percentile(env, 92)); env = np.clip(env, 0, 1)
    sm = np.convolve(env, [0.25, 0.5, 0.25], mode='same')
    res[name] = {'dur': round(len(x) / sr, 3), 'env': [round(float(v), 3) for v in sm]}
json.dump(res, open(os.path.join(out, 'lines.json'), 'w'))
print({n: r['dur'] for n, r in res.items()})
