"""Export camera-space *geometry* (no depth cards) and oriented individual leaves.
Coordinates are in metres. Unseen sides are retained inside the complete dolly
envelope. Each leaf has a root, midrib and cross axis measured on its donor mesh.
"""

import bpy
from collections import defaultdict
import json
import numpy as np
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from garden_setup import key, contents, view, frustum
from subjects import subjects
from contours import fit

out = Path(sys.argv[sys.argv.index("--") + 1]) / key
out.mkdir(parents=True, exist_ok=True)
frame = frustum()
l, r, b, t = frame
span = r - l
center = (l + r) * 0.5
dy = t - b
mid = (b + t) * 0.5
models = defaultdict(list)
plants = defaultdict(list)
counts = defaultdict(int)
rng = np.random.default_rng(713)
# Separate budgets keep the lantern, handrails and ornamental forms intact.
spec = {
    "01": [
        (4, "rest", 6000),
        (15, "andon", 11000),
        (0, "chamber", 20000),
        (2, "door", 11500),
        (18, "metal", 5500),
    ],
    "02": [(0, "high", 7500), (1, "filigree", 13000), (8, "fork", 5000), (9, "rain", 5000)],
    "03": [],
    "04": [
        (0, "hall", 6500),
        (1, "lattice", 11500),
        (2, "screen", 12000),
        (4, "table", 2500),
        (14, "tea", 8000),
        (16, "garden-light", 5000),
    ],
    "05": [(0, "rail", 9100), (1, "temple", 31000), (2, "courtyard", 21000), (3, "wing", 20000)],
    "06": [
        (0, "pavilion", 18000),
        (1, "roof", 29500),
        (2, "tiles", 17000),
        (4, "stream", 29000),
        (11, "lights", 6400),
    ],
    "07": [
        (0, "veranda", 10200),
        (1, "temple", 35000),
        (2, "tiles", 29000),
        (3, "hall", 23000),
        (4, "shrines", 21000),
        (12, "paper", 23500),
    ],
    "08": [(9, "shoots", 7200)],
    "09": [
        (0, "stone", 32500),
        (1, "path", 28000),
        (2, "shelter", 11000),
        (3, "terrace", 13500),
        (8, "bronze", 9000),
        (11, "parasol", 22000),
        (12, "basin", 10700),
    ],
}
names = {slot: (name, budget) for slot, name, budget in spec[key]}
limits = {"bark": 26000, "twig": 22000, "spray": 19000, "room": 25000, "object": 11000}
limits.update({name: budget for _, name, budget in spec[key]})
understory = {
    "hamamelis": 26000,
    "glossy": 46000,
    "berries": 5800,
    "boughs": 18500,
    "grasses": 19700,
    "ferns": 19000,
    "groundcover": 18500,
}
limits.update(understory)
subject = subjects.get(key)
limits.update({"crest": 14800, "veranda-lamp": 9500, "copper": 6800, "gold": 5300})
surface = {}


def values(mesh, mx):
    p = np.empty((len(mesh.vertices), 3), "f")
    mesh.vertices.foreach_get("co", p.ravel())
    return p @ mx[:3, :3].T + mx[:3, 3]


def include(p, padding=0.23):
    x, y, z = p.T
    d = -z
    return (
        (d > 0.045)
        & (abs(x - center * d) < (0.50 + padding) * span * d)
        & (abs(y - mid * d) < (0.50 + padding) * dy * d)
    )


def foliage(kind, q, style):
    # Gather axes in bulk, avoiding Python iteration over individual leaves.
    p = q[:, 0, :].copy()
    if q.shape[1] == 35 and kind == "evergreen":
        p = q[:, 2, :].copy()
    if q.shape[1] == 7 and kind == "maple":
        p = q.mean(1)
    offsets = q - p[:, None, :]
    length2 = (offsets**2).sum(-1)
    maxindex = length2.argmax(1)
    if q.shape[1] == 44:
        maxindex[:] = 22
    if q.shape[1] == 100:
        maxindex[:] = 50
    major = offsets[np.arange(len(q)), maxindex]
    size = np.maximum(np.linalg.norm(major, axis=1, keepdims=True), 1.0e-7)
    normal = np.linalg.eigh(offsets.transpose(0, 2, 1) @ offsets)[1][:, :, 0]
    lateral = np.cross(normal, major) / size
    width = np.max(np.abs(np.einsum("ijk,ik->ij", offsets, lateral)), axis=1, keepdims=True)
    cross = lateral * np.clip(width / (0.62 if kind == "maple" else 0.33), size * 0.64, size * 1.43)
    if key == "03":
        offset = np.array([-0.798, -0.288, 4.78], dtype="f")
        p += offset
        keep = np.ones(len(p), bool)
    else:
        keep = include(p, 0.17)
    if not np.any(keep):
        return
    shade = np.full((len(q), 1), style, dtype="f")
    projected = size[:, 0] / np.maximum(0.1, -p[:, 2]) / span
    # Drop distant sub-pixel foliage, never the near silhouette.
    if key != "03":
        keep &= (projected > 0.0007) | (rng.random(len(q)) < 0.14)
    plants[kind].append(np.column_stack([p, major, cross, shade])[keep].astype("f"))


