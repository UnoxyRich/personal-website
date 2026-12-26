"""Turn the kept proposals into web layers.

Reads the raw export and the result of fit.cpp. Writes flat arrays to the output
folder: solid layers, leaf and twig instances, the far ridge, and the flags that
say which triangles the player can see. compress.mjs packs them for the browser.

  python assemble.py <raw> <fit output> <output> <visible binary> <shade binary>
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

raw, fitted, out = (Path(p) for p in sys.argv[1:4])
visible, shade = sys.argv[4:6]
out.mkdir(parents=True, exist_ok=True)
scene = json.loads((raw / "scene.json").read_text())
items = scene["items"]
P = np.memmap(raw / "positions.f32", "<f4", "r").reshape(-1, 3)
T = np.memmap(raw / "triangles.u32", "<u4", "r").reshape(-1, 3)

LAYER = {1: "room", 2: "room", 3: "room", 4: "room", 5: "room", 18: "room", 19: "room", 6: "hall", 7: "outer", 20: "hall"}
LAYER.update({8: "wood", 10: "wood", 15: "wood", 17: "wood", 21: "wood", 13: "ground"})
# The outer shell of the room is rebuilt in the browser as inward-facing planes.
SKIP = ("Polished table top", "Slope foot", "Outer wall", "West partition", "East partition", "Ceiling", "Back wall")


def points(item):
    a = item["vertexBase"]
    return np.asarray(P[a : a + item["vertices"]], "f8")


def faces(item):
    a = item["triangleBase"]
    return np.asarray(T[a : a + item["triangles"]], "i8")


def smooth_normals(item):
    p, t = points(item), faces(item) - item["vertexBase"]
    n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    total = np.zeros_like(p)
    for k in range(3):
        np.add.at(total, t[:, k], n)
    # Join split vertices so the bark shades as one surface.
    _, first, inverse = np.unique(p.round(5), axis=0, return_index=True, return_inverse=True)
    joined = np.zeros((len(first), 3))
    np.add.at(joined, inverse.ravel(), total)
    total = joined[inverse.ravel()]
    return total / np.maximum(np.linalg.norm(total, axis=1, keepdims=True), 1e-12)


# 1. Solid layers from the kept proposals.
kept = np.fromfile(fitted / "kept.bin", "<u4")
solids = {name: [] for name in ("room", "wood", "hall", "outer")}
cursor = 0
pines = 0
while cursor < len(kept):
    index, size = int(kept[cursor]), int(kept[cursor + 1])
    tri = kept[cursor + 2 : cursor + 2 + size].reshape(-1, 3).astype("i8")
    cursor += 2 + size
    item = items[index]
    layer = LAYER.get(item["collection"])
    if item["name"].startswith("Pine"):
        # A separate crown of needles that only shades the scene.
        pines += 1
        if pines % 3:
            continue
        layer = "wood"
    if layer in solids and not any(word in item["name"] for word in SKIP):
        solids[layer].append((index, tri))

layers = {}
for name, groups in solids.items():
    normal = {}
    if name == "wood":
        for index in {g[0] for g in groups}:
            normal[index] = smooth_normals(items[index])
    tri = np.concatenate([g[1] for g in groups])
    used, inverse = np.unique(tri.ravel(), return_inverse=True)
    xyz = np.asarray(P[used], "f4")
    n = np.zeros_like(xyz)
    if name == "wood":
        for index, table in normal.items():
            a = items[index]["vertexBase"]
            inside = (used >= a) & (used < a + items[index]["vertices"])
            n[inside] = table[used[inside] - a]
    layers[name] = dict(position=xyz, normal=n, index=inverse.reshape(-1, 3).astype("u4"))
    print(name, len(tri), "triangles", len(xyz), "vertices")


# 2. Leaves. One prototype per species, one affine frame per leaf.
def fit_leaves(q, rounds=7):
    centred = q - q.mean(1, keepdims=True)
    _, _, axes = np.linalg.svd(centred[0], full_matrices=False)
    proto = centred[0] @ axes.T
    proto /= np.abs(proto[:, 0]).max()
    for _ in range(rounds):
        basis = np.concatenate([proto, np.ones((len(proto), 1))], 1)
        solved = np.linalg.lstsq(basis, q.transpose(1, 0, 2).reshape(len(proto), -1), rcond=None)[0].reshape(4, len(q), 3)
        a, b, root = solved[0], solved[1], solved[3]
        n = np.cross(a, b)
        n *= (np.linalg.norm(a, axis=1) / np.maximum(np.linalg.norm(n, axis=1), 1e-12))[:, None]
        frame = np.stack([a, b, n], 1)
        proto = np.median(np.einsum("ijk,ikl->ijl", q - root[:, None], np.linalg.inv(frame)), 0)
    return proto, a, b, root


leaf_sources = dict(
    maple=[("Momiji • first light", 44), ("Momiji • vermilion", 44), ("Windward fans", 44), ("Wind • low floating spray", 100)],
    camellia=[("Western thicket", 35), ("Eastern thicket", 35)],
)
leaves = {}
for species, sources in leaf_sources.items():
    reference, a, b, root = None, [], [], []
    for name, size in sources:
        q = points(next(i for i in items if i["name"] == name)).reshape(-1, size, 3)
        proto, la, lb, lr = fit_leaves(q)
        if reference is None:
            reference = proto
        elif size != len(reference):
            # The larger leaves have more points. Rotate their frame so the tips agree.
            tips, target = proto[[8, 22, 36, 50, 64, 78, 92]][:, :2], reference[[4, 10, 16, 22, 28, 34, 40]][:, :2]
            turn = np.linalg.lstsq(np.c_[target, np.ones(7)], tips, rcond=None)[0]
            lr = lr + turn[2, 0] * la + turn[2, 1] * lb
            la, lb = turn[0, 0] * la + turn[0, 1] * lb, turn[1, 0] * la + turn[1, 1] * lb
        else:
            turn = np.linalg.lstsq(np.c_[reference[:, :2], np.ones(size)], proto[:, :2], rcond=None)[0]
            lr = lr + turn[2, 0] * la + turn[2, 1] * lb
            la, lb = turn[0, 0] * la + turn[0, 1] * lb, turn[1, 0] * la + turn[1, 1] * lb
        a.append(la), b.append(lb), root.append(lr)
    leaves[species] = dict(proto=reference, a=np.concatenate(a), b=np.concatenate(b), root=np.concatenate(root))
    print(species, len(leaves[species]["root"]), "leaves")

def maple_faces(level):
    """Seven lobes. The middle version keeps each lobe's outline. The far version
    draws a lobe as a kite, which covers the right area with two triangles."""
    result = []
    for k in range(7):
        inner, shoulder, tip, other, notch = (6 * k + j for j in (1, 3, 4, 5, 7))
        if level == 1:
            result += [[0, inner, notch], [inner, shoulder, notch], [shoulder, other, notch], [shoulder, tip, other]]
        elif k in (0, 6):
            result += [[0, shoulder, tip]] if k == 6 else [[0, tip, other]]
        else:
            result += [[0, shoulder, tip], [0, tip, other]]
    return result


item = next(i for i in items if i["name"] == "Momiji • first light")
maple_full = (faces(item)[:42] - item["vertexBase"]).tolist()
item = next(i for i in items if i["name"] == "Western thicket")
camellia_full = (faces(item)[:48] - item["vertexBase"]).tolist()
camellia_low = [[2, 12, 10], [10, 12, 22], [10, 22, 20], [20, 22, 32], [2, 14, 12], [14, 24, 12], [12, 24, 22], [24, 32, 22]]
leaves["maple"]["levels"] = [maple_full, maple_faces(1), maple_faces(2)]
leaves["camellia"]["levels"] = [camellia_full, camellia_low, [[2, 14, 10], [10, 14, 24], [10, 24, 20], [20, 24, 32]]]

# 3. Twigs. Every branchlet is a tapered tube between two rings.
twigs = []
for item in items:
    name = item["name"]
    ring = 10 if name.endswith("branchlets") else 12 if name.endswith("shoots") else 0
    if ring:
        q = points(item).reshape(-1, ring, 3)
        half = ring // 2
        ends = [q[:, :half].mean(1), q[:, half:].mean(1)]
        radii = [np.linalg.norm(q[:, :half] - ends[0][:, None], axis=2).mean(1), np.linalg.norm(q[:, half:] - ends[1][:, None], axis=2).mean(1)]
        twigs.append(np.column_stack([ends[0], ends[1], radii[0], radii[1]]))
twigs = np.concatenate(twigs)
length = np.linalg.norm(twigs[:, :3] - twigs[:, 3:6], axis=1)
twigs = twigs[length > 0.012]
print("twigs", len(twigs), "of", len(length))

# 4. Everything as one triangle soup, to ask what the player can see.
soup_p, soup_t, owner = [], [], []
base = 0


def add(p, t, kind):
    global base
    soup_p.append(p.astype("f4"))
    soup_t.append((t + base).astype("u4"))
    owner.append((kind, len(t)))
    base += len(p)


for name, layer in layers.items():
    add(layer["position"], layer["index"], name)
for species, leaf in leaves.items():
    frame = np.stack([leaf["a"], leaf["b"]], 1)
    n = np.cross(leaf["a"], leaf["b"])
    n *= (np.linalg.norm(leaf["a"], axis=1) / np.linalg.norm(n, axis=1))[:, None]
    frame = np.concatenate([frame, n[:, None]], 1)
    level = np.array(leaf["levels"][1])
    p = np.einsum("jk,ikl->ijl", leaf["proto"], frame) + leaf["root"][:, None]
    count = len(leaf["proto"])
    t = level[None] + (np.arange(len(p)) * count)[:, None, None]
    add(p.reshape(-1, 3), t.reshape(-1, 3), species)
axis = twigs[:, 3:6] - twigs[:, :3]
axis /= np.linalg.norm(axis, axis=1, keepdims=True)
side = np.cross(axis, np.where(np.abs(axis[:, 1:2]) > 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]]))
side /= np.linalg.norm(side, axis=1, keepdims=True)
up = np.cross(axis, side)
ring = [np.cos(k * 2.0944) * side + np.sin(k * 2.0944) * up for k in range(3)]
p = np.stack([twigs[:, :3] + r * twigs[:, 6:7] for r in ring] + [twigs[:, 3:6] + r * twigs[:, 7:8] for r in ring], 1)
prism = np.array([[0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [2, 0, 3], [2, 3, 5]])
t = prism[None] + (np.arange(len(p)) * 6)[:, None, None]
add(p.reshape(-1, 3), t.reshape(-1, 3), "twig")
# The lantern and the table still block the view.
for item in items:
    if item["name"].startswith("Tsuri-dōrō") or "Polished table top" in item["name"]:
        add(points(item), faces(item) - item["vertexBase"], "block")
soup = out / "soup"
soup.mkdir(exist_ok=True)
xyz, tri = np.concatenate(soup_p), np.concatenate(soup_t)
xyz.tofile(soup / "positions.f32")
tri.tofile(soup / "triangles.u32")
print("soup", len(tri), "triangles")

# Seats the player's head can reach, plus the same seats mirrored in the table.
eye, plane = scene["eye"], -0.453
seats, mirrored = [], []
for dz in (0, -0.12):
    for dy in (-0.09, 0, 0.12):
        for dx in (-0.2, -0.1, 0, 0.1, 0.2):
            seat = [eye[0] + dx, eye[1] + dy, eye[2] + dz]
            seats += [f"{v:.4f}" for v in seat]
            mirrored += [f"{seat[0]:.4f}", f"{2 * plane - seat[1]:.4f}", f"{seat[2]:.4f}"]
flags = np.zeros(len(tri), "u1")
for bit, eyes, extra in ((1, [str(v) for v in eye], []), (2, seats, []), (4, mirrored, ["--mirror", str(plane)])):
    target = soup / "seen.u8"
    command = [visible, str(soup), str(len(xyz)), str(len(tri)), "2560", "1726", str(scene["focal"]), str(scene["shift"][1]), "-", str(target)]
    subprocess.run(command + extra + eyes, check=True, stderr=subprocess.DEVNULL)
    flags |= np.where(np.fromfile(target, "u1") & 1, bit, 0).astype("u1")

start = 0
seen = {}
for kind, count in owner:
    part = flags[start : start + count]
    seen[kind] = part if kind not in seen else np.concatenate([seen[kind], part])
    start += count
summary = {}


def subdivide(xyz, tri, limit):
    """Split long edges so baked light has somewhere to live on flat surfaces."""
    points, result, stack = xyz.tolist(), [], tri.tolist()
    middle = {}
    while stack:
        t = stack.pop()
        length = [np.linalg.norm(np.subtract(points[t[k]], points[t[(k + 1) % 3]])) for k in range(3)]
        k = int(np.argmax(length))
        if length[k] <= limit:
            result.append(t)
            continue
        a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]
        key = (min(a, b), max(a, b))
        if key not in middle:
            middle[key] = len(points)
            points.append(((np.array(points[a]) + np.array(points[b])) / 2).tolist())
        m = middle[key]
        stack += [[a, m, c], [m, b, c]]
    return np.array(points, "f4"), np.array(result, "u4")


for name, layer in layers.items():
    f = seen[name]
    if name == "room":
        # Only the part the player never sees needs this. It is gone in the final scene.
        position, extra = subdivide(layer["position"], layer["index"][f == 0], 0.42)
        layer["index"] = np.concatenate([layer["index"][f > 0], extra])
        layer["position"], layer["normal"] = position, np.zeros_like(position)
        f = np.concatenate([f[f > 0], np.zeros(len(extra), "u1")])
    need = f > 0
    order = np.argsort(~need, kind="stable")
    layer["index"], layer["flags"] = layer["index"][order], f[order]
    layer["seen"] = int(need.sum())
    summary[name] = dict(total=len(need), needed=layer["seen"], seat=int((f & 1).sum()))
for species, leaf in leaves.items():
    f = np.bitwise_or.reduce(seen[species].reshape(len(leaf["root"]), -1), 1)
    order = np.argsort(f == 0, kind="stable")
    for key in ("a", "b", "root"):
        leaf[key] = leaf[key][order]
    leaf["seen"], leaf["flags"] = int((f > 0).sum()), f[order]
    summary[species] = dict(total=len(f), needed=leaf["seen"], seat=int((f & 1).sum()))
f = np.bitwise_or.reduce(seen["twig"].reshape(len(twigs), -1), 1)
order = np.argsort(f == 0, kind="stable")
twigs, twig_seen = twigs[order], int((f > 0).sum())
summary["twig"] = dict(total=len(f), needed=twig_seen, seat=int((f & 1).sum()))
print(json.dumps(summary))

# 5. Soft sky light for the working view.
samples = []
for layer in layers.values():
    n = layer["normal"].copy()
    if not n.any():
        q, t = layer["position"], layer["index"]
        face = np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]])
        for k in range(3):
            np.add.at(n, t[:, k], face)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    samples.append(np.c_[layer["position"], n])
for leaf in leaves.values():
    samples.append(np.c_[leaf["root"], np.zeros_like(leaf["root"])])
samples.append(np.c_[(twigs[:, :3] + twigs[:, 3:6]) / 2, np.zeros((len(twigs), 3))])
np.concatenate(samples).astype("f4").tofile(soup / "samples.f32")
subprocess.run([shade, str(soup / "positions.f32"), str(soup / "triangles.u32"), str(soup / "samples.f32"), str(soup / "light.u8")], check=True)
light = np.fromfile(soup / "light.u8", "u1").reshape(-1, 2)

at = 0
manifest = dict(solids=[], leaves=[], summary=summary)


def store(name, array, kind):
    array.astype(kind).tofile(out / name)


for name, layer in layers.items():
    count = len(layer["position"])
    store(f"{name}.position.f32", layer["position"], "<f4")
    store(f"{name}.normal.f32", layer["normal"], "<f4")
    store(f"{name}.light.u8", light[at : at + count], "u1")
    store(f"{name}.index.u32", layer["index"], "<u4")
    manifest["solids"].append(dict(name=name, vertices=count, triangles=len(layer["index"]), seen=layer["seen"], smooth=name == "wood"))
    at += count
for species, leaf in leaves.items():
    count = len(leaf["root"])
    store(f"{species}.root.f32", leaf["root"], "<f4")
    store(f"{species}.axes.f32", np.c_[leaf["a"], leaf["b"]], "<f4")
    store(f"{species}.light.u8", light[at : at + count], "u1")
    manifest["leaves"].append(
        dict(name=species, count=count, seen=leaf["seen"], proto=leaf["proto"].round(4).tolist(), levels=leaf["levels"])
    )
    at += count
store("twig.f32", twigs, "<f4")
store("twig.light.u8", light[at:], "u1")
manifest["twigs"] = dict(count=len(twigs), seen=twig_seen)

# 6. The far ridge: four tree species, 1,700 placements.
ridge = [i for i in items if i["collection"] == 11]
species = {}
for item in ridge:
    species.setdefault(item["mesh"], []).append(item)
manifest["ridge"] = []
for mesh, group in species.items():
    matrix = np.array([np.r_[np.array(i["matrix"]).reshape(3, 4), [[0, 0, 0, 1]]] for i in group])
    first = group[0]
    local = np.linalg.inv(matrix[0])
    p = points(first) @ local[:3, :3].T + local[:3, 3]
    key = "".join(c for c in mesh.lower() if c.isalnum()) or f"ridge{len(manifest['ridge'])}"
    store(f"ridge.{key}.position.f32", p, "<f4")
    store(f"ridge.{key}.index.u32", faces(first) - first["vertexBase"], "<u4")
    store(f"ridge.{key}.matrix.f32", matrix[:, :3], "<f4")
    manifest["ridge"].append(dict(name=first["name"].split(".")[0], key=key, count=len(group), triangles=first["triangles"], vertices=first["vertices"]))
(out / "set.json").write_text(json.dumps(manifest))
print("ridge", [(r["name"], r["count"], r["triangles"]) for r in manifest["ridge"]])
