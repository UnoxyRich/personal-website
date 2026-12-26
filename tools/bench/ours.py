"""Write the triangles the page draws from the seat as one plain list, so a benchmark can
draw them with the same shader as the original scene.

  node tools/bench/lantern.mjs public/scene/lantern.bin <output dir>
  python tools/bench/ours.py <raw> <assembled set> <output dir>
"""

import json
import sys
from pathlib import Path

import numpy as np

raw, src, out = (Path(p) for p in sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)
info = json.loads((src / "set.json").read_text())
eye = np.array(json.loads((raw / "scene.json").read_text())["eye"])
points, faces, base, counts = [], [], 0, {}


def add(name, p, t):
    global base
    points.append(p.astype("f4"))
    faces.append((t + base).astype("u4"))
    base += len(p)
    counts[name] = len(t)


for layer in info["solids"]:
    name = layer["name"]
    add(name, np.fromfile(src / f"{name}.position.f32", "<f4").reshape(-1, 3), np.fromfile(src / f"{name}.index.u32", "<u4").reshape(-1, 3)[: layer["seen"]].astype("i8"))
for leaf in info["leaves"]:
    n = leaf["seen"]
    root = np.fromfile(src / f"{leaf['name']}.root.f32", "<f4").reshape(-1, 3)[:n]
    axes = np.fromfile(src / f"{leaf['name']}.axes.f32", "<f4").reshape(-1, 2, 3)[:n]
    normal = np.cross(axes[:, 0], axes[:, 1])
    normal *= (np.linalg.norm(axes[:, 0], axis=1) / np.linalg.norm(normal, axis=1))[:, None]
    p = np.einsum("jk,ikl->ijl", np.array(leaf["proto"]), np.concatenate([axes, normal[:, None]], 1)) + root[:, None]
    t = np.array(leaf["levels"][2])[None] + (np.arange(n) * p.shape[1])[:, None, None]
    add(leaf["name"], p.reshape(-1, 3), t.reshape(-1, 3))
twig = np.fromfile(src / "twig.f32", "<f4").reshape(-1, 8)[: info["twigs"]["seen"]]
a, b = twig[:, :3], twig[:, 3:6]
side = np.cross(b - a, eye - (a + b) / 2)
side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
p = np.stack([a - side * twig[:, 6:7], a + side * twig[:, 6:7], b + side * twig[:, 7:8], b - side * twig[:, 7:8]], 1)
add("twigs", p.reshape(-1, 3), (np.array([[0, 1, 2], [0, 2, 3]])[None] + (np.arange(len(p)) * 4)[:, None, None]).reshape(-1, 3))
add("lantern", np.fromfile(out / "lantern.f32", "<f4").reshape(-1, 3), np.fromfile(out / "lantern.u32", "<u4").reshape(-1, 3).astype("i8"))
xyz, tri = np.concatenate(points), np.concatenate(faces)
xyz.tofile(out / "ours.positions.f32")
tri.tofile(out / "ours.triangles.u32")
(out / "ours.json").write_text(json.dumps(dict(vertices=len(xyz), triangles=len(tri), parts=counts)))
print(json.dumps(dict(vertices=len(xyz), triangles=len(tri), parts=counts)))