def characteristic(mesh, slot, mat, name):
    n = len(mesh.vertices)
    if not n or not len(mesh.polygons):
        return
    if "carmine leaf" in mat:
        return "maple", 44 if mesh.polygons[0].vertices[2] == 7 else 100, 0
    if "wax and chlorophyll" in mat or "deep waxy green" in mat or "winter shade" in mat:
        return "evergreen", 35, 3
    if key == "06":
        if "burgundy" in mat or "ember" in mat:
            return "maple", 107 if n % 107 == 0 else 51, 0
        if "emerald" in mat or "viridian" in mat:
            return "evergreen", 11 if n % 11 == 0 else 17, 3
    if key == "08":
        if "laminae" in name:
            return "maple", 247 if n % 247 == 0 else 79, 1
        if "winter wax" in mat:
            return "evergreen", 11, 3
    if key == "09" and (slot == 5 or "ophiopogon" in name):
        return None
    if key == "09" and "sarcandra" in mat:
        # Read the connected components instead of guessing from divisors.
        # The same material is shared by 15 different understory species.
        ends = np.empty((len(mesh.edges), 2), dtype="i")
        mesh.edges.foreach_get("vertices", ends.ravel())
        runs = (np.bincount(ends.min(1), minlength=n) - np.bincount(ends.max(1), minlength=n)).cumsum()
        stride = np.flatnonzero(runs == 0)[0] + 1
        if stride < 140 and n % stride == 0:
            return "evergreen", int(stride), 3
    if key in ("02", "08") and ("anthocyanin" in mat or "after rain" in mat):
        return "maple", n, 1 if key == "08" else 0


def simplify_input(slot, layer, name, mat):
    if key == "09" and slot == 4:
        if "ophiopogon" in name:
            return "grasses"
        if "dryopteris" in name:
            return "ferns"
        if "saxifraga" in name:
            return "groundcover"
    if key == "09" and slot == 5:
        if "hamamelis" in name:
            return "hamamelis"
        if "sarcandra" in mat:
            return "glossy"
        if "ripe fruit" in mat:
            return "berries"
    if key == "09" and slot == 6 and "sarcandra" not in mat:
        return "boughs"
    if layer == "garden":
        if key == "09" and (slot in (10, 6) or "copse" in name):
            return "room"
        if "bark" in mat or "bole" in name or "branch" in name and "trunk" in name:
            return "bark"
        if re.search(
            r"petiole|venation|veins|dormant|caps|rain beads|buds|sporangia|sporophyte|drops|scales|moss shoots|lichen",
            name + " " + mat,
        ):
            return None
        if re.search(r"branches|branchlet|twigs|shoots|laterals|wood|bough", name + " " + mat):
            return "twig"
        if key == "02":
            return None
        return "spray"
    if "kiri" in name or "kiri" in mat or "air above" in name:
        return None
    if key == "06" and ("moss stars" in name or "sporangia" in name):
        return None
    if key == "09" and ("haircap moss" in name or "sporophytes" in mat):
        return None
    if key == "04" and "tea" in name and "steam" in mat:
        return None
    if "shower" in name and "drop" in name:
        return None
    return names.get(slot, (layer,))[0]


