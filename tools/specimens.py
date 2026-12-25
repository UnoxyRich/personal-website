"""Extract the original Acer varieties and the placement of every visible leaf.

One mesh can have multiple UVs at the same vertex. Weld only those corners
that share the Venation coordinate so the seven radiating lobes stay distinct.
"""

from pathlib import Path
from collections import defaultdict
import json
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from garden_setup import contents, view, frustum
from subjects import subjects

out = Path(sys.argv[sys.argv.index("--") + 1])
out.mkdir(parents=True, exist_ok=True)
l, r, b, t = frustum()
groups = defaultdict(list)
for slot, layer, o, mat in contents():
    # The individual Copper leaf is exported with its full silhouette in terrain.py.
    if subjects["02"].includes(slot, o):
        continue
    if layer == "sky" or o.type != "MESH" or "Venation" not in o.data.uv_layers:
        continue
    matrix = np.array(view @ o.matrix_world, dtype="f")
    x, y, z = matrix[:3, 3]
    u = (x / -z - l) / (r - l)
    v = (t - y / -z) / (t - b)
    if z >= -0.02 or not (-0.17 < u < 1.17 and -0.17 < v < 1.17):
        continue
    groups[o.data].append([*matrix[:3].ravel(), *o.color[:3]])

descriptions = []
for i, (mesh, instances) in enumerate(groups.items()):
    xyz = np.empty((len(mesh.vertices), 3), "f")
    mesh.vertices.foreach_get("co", xyz.ravel())
    normals = np.empty_like(xyz)
    mesh.vertices.foreach_get("normal", normals.ravel())
    vertex = np.empty(len(mesh.loops), "i")
    mesh.loops.foreach_get("vertex_index", vertex)
    uv = np.empty((len(vertex), 2), "f")
    mesh.uv_layers["Venation"].uv.foreach_get("vector", uv.ravel())
    tri = np.empty((len(mesh.loop_triangles), 3), "i")
    mesh.loop_triangles.foreach_get("loops", tri.ravel())
    # Pack the original corner index and two twelve-bit UVs into one key.
    s, h = np.rint(uv.T * 4095).astype(np.int64)
    _, use, remap = np.unique(
        (vertex.astype(np.int64) << 24) + (s << 12) + h, return_index=True, return_inverse=True
    )
    indices = remap[tri].astype("I")
    data = np.concatenate([xyz[vertex[use]], uv[use], normals[vertex[use]]], axis=1)
    with (out / f"{i}.bin").open("wb") as f:
        data.tofile(f)
        indices.tofile(f)
        np.asarray(instances, "f").tofile(f)
    desc = dict(
        key=i, tier=mesh.name.split()[0], vertices=len(use), triangles=len(indices), count=len(instances)
    )
    descriptions.append(desc)
    print(
        mesh.name,
        len(indices),
        len(instances),
        np.round(np.percentile(-np.asarray(instances)[:, 11], [0, 50, 100]), 2),
    )
(out / "index.json").write_text(json.dumps(descriptions))
