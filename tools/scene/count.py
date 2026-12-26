"""Count what is in a scene file, the same way export.py does.

  blender --background --factory-startup --disable-autoexec scene.blend \
      -P tools/scene/count.py -- <output.json>
"""

import json
import sys
from pathlib import Path

import bpy

out = Path(sys.argv[sys.argv.index("--") + 1])
rows = []
for scene in bpy.data.scenes:
    if not scene.camera:
        continue
    bpy.context.window.scene = scene
    scene.frame_set(1)
    for obj in scene.objects:
        obj.hide_viewport = obj.hide_render
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    drawn, triangles, objects, sizes = set(), 0, 0, {}
    for instance in deps.object_instances:
        obj = instance.object
        if obj.type not in ("MESH", "CURVE"):
            continue
        volume = False
        for slot in obj.original.material_slots:
            tree = slot.material and slot.material.node_tree
            for node in tree.nodes if tree else ():
                if node.type == "OUTPUT_MATERIAL":
                    volume = node.inputs["Volume"].is_linked and not node.inputs["Surface"].is_linked
        # Curves are listed twice: once as themselves and once as their generated mesh.
        key = (obj.original.name, tuple(round(v, 5) for row in instance.matrix_world for v in row))
        if volume or key in drawn:
            continue
        drawn.add(key)
        name = obj.original.data.name if not obj.original.modifiers else obj.original.name
        if name not in sizes:
            mesh = obj.to_mesh()
            sizes[name] = len(mesh.loop_triangles) if mesh else 0
            obj.to_mesh_clear()
        if sizes[name]:
            triangles += sizes[name]
            objects += 1
    lights = sum(o.type == "LIGHT" and not o.hide_render for o in scene.objects)
    rows.append(dict(file=Path(bpy.data.filepath).name, scene=scene.name, triangles=triangles, objects=objects, lights=lights))
out.write_text(json.dumps(rows, ensure_ascii=False))
print("COUNT", json.dumps(rows, ensure_ascii=False))
