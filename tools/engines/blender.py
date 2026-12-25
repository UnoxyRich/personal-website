"""Exchange the same two lantern meshes with each editor. Never open a source scene."""

import gzip
import json
from pathlib import Path
import struct
import sys

import bpy

source, test = map(Path, sys.argv[sys.argv.index("--") + 1 :])
test.mkdir(parents=True, exist_ok=True)
(test / "fbx").mkdir(exist_ok=True)
(test / "reports").mkdir(exist_ok=True)
materials = ("bronze", "gold", "paper")
report = {"version": bpy.app.version_string}


def read_lantern(name):
    data = gzip.decompress((source / f"{name}.kyo").read_bytes())
    size = struct.unpack_from("<I", data)[0]
    data_start = 4 + (size + 3) // 4 * 4
    header = json.loads(data[4 : 4 + size])
    assert header["version"] == 3
    vertices, faces, sections = [], [], []
    for part in header["parts"]:
        base = len(vertices)
        for i in range(part["vertices"]):
            point = struct.unpack_from("<3H", data, data_start + part["offset"] + 6 * i)
            x, y, z = [lo + dt * q for lo, dt, q in zip(part["low"], part["step"], point)]
            vertices.append((x, -z, y))  # Y-up metres to Blender's Z-up frame
        for i in range(0, part["length"], 3):
            triangle = struct.unpack_from("<3H", data, data_start + part["start"] + 2 * i)
            faces.append(tuple(base + k for k in triangle))
            sections.append(materials.index(part["kind"]))
    return vertices, faces, sections


def export_fbx(name, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    vertices, faces, sections = read_lantern(name)
    mesh = bpy.data.meshes.new("Koyo")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Koyo", mesh)
    bpy.context.collection.objects.link(obj)
    for label in materials:
        mesh.materials.append(bpy.data.materials.new(label))
    mesh.polygons.foreach_set("material_index", sections)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.fbx(
        filepath=str(path),
        object_types={"MESH"},
        axis_forward="-Z",
        axis_up="Y",
        apply_scale_options="FBX_SCALE_UNITS",
        mesh_smooth_type="FACE",
        use_mesh_modifiers=False,
        bake_anim=False,
        add_leaf_bones=False,
    )


def reimport_fbx(name, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.fbx_import(filepath=str(path))
    (obj,) = [item for item in bpy.context.scene.objects if item.type == "MESH"]
    mesh = obj.data
    mesh.calc_loop_triangles()
    with (test / "reports" / f"blender-{name}.tri").open("wb") as out:
        for triangle in mesh.loop_triangles:
            for i in triangle.vertices:
                x, y, z = obj.matrix_world @ mesh.vertices[i].co
                out.write(struct.pack("<3f", x, z, -y))
    return dict(triangles=len(mesh.loop_triangles), materials=len(mesh.materials))


for label, filename in [("source", "source"), ("optimized", "lantern")]:
    filepath = test / "fbx" / f"{label}.fbx"
    export_fbx(filename, filepath)
    report[label] = reimport_fbx(label, filepath)

(test / "reports" / "blender.json").write_text(json.dumps(report, indent=2))
print("KOYO", report)
