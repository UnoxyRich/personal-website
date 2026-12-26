"""Write every triangle Blender would draw for Kōyō 03 to flat binary files.

Coordinates are metres, right-handed and Y-up, with the hanging lantern at the
origin and the garden along -Z. The source .blend is opened read-only.

  blender --background --factory-startup --disable-autoexec 03.blend \
      -P tools/scene/export.py -- <output directory>
"""

import json
import re
import sys
from math import pi
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

out = Path(sys.argv[sys.argv.index("--") + 1])
out.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if "Blue hour" in s.name)
bpy.context.window.scene = scene
scene.frame_set(1)
for obj in scene.objects:
    obj.hide_viewport = obj.hide_render
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()

lamp = scene.objects["Tsuri-dōrō"]
to_web = Matrix.Rotation(-pi / 2, 4, "X") @ Matrix.Translation(-lamp.matrix_world.translation)


def collection_of(obj):
    names = [c.name for c in obj.users_collection]
    for name in names:
        found = re.search(r"(\d+)\s*\|", name)
        if found:
            return int(found[1]), name
        if "Looking to the east" in name:
            return 20, name
        if "Under the maple" in name:
            return 21, name
        if "Blue hour" in name:
            return 22, name
    return 0, names[0] if names else ""


def is_volume(obj):
    for slot in obj.material_slots:
        mat = slot.material
        if mat and mat.node_tree:
            for node in mat.node_tree.nodes:
                if node.type == "OUTPUT_MATERIAL":
                    return node.inputs["Volume"].is_linked and not node.inputs["Surface"].is_linked
    return False


positions = (out / "positions.f32").open("wb")
triangles = (out / "triangles.u32").open("wb")
items, vertex_base, triangle_base = [], 0, 0
drawn = set()
for instance in deps.object_instances:
    obj = instance.object
    if obj.type not in ("MESH", "CURVE") or is_volume(obj.original):
        continue
    # A curve is listed twice: once as itself and once as its generated mesh.
    key = (obj.original.name, tuple(round(v, 5) for row in instance.matrix_world for v in row))
    if key in drawn:
        continue
    drawn.add(key)
    mesh = obj.to_mesh()
    if mesh is None or not len(mesh.loop_triangles):
        obj.to_mesh_clear()
        continue
    xyz = np.empty(len(mesh.vertices) * 3, dtype="f4")
    mesh.vertices.foreach_get("co", xyz)
    matrix = np.array(to_web @ instance.matrix_world, dtype="f8")
    xyz = (xyz.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]).astype("f4")
    tri = np.empty(len(mesh.loop_triangles) * 3, dtype="i4")
    mesh.loop_triangles.foreach_get("vertices", tri)
    tri = tri.reshape(-1, 3).astype("u4")
    if np.linalg.det(matrix[:3, :3]) < 0:
        tri = tri[:, [0, 2, 1]]
    source = obj.original
    number, collection = collection_of(source)
    parent = source.parent.name if source.parent else ""
    materials = [s.material.name for s in source.material_slots if s.material]
    items.append(
        dict(
            name=source.name,
            parent=parent,
            collection=number,
            group=collection,
            material=materials[0] if materials else "",
            camera=bool(source.visible_camera),
            mesh=source.data.name,
            matrix=matrix[:3].round(6).ravel().tolist(),
            vertices=len(xyz),
            triangles=len(tri),
            vertexBase=vertex_base,
            triangleBase=triangle_base,
            low=xyz.min(axis=0).round(4).tolist(),
            high=xyz.max(axis=0).round(4).tolist(),
        )
    )
    positions.write(xyz.tobytes())
    triangles.write((tri + vertex_base).astype("u4").tobytes())
    vertex_base += len(xyz)
    triangle_base += len(tri)
    obj.to_mesh_clear()
positions.close()
triangles.close()

lights = []
for obj in scene.objects:
    if obj.type != "LIGHT" or obj.hide_render:
        continue
    place = to_web @ obj.matrix_world
    aim = (place.to_3x3() @ Matrix.Identity(3).col[2]) * -1
    lights.append(
        dict(
            name=" ".join(obj.name.split()),
            kind=obj.data.type,
            power=round(obj.data.energy, 4),
            color=[round(c, 4) for c in obj.data.color],
            position=[round(v, 4) for v in place.translation],
            aim=[round(v, 4) for v in aim.normalized()],
            spread=round(obj.data.spot_size, 4) if obj.data.type == "SPOT" else None,
        )
    )

camera = scene.camera
place = to_web @ camera.matrix_world
info = dict(
    blender=bpy.app.version_string,
    scene=scene.name,
    triangles=triangle_base,
    vertices=vertex_base,
    objects=len(items),
    eye=[round(v, 6) for v in place.translation],
    focal=camera.data.lens / camera.data.sensor_width,
    shift=[camera.data.shift_x, camera.data.shift_y],
    width=scene.render.resolution_x,
    height=scene.render.resolution_y,
    samples=scene.cycles.samples,
    lights=lights,
    items=items,
)
(out / "scene.json").write_text(json.dumps(info, ensure_ascii=False))
print("EXPORT", triangle_base, "triangles", vertex_base, "vertices", len(items), "objects", len(lights), "lights")
