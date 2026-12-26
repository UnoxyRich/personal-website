"""Build the company name as real geometry, one mesh per letter.

  blender --background --factory-startup -P tools/scene/wordmark.py -- <font.ttf> <text> <output.json>

Units are ems. The origin is the centre of the word at the lowest point of its
descender, so the word can stand on the water by its tail.
"""

import json
import sys

import bpy
import numpy as np

font_path, text, output = sys.argv[sys.argv.index("--") + 1 :]
font = bpy.data.fonts.load(font_path)
scene = bpy.context.scene


def build(value):
    curve = bpy.data.curves.new("word", "FONT")
    curve.body, curve.font = value, font
    curve.size, curve.space_character = 1.0, 0.985
    curve.resolution_u = 4
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = 0.03, 0.0065, 1
    curve.offset = -0.004
    obj = bpy.data.objects.new("word", curve)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    xyz = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", xyz)
    xyz = xyz.reshape(-1, 3)
    corner = np.empty(len(mesh.loops) * 3)
    mesh.corner_normals.foreach_get("vector", corner)
    corner = corner.reshape(-1, 3)
    loops = np.empty(len(mesh.loop_triangles) * 3, "i4")
    mesh.loop_triangles.foreach_get("loops", loops)
    owner = np.empty(len(mesh.loops), "i4")
    mesh.loops.foreach_get("vertex_index", owner)
    width = xyz[:, 0].max()
    position, normal = xyz[owner[loops]], corner[loops]
    obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
    bpy.data.objects.remove(obj)
    return position, normal, width


# Split the word into connected pieces, then hand each piece to the letter whose
# span contains it. The dot of an i follows its stem.
whole, whole_normal, _ = build(text)
points, vertex = np.unique(whole.round(5), axis=0, return_inverse=True)
vertex = vertex.ravel().reshape(-1, 3)
root = np.arange(len(points))


def find(v):
    while root[v] != v:
        root[v] = root[root[v]]
        v = root[v]
    return v


for a, b, c in vertex:
    for other in (b, c):
        x, y = find(a), find(other)
        if x != y:
            root[max(x, y)] = min(x, y)
piece = np.array([find(v) for v in vertex[:, 0]])
spans = {k: (points[vertex[piece == k]].reshape(-1, 3)[:, 0].min(), points[vertex[piece == k]].reshape(-1, 3)[:, 0].max()) for k in np.unique(piece)}
stems = sorted((s for s in spans.values()), key=lambda s: s[0])
columns = []
for lo, hi in stems:
    if columns and lo < columns[-1][1] - 0.5 * (hi - lo):
        columns[-1] = (columns[-1][0], max(hi, columns[-1][1]))
    else:
        columns.append((lo, hi))
assert len(columns) == len(text), (len(columns), text)
letter = {k: int(np.argmin([abs((lo + hi) / 2 - (a + b) / 2) for a, b in columns])) for k, (lo, hi) in spans.items()}
which = np.array([letter[k] for k in piece])
low, high = whole.min(0), whole.max(0)
origin = np.array([(low[0] + high[0]) / 2, low[1], 0])
result = []
for i, char in enumerate(text):
    keep = np.repeat(which == i, 3)
    p, n = whole[keep] - origin, whole_normal[keep]
    # Share identical corners again.
    table, inverse = np.unique(np.c_[p.round(5), n.round(2)], axis=0, return_inverse=True)
    result.append(dict(char=char, position=table[:, :3].round(4).ravel().tolist(), normal=table[:, 3:].round(2).ravel().tolist(), index=inverse.ravel().tolist()))
    print(char, len(inverse) // 3, "triangles", p.min(0).round(3), p.max(0).round(3))
info = dict(text=text, width=float(high[0] - low[0]), height=float(high[1] - low[1]), baseline=float(-low[1]), letters=result)
open(output, "w").write(json.dumps(info, separators=(",", ":")))
print("WORD", info["width"], info["height"], info["baseline"], sum(len(r["index"]) // 3 for r in result))