# The grass, groundcover and fern meshes are made of disconnected,
# regularly indexed blades. Decimating across blade boundaries produces
# floating triangles. Thin the patch while keeping complete blades.
patches = {"grasses": 3, "ferns": 3, "groundcover": 3}
dg = bpy.context.evaluated_depsgraph_get()
for slot, layer, o, mat in contents():
    if layer == "sky":
        continue
    name = o.name.lower()
    mat = mat.lower()
    if key == "03" and (layer != "garden" or slot not in (7, 8, 9, 11)):
        continue
    focal = subject and subject.includes(slot, o)
    if o.type == "MESH" and not focal:
        leaf = characteristic(o.data, slot, mat, name)
        if leaf:
            kind, stride, style = leaf
            mx = np.array(view @ o.matrix_world, dtype="f")
            p = values(o.data, mx)
            if len(p) % stride == 0:
                # Each high-poly Acer in 02 carries its own venation surface.
                # Sample its true axis instead of sending 60k faces per leaf.
                q = p.reshape(-1, stride, 3)
                if stride > 600:
                    q = q[:, :: max(1, stride // 350), :]
                foliage(kind, q, style)
                counts[kind] += len(o.data.loop_triangles)
                continue
    if key == "03":
        continue
    tag = subject.mesh if focal else simplify_input(slot, layer, name, mat)
    if not tag:
        continue
    if layer == "garden" and len(models[tag]) > 420:
        continue
    # Keep solid models, including the roofs, floor and articulated wooden
    # screens. The modifiers are evaluated on important foreground pieces.
    ev = None
    if (
        o.type == "CURVE"
        or (focal or layer == "object" and slot in names)
        and len(o.data.vertices) < 50000
    ):
        ev = o.evaluated_get(dg)
        mesh = ev.to_mesh()
    else:
        mesh = o.data
    try:
        if mesh is None or not len(mesh.loop_triangles):
            continue
        mx = np.array(view @ o.matrix_world, dtype="f")
        p = values(mesh, mx)
        tri = np.empty((len(mesh.loop_triangles), 3), "i")
        mesh.loop_triangles.foreach_get("vertices", tri.ravel())
        x, y, z = p.T
        d = -z
        keep = np.ones(len(tri), dtype=bool)
        for mask in (
            d < 0.05,
            x < (l - span * 0.2) * d,
            x > (r + span * 0.2) * d,
            y < (b - dy * 0.23) * d,
            y > (t + dy * 0.23) * d,
        ):
            keep &= ~mask[tri].all(1)
        tri = tri[keep]
        if not len(tri):
            continue
        if tag in patches:
            counts[tag] += len(tri)
            edges = np.empty((len(mesh.edges), 2), "i")
            mesh.edges.foreach_get("vertices", edges.ravel())
            active = (
                np.bincount(edges.min(1), minlength=len(p)) - np.bincount(edges.max(1), minlength=len(p))
            ).cumsum()
            groups = np.concatenate(([0], np.cumsum(active[:-1] == 0)))
            blades = np.unique(groups[tri[:, 0]], return_counts=True)
            candidates, faces = blades
            goal = limits[tag] // patches[tag]
            # Seed each population separately so a change to one patch
            # cannot affect the orientation or density of the next.
            order = np.random.default_rng(515).permutation(len(faces))
            keep = candidates[order[faces[order].cumsum() <= goal]]
            if not len(keep):
                continue
            tri = tri[np.isin(groups[tri[:, 0]], keep)]
        verts, idx = np.unique(tri, return_inverse=True)
        models[tag].append((p[verts], idx.reshape((-1, 3)).astype("I")))
        surface[tag] = (
            "object"
            if focal or tag in understory or key == "09" and tag in ("spray", "twig")
            else "room"
            if tag == "room" or tag == "table"
            else layer
        )
    finally:
        if ev:
            ev.to_mesh_clear()
if subject:
    fit(key, models[subject.mesh]).tofile(out / "contour.f32")
objects = []
for tag, meshes in models.items():
    with (out / (tag + ".bin")).open("wb") as f:
        for p, tri in meshes:
            p.tofile(f)
            tri.tofile(f)
    parts = [(len(p), len(tri)) for p, tri in meshes]
    objects.append(
        dict(
            name=tag,
            layer=surface[tag],
            budget=limits[tag],
            parts=parts,
            source=counts[tag] if tag in patches else None,
        )
    )
    print(key, tag, sum(m[1] for m in parts), len(parts))
fans = []
for kind, groups in plants.items():
    a = np.concatenate(groups)
    print(key, kind, len(a), counts[kind])
    a.tofile(out / (kind + ".f32"))
    fans.append(dict(kind=kind, count=len(a), original=counts[kind]))
(out / "scene.json").write_text(json.dumps(dict(frame=frame, objects=objects, fans=fans)))
