"""Bake material lighting and an unobstructed sky probe for the garden.

Only camera visibility changes between exposures. Reflection, transmission
and shadow rays still see the original geometry, including the foliage.
"""

import sys, json
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import use_cycles
from garden_setup import key, scene, camera, contents, frustum
from subjects import subjects

dest = Path(sys.argv[sys.argv.index("--") + 1]) / key
dest.mkdir(parents=True, exist_ok=True)
# Keep the tea table in the frame, remove the bowl, and clear the roof
# behind the onigawara so a second crest cannot appear as the eye turns.
sets = [
    (slot, "room" if key == "04" and slot == 4 else layer, obj, mat)
    for slot, layer, obj, mat in contents()
]
use_cycles(scene)
scene.render.use_compositing = False
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "8"
scene.cycles.max_bounces = 5
scene.cycles.adaptive_threshold = 0.031
w, h = scene.render.resolution_x, scene.render.resolution_y


def bake(name, width, samples):
    scene.render.resolution_x = round(w * width / max(w, h))
    scene.render.resolution_y = round(h * width / max(w, h))
    scene.cycles.samples = samples
    scene.render.filepath = str(dest / (name + ".png"))
    (dest / (name + ".json")).write_text(json.dumps(frustum()))
    if not (dest / (name + ".png")).is_file():
        bpy.ops.render.render(write_still=True)


# Shoot the main timber and glazed tile surfaces without obstruction.
# Set the film gate slightly wider to allow for the lateral camera rail.
for slot, layer, obj, _ in sets:
    if layer in ("object", "garden") or subjects[key].includes(slot, obj):
        obj.visible_camera = False
camera.data.lens *= 0.835
if key not in ("02", "08"):
    bake("room", 3328, 32)
for _, layer, obj, _ in sets:
    if layer == "room":
        obj.visible_camera = False
camera.data.lens *= 0.69
bake("sky", 1280, 20)
# Record the light reaching the branches, for baking individual leaf tints
# into their own local instance attributes. This pass never ships to WebGL.
for _, layer, obj, _ in sets:
    if layer in ("room", "garden"):
        obj.visible_camera = True
camera.data.lens /= 0.69
bake("foliage", 2560, 20)
