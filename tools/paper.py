"""Bake the chōchin's pleats, ink and woven metal from the actual 07 asset."""

import bpy, sys, json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import use_cycles
from garden_setup import scene, camera, contents, frustum

out = Path(sys.argv[sys.argv.index("--") + 1]) / "07"
use_cycles(scene)
for i, layer, o, mat in list(contents()):
    if i != 12:
        o.visible_camera = False
scene.render.resolution_percentage = 100
scene.render.resolution_x = 1536
scene.render.resolution_y = 2376
scene.render.use_compositing = False
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "8"
scene.cycles.samples = 40
camera.data.lens = 340.0
camera.data.shift_x = 0
camera.data.shift_y = 0


def center():
    l, r, b, t = frustum()
    return (l + r) * 0.5, (b + t) * 0.5


camera.data.shift_x = 1
camera.data.shift_y = 1
x, y = center()
camera.data.shift_x = -1.496 / (8.72 * x)
camera.data.shift_y = 0.315 / (8.72 * y)
print(frustum())
(out / "paper.json").write_text(json.dumps(frustum()))
scene.render.filepath = str(out / "paper.png")
bpy.ops.render.render(write_still=True)
