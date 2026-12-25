"""The real camera, material sets, and object domains of the nine scenes.

Object slots are relative to camera-visible collections. Every solid surface
receives lighting independently of the nearby moving props and foliage.
"""

from pathlib import Path
import bpy
import re

key = Path(bpy.data.filepath).stem
scene = next(s for s in bpy.data.scenes if ("Nightfall" if key == "09" else "Blue hour") in s.name)
bpy.context.window.scene = scene
scene.frame_set(1)
camera = scene.camera
camera.data.dof.use_dof = False
view = camera.matrix_world.inverted()

# props, architecture, foliage. Unlisted sets are distant valley radiance.
sets = {
    "01": ([4, 15], [0, 1, 2, 3, 18], [7, 8, 9, 10, 12, 14, 17]),
    "02": ([0, 1, 8, 9], [7, 10], [2, 3, 4, 5]),
    "03": ([15], [0, 1, 2, 3, 13, 18], [6, 7, 8, 9, 11, 14, 17]),
    "04": ([4, 14, 16, 17], [0, 1, 2, 3], [5, 6, 7, 8, 9, 10, 11, 15]),
    "05": ([0, 14], [1, 2, 3, 11, 12], [5, 6, 7, 8, 13]),
    "06": ([11, 12], [0, 1, 2, 3, 4, 8, 9, 13], [5, 6, 7]),
    "07": ([0, 12, 14], [1, 2, 3, 4, 11, 15], [6, 7, 8, 9, 10, 13]),
    "08": ([9], [10], [0, 1, 2, 3, 4, 5, 6]),
    "09": ([0, 8, 11, 12], [1, 2, 3], [4, 5, 6, 7, 10]),
}


def frustum():
    upper, _, lower, _ = camera.data.view_frame(scene=scene)
    return [float(x / -upper.z) for x in (lower.x, upper.x, lower.y, upper.y)]


def contents():
    seen = set()
    slot = -1
    for group in scene.collection.children:
        if group.hide_render:
            continue
        items = [
            o
            for o in group.all_objects
            if o.type in ("MESH", "CURVE") and not o.hide_render and o.visible_camera
        ]
        if not items:
            continue
        slot += 1
        layer = next(
            (kind for kind, ids in zip(("object", "room", "garden"), sets[key]) if slot in ids), "sky"
        )
        for obj in items:
            if obj.name in seen:
                continue
            seen.add(obj.name)
            name = obj.name.lower()
            mat = obj.material_slots[0].name if len(obj.material_slots) else ""
            # The tea has its own translucent material. Keep all three
            # volumes out of the room bake so their curls can move freely.
            if key == "04" and "traces of steam" in mat.lower():
                yield slot, "object", obj, mat
                continue
            # Volume containers and transparent optics are never opaque meshes.
            if (
                re.search(
                    r"mist|haze|still air|a halo in|the last rain|air above|silver air|smoke|rain on the sill|first curl|wool nap",
                    name,
                )
                or "Old glass" in mat
            ):
                continue
            if key == "07" and "hill path" in name:
                continue
            if key == "05" and "rime" in name:
                continue
            yield slot, layer, obj, mat
