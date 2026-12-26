"""Look for Cycles settings that keep the picture and cost less time.

The reference is the render with the settings saved in the file. A second render
with another random seed shows how much two identical jobs differ by chance. A
proposal passes when its difference from the reference stays within that noise.

  blender --background --factory-startup --disable-autoexec 03.blend \
      -P tools/scene/render-search.py -- <reference.png> <work dir> <log.json>
"""

import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np

reference, work, log = (Path(a) for a in sys.argv[sys.argv.index("--") + 1 :])
work.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if "Blue hour" in s.name)
bpy.context.window.scene = scene
scene.frame_set(1)
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
c = scene.cycles
c.device = "GPU"
out = scene.render.image_settings
out.file_format, out.color_mode, out.color_depth = "PNG", "RGB", "16"
saved = dict(samples=c.samples, threshold=c.adaptive_threshold, bounces=c.max_bounces, volume=c.volume_bounces, light=c.light_sampling_threshold)


def load(path):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    a = np.empty(image.size[0] * image.size[1] * image.channels, "f4")
    image.pixels.foreach_get(a)
    a = a.reshape(image.size[1], image.size[0], image.channels)[:, :, :3]
    bpy.data.images.remove(image)
    return a


def box(a, r=3):
    k = 2 * r + 1
    s = np.pad(a, ((k, 0), (k, 0))).cumsum(0).cumsum(1)
    return (s[k:, k:] - s[:-k, k:] - s[k:, :-k] + s[:-k, :-k])[k:, k:] / (k * k)


def compare(a, b):
    difference = np.abs(a - b) * 255
    w = np.array([0.2126, 0.7152, 0.0722], "f4")
    x, y = (a @ w).astype("f8"), (b @ w).astype("f8")
    mx, my = box(x), box(y)
    vx, vy, cov = box(x * x) - mx * mx, box(y * y) - my * my, box(x * y) - mx * my
    c1, c2 = 0.01**2, 0.03**2
    ssim = ((2 * mx * my + c1) * (2 * cov + c2)) / ((mx * mx + my * my + c1) * (vx + vy + c2))
    return dict(levels=round(float(difference.mean()), 4), worst=round(float(np.percentile(difference, 99.9)), 2), ssim=round(float(ssim.mean()), 5))


truth = load(reference)
rows = []


def attempt(name, seed=0, **settings):
    use = {**saved, **settings}
    c.samples, c.adaptive_threshold, c.max_bounces = use["samples"], use["threshold"], use["bounces"]
    c.volume_bounces, c.light_sampling_threshold = use["volume"], use["light"]
    c.seed = seed
    target = work / f"{name}.png"
    scene.render.filepath = str(target)
    begin = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    seconds = round(time.perf_counter() - begin, 1)
    row = dict(name=name, seconds=seconds, seed=seed, **{k: round(v, 5) for k, v in use.items()}, **compare(truth, load(target)))
    rows.append(row)
    log.write_text(json.dumps(dict(saved=saved, rows=rows), indent=1))
    print("ROW", json.dumps(row), flush=True)
    return row


noise = attempt("another-seed", seed=1)
limit = noise["levels"] * 1.15


def passes(row):
    row["kept"] = row["levels"] <= limit
    log.write_text(json.dumps(dict(saved=saved, noise=noise["levels"], limit=limit, rows=rows), indent=1))
    return row["kept"]


best = noise
# Walk the two costly settings down together, then refine around the last success.
ladder = [(0.01, 320), (0.02, 256), (0.03, 192), (0.05, 128), (0.08, 96), (0.12, 64)]
good, bad = (saved["threshold"], saved["samples"]), None
for i, (threshold, samples) in enumerate(ladder):
    row = attempt(f"step-{i}", seed=2, threshold=threshold, samples=samples)
    if passes(row):
        good = (threshold, samples)
        best = min(best, row, key=lambda r: r["seconds"])
    else:
        bad = (threshold, samples)
        break
if bad:
    for i in range(2):
        middle = (float(np.sqrt(good[0] * bad[0])), int(round((good[1] * bad[1]) ** 0.5)))
        row = attempt(f"between-{i}", seed=2, threshold=middle[0], samples=middle[1])
        if passes(row):
            good = middle
            best = min(best, row, key=lambda r: r["seconds"])
        else:
            bad = middle
for i, change in enumerate((dict(bounces=5), dict(bounces=4), dict(light=0.02), dict(light=0.05))):
    settings = dict(threshold=good[0], samples=good[1])
    settings.update({k: best[k] for k in ("bounces", "light") if k in best})
    settings.update(change)
    row = attempt(f"trim-{i}", seed=2, **settings)
    if passes(row):
        best = min(best, row, key=lambda r: r["seconds"])
print("BEST", json.dumps(best), flush=True)
log.write_text(json.dumps(dict(saved=saved, noise=noise["levels"], limit=limit, best=best, rows=rows), indent=1))
