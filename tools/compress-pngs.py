"""Shrinks the rendered PNGs with an indexed palette. Run after render-assets.js.
Flat vector art compresses to a fraction of its size with no visible change."""
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
JOBS = [('icons/icon-192.png', 16), ('icons/icon-512.png', 16), ('icons/icon-maskable-512.png', 16),
        ('icons/apple-touch-icon.png', 16), ('og.png', 64)]

for rel, colors in JOBS:
    path = os.path.join(ROOT, rel)
    im = Image.open(path).convert('RGB')
    im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(path, optimize=True)
    print(rel, os.path.getsize(path), 'bytes')
