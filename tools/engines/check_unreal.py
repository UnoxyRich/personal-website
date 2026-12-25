"""Read actual LOD 0 index data out of the imported Unreal static mesh."""

from pathlib import Path
import json
import struct
import unreal

root = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).parent
report = {"version": unreal.SystemLibrary.get_engine_version().split("-")[0]}


def import_static_mesh(label):
    task = unreal.AssetImportTask()
    task.filename = str(root / "fbx" / f"{label}.fbx")
    task.destination_path = "/Game/KoyoTest"
    task.automated = True
    task.replace_existing = True
    task.save = False
    options = unreal.FbxImportUI()
    options.automated_import_should_detect_type = False
    options.mesh_type_to_import = unreal.FBXImportType.FBXIT_STATIC_MESH
    options.import_as_skeletal = False
    options.import_mesh = True
    options.import_materials = True
    options.import_textures = False
    data = options.static_mesh_import_data
    data.convert_scene = True
    data.convert_scene_unit = True
    data.combine_meshes = True
    data.auto_generate_collision = False
    data.generate_lightmap_u_vs = False
    data.remove_degenerates = False
    task.factory = unreal.FbxFactory()
    task.options = options
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    (mesh,) = [item for item in task.get_objects() if isinstance(item, unreal.StaticMesh)]
    mesh.set_editor_property("allow_cpu_access", True)
    return mesh


for name in ["source", "optimized"]:
    mesh = import_static_mesh(name)
    triangles = mesh.get_num_triangles(0)
    sections = mesh.get_num_sections(0)
    outfile = root / "reports" / f"unreal-{name}.tri"
    with outfile.open("wb") as stream:
        for i in range(sections):
            points, indices, *_ = unreal.ProceduralMeshLibrary.get_section_from_static_mesh(mesh, 0, i)
            packed = [struct.pack("<3f", p.x * 0.01, p.z * 0.01, p.y * 0.01) for p in points]
            for k in indices:
                stream.write(packed[k])
    if triangles * 36 != outfile.stat().st_size:
        raise RuntimeError("Incomplete geometry readback")
    report[name] = dict(triangles=triangles, materials=sections)
    unreal.log(f"KOYO {name} {triangles} triangles from {sections} sections")

(root / "reports" / "unreal.json").write_text(json.dumps(report, indent=2))
