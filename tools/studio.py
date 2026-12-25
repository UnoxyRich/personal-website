"""Measure the illuminated surface of a Kōyō subject from four directions."""

import sys
from pathlib import Path
from math import radians
import json
import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import use_cycles
from garden_setup import scene, camera, key, contents
from subjects import subjects

args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0]) / key
out.mkdir(parents=True, exist_ok=True)
subject = subjects[key]
models = {o for slot, _, o, _ in contents() if subject.includes(slot, o)}
if not models:
    raise RuntimeError(f"Missing {subject.mesh} in {key}")
print("Lighting", key, subject.mesh, len(models), "components")
for o in scene.objects:
    if o.type not in {"LIGHT", "CAMERA", "EMPTY"} and o not in models:
        o.visible_camera = False
use_cycles(scene)
scene.render.use_persistent_data = True
scene.render.use_compositing = False
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
scene.cycles.samples = 64
scene.cycles.max_bounces = 6
scene.cycles.adaptive_threshold = 0.019
origin = camera.matrix_world.copy()
lens = bpy.data.cameras.new("Surface probe")
rig = bpy.data.objects.new("Surface probe", lens)
scene.collection.objects.link(rig)
scene.camera = rig
# A bound marker otherwise restores the wide composition at render time.
for mark in scene.timeline_markers:
    mark.camera = rig
lens.type = "ORTHO"
lens.ortho_scale = subject.span
lens.clip_start = 0.0001
lens.clip_end = 3.0 * subject.span
axes = []
for i, (yaw, pitch) in enumerate(subject.angles):
    basis = Matrix.Rotation(radians(yaw), 4, "Y") @ Matrix.Rotation(-radians(pitch), 4, "X")
    axes.append([list(c) for c in basis.to_3x3().col])
    rig.matrix_world = (
        origin @ Matrix.Translation(subject.center) @ basis @ Matrix.Translation((0, 0, subject.span))
    )
    target = out / ("light-" + str(i) + ".png")
    if not target.exists():
        scene.render.filepath = str(target)
        bpy.ops.render.render(write_still=True)
(out / "subject.json").write_text(
    json.dumps(dict(name=subject.mesh, center=subject.center, span=subject.span, axes=axes))
)
