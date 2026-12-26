"""Finish the stills from tools/stills.mjs and write the measured difference.

  python tools/stills.py <stills dir> <public dir> <picture.json>
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

stills, public, report = (Path(p) for p in sys.argv[1:4])
load = lambda name: Image.open(stills / f"{name}.png").convert("RGB")
(public / "method").mkdir(parents=True, exist_ok=True)
load("share").resize((1200, 630), Image.LANCZOS).save(public / "share.jpg", quality=88, optimize=True, progressive=True)
load("outside").resize((2400, 1350), Image.LANCZOS).save(public / "method" / "outside.avif", quality=68, speed=3)
a, b = (np.asarray(load(f"seat-{n}"), "f4") for n in ("original", "live"))
gap = a - b
height, width = a.shape[:2]
report.write_text(json.dumps(dict(width=width, height=height, levels=round(float(np.abs(gap).mean()), 2), psnr=round(float(10 * np.log10(255**2 / (gap**2).mean())), 1), leaves="held still")))
x, y, s = round(0.285 * width), round(0.155 * height), 600
crop = lambda v: v[y : y + s, x : x + s]
strip = np.full((s, 3 * s + 24, 3), (4, 7, 13), "f4")
for i, part in enumerate((crop(a), crop(b), np.clip(np.abs(crop(gap)) * 8, 0, 255))):
    strip[:, i * (s + 12) : i * (s + 12) + s] = part
Image.fromarray(strip.round().astype("u1")).save(public / "method" / "compare.avif", quality=80, subsampling="4:4:4", speed=3)
print(report.read_text())
