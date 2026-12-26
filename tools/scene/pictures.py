"""Encode the renders for the browser.

  python tools/scene/pictures.py <original render> <.work dir> <public/scene> [names...]

AVIF with full colour resolution keeps the red leaves sharp. On the garden part of the
original render it scores 41.6 dB at 1.07 MB, where the WebP it replaced had 37.6 dB
at 1.22 MB.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
original, work, out = (Path(p) for p in sys.argv[1:4])
only = set(sys.argv[4:])
SMALL = out / "small"
SMALL.mkdir(parents=True, exist_ok=True)


def save(name, picture, size, quality, small=0.5):
    full = picture if picture.size == size else picture.resize(size, Image.LANCZOS)
    full.save(out / f"{name}.avif", quality=quality, subsampling="4:4:4", speed=3)
    half = tuple(max(2, round(v * small)) for v in size)
    picture.resize(half, Image.LANCZOS).save(SMALL / f"{name}.avif", quality=quality - 6, subsampling="4:4:4", speed=3)
    print(f"{name:8s} {size} {(out / f'{name}.avif').stat().st_size / 1e6:.2f} MB, small {half} {(SMALL / f'{name}.avif').stat().st_size / 1e6:.2f} MB", flush=True)


def wanted(name):
    return not only or name in only


def load(path):
    return Image.open(path).convert("RGB")


# The filler renders have no lens glow, so a seam shows next to the original. Each one is
# shifted by a smooth amount, measured where the original shows the same layer.
def soften(a, sigma):
    k = max(1, int(sigma * 1.7)) | 1
    for _ in range(3):
        for axis in (0, 1):
            p = np.pad(a, [(k // 2 + 1, k // 2) if i == axis else (0, 0) for i in range(a.ndim)], mode="edge").cumsum(axis, dtype="f8")
            head, tail = [slice(None)] * a.ndim, [slice(None)] * a.ndim
            head[axis], tail[axis] = slice(k, None), slice(None, -k)
            a = ((p[tuple(head)] - p[tuple(tail)]) / k).astype("f4")
    return a


def look_up(a, u, v):
    h, w = a.shape[:2]
    x, y = np.clip(u * w - 0.5, 0, w - 1.001), np.clip((1 - v) * h - 0.5, 0, h - 1.001)
    i, j = x.astype(int), y.astype(int)
    fx, fy = (x - i)[..., None], (y - j)[..., None]
    return (a[j, i] * (1 - fx) + a[j, i + 1] * fx) * (1 - fy) + (a[j + 1, i] * (1 - fx) + a[j + 1, i + 1] * fx) * fy


def layers():
    """Which layer every pixel of the original shows: garden 1, temple 2, open sky 3, else 0."""
    import subprocess

    scene = json.loads((work / "raw" / "scene.json").read_text())
    ids = work / "seat.u64"
    if not ids.exists():
        eye = [str(v) for v in scene["eye"]]
        command = [work / "visible", work / "raw", scene["vertices"], scene["triangles"], 4272, 2880, scene["focal"], scene["shift"][1], "-", work / "seat.u8", "--image", ids]
        subprocess.run([str(c) for c in command] + eye, check=True)
    first = np.array([i["triangleBase"] for i in scene["items"]])
    kind = np.array([{8: 1, 9: 1, 10: 1, 12: 1, 15: 1, 17: 1, 21: 1, 6: 2, 7: 2, 20: 2, 13: 2}.get(i["collection"], 0) for i in scene["items"]], "u1")
    buffer = np.fromfile(ids, "<u8").reshape(2880, 4272)[::3, ::3]
    empty = (buffer >> 32) >= 0x7F000000
    owner = np.searchsorted(first, (buffer & 0xFFFFFFFF).astype("i8"), "right") - 1
    return np.where(empty, 3, kind[np.clip(owner, 0, len(kind) - 1)]).astype("u1")


def shrink(mask, by=2):
    for _ in range(by):
        p = np.pad(mask, 1, mode="edge")
        mask = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return mask


def match(picture, name, truth, shown, rays, floor=-1.0):
    """Compare with the original only where it shows the layer this picture is used for."""
    w, h = 1440, round(1440 * picture.height / picture.width)
    here = np.asarray(picture.resize((w, h), Image.BOX), "f4") / 255
    u, v = np.meshgrid((np.arange(w) + 0.5) / w, 1 - (np.arange(h) + 0.5) / h)
    x, y, ahead = rays(u, v)
    pu, pv = 0.5 + x * 1.1048689, 0.5312983 + y * 1.6388889
    # The sky picture was taken from another spot, so only the sky above the hills counts.
    inside = ahead & (y > floor) & (pu > 0.002) & (pu < 0.998) & (pv > 0.002) & (pv < 0.998)
    weight = (inside * (look_up(shown[..., None], pu, pv)[..., 0] > 0.99))[..., None].astype("f4")
    gap = np.nan_to_num(look_up(truth, pu, pv) - here)
    shift = np.zeros_like(here) + (gap * weight).sum((0, 1)) / max(1e-6, weight.sum())
    for sigma, need in ((160, 0.02), (50, 0.05), (16, 0.12)):
        share = soften(weight, sigma)
        local = soften(gap * weight, sigma) / np.maximum(share, 1e-5)
        trust = np.clip(share / need, 0, 1)
        shift = shift * (1 - trust) + local * trust
    shift = soften(shift, 8)
    before = np.abs(gap * weight).sum() / weight.sum() / 3 * 255
    after = np.abs((gap - shift) * weight).sum() / weight.sum() / 3 * 255
    print(f"{name}: {int(weight.sum())} shared pixels, difference {before:.2f} -> {after:.2f} levels, mean shift", (shift.mean((0, 1)) * 255).round(2), flush=True)
    grid = look_up(shift, *np.meshgrid((np.arange(picture.width) + 0.5) / picture.width, 1 - (np.arange(picture.height) + 0.5) / picture.height))
    return Image.fromarray((np.clip(np.asarray(picture, "f4") / 255 + grid, 0, 1) * 255).round().astype("u1"))


flat = lambda sx, sy: lambda u, v: ((u - 0.5) / sx, (v - 0.5) / sy, np.ones_like(u, bool))


def dome(u, v):
    lon, lat = (u - 0.5) * 2 * np.pi, (v - 0.5) * np.pi
    x, y, z = np.sin(lon) * np.cos(lat), np.sin(lat), np.cos(lon) * np.cos(lat)
    safe = np.where(z > 0.05, z, 1)
    return x / safe, y / safe, z > 0.05


if any(wanted(n) for n in ("room", "canopy", "hall", "horizon")):
    first = load(original)
    if wanted("room"):
        save("room", first, (4272, 2880), 87)
    truth = np.asarray(first.resize((1424, 960), Image.BOX), "f4") / 255
    kinds = layers()
    for name, size, rays, layer in (("canopy", (2880, 1800), flat(0.8, 1.28), 1), ("hall", (2880, 1800), flat(0.64, 1.024), 2), ("horizon", (4096, 2048), dome, 3)):
        if wanted(name):
            plate = load(work / "plates" / f"{name}.png").resize(size, Image.LANCZOS)
            save(name, match(plate, name, truth, shrink(kinds == layer).astype("f4"), rays, 0.06 if layer == 3 else -1.0), size, 80)
if wanted("well"):
    save("well", load(work / "plates" / "mirror.png"), (3072, 1440), 82)

if wanted("radiance"):
    save("radiance", load(work / "radiance.webp"), (1024, 512), 74)

if wanted("valley"):
    # Mist lies in the valley, thicker with distance. The shore mask marks where the lake,
    # which the page draws itself, is in front of everything in this picture.
    info = json.loads((work / "valley" / "valley.json").read_text())
    w, h = info["width"], info["height"]
    c = np.asarray(load(work / "valley" / "valley.png"), "f4") / 255
    far = np.fromfile(work / "valley" / "valley-depth.f32", "<f4").reshape(h, w)
    low, high = info["lat"]
    lat = np.radians(high - (np.arange(h) + 0.5) / h * (high - low))[:, None]
    lake = np.where(lat < -1e-4, 7.3 / np.sin(np.maximum(-lat, 1e-5)), 1e9)
    height = 4.4 + np.minimum(far, 900) * np.sin(lat)
    ground = far < 1e4
    mist = np.where(ground, (1 - np.exp(-np.maximum(far - 25, 0) / 210)) * np.exp(-np.maximum(height + 3, 0) / 26), 0)
    haze = np.array([0.13, 0.215, 0.325], "f4")
    c = c * (1 - 0.86 * mist[..., None]) + haze * 0.86 * mist[..., None]
    save("valley", Image.fromarray((c.clip(0, 1) * 255).round().astype("u1")), (w, h), 76)
    shore = Image.fromarray(((far > lake) * 255).astype("u1")).convert("RGB")
    save("shore", shore, (min(w, 2560), round(min(w, 2560) * h / w)), 70)

if wanted("states"):
    # Each light state as a share of the finished picture. One row per picture, one
    # column per state: evening only, moon, garden lamps, temple. Stored as a root.
    W, H = 1024, 512
    atlas = np.zeros((5 * H, 4 * W, 3), "f4")
    for row, name in enumerate(("room", "canopy", "hall", "horizon", "mirror")):
        read = lambda i: np.asarray(load(work / "states" / f"{name}-{i}.png").resize((W, H), Image.BOX), "f4") / 255
        done = read(4)
        for column in range(4):
            share = np.clip((read(column) + 0.004) / (done + 0.004), 0, 1)
            atlas[(4 - row) * H : (5 - row) * H, column * W : (column + 1) * W] = np.sqrt(share)
    save("states", Image.fromarray((atlas * 255).round().astype("u1")), (4 * W, 5 * H), 66)
