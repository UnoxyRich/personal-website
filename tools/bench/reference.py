"""Render a lateral camera sweep without writing to the original Blender scene.

  blender --background --factory-startup --disable-autoexec 03.blend \
    --python-exit-code 1 -P tools/bench/reference.py -- <run directory>

These frames are for scoring. Do not use them as textures. The last shot
repeats the centre with a different seed to show the size of sampling noise.
"""

import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
out.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if "Blue hour" in s.name)
bpy.context.window.scene = scene
scene.frame_set(1)
bpy.context.view_layer.update()
cam = scene.camera
origin = cam.matrix_world.translation.copy()
lamp = scene.objects["Tsuri-dōrō"].matrix_world.translation
delta = origin - lamp
if (delta - Vector((-.798, -4.78, -.288))).length > .0001:
    raise ValueError("Expected the original Kōyō 03 camera")
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
if not any(d.use for d in prefs.devices):
    raise RuntimeError("This reference run needs a Metal device")
cycles = scene.cycles
cycles.device = "GPU"
render = scene.render
render.resolution_percentage = 25
render.image_settings.file_format = "PNG"
render.image_settings.color_mode = "RGB"
render.image_settings.color_depth = "8"
render.use_persistent_data = True
seed = cycles.seed
run = dict(scene=scene.name.strip(), blender=bpy.app.version_string, samples=cycles.samples,
           threshold=round(cycles.adaptive_threshold, 5), bounces=cycles.max_bounces,
           denoise=cycles.use_denoising, width=render.resolution_x // 4, height=render.resolution_y // 4,
           sensorWidth=cam.data.sensor_width, lens=cam.data.lens, shiftY=cam.data.shift_y,
           seed=seed, poses=[])
print("REFERENCE", run, list(delta), list(cam.rotation_euler), flush=True)
for i, cm in enumerate((0, -10, 10, -20, 20, -5, 5, -40, 40, 0)):
    repeat = i > 0 and cm == 0
    key = "repeat" if repeat else f"{cm:+d}"
    cycles.seed = seed + int(repeat)
    cam.location = origin + Vector((cm / 100, 0, 0))
    bpy.context.view_layer.update()
    if (cam.matrix_world.translation - origin - Vector((cm / 100, 0, 0))).length > .00001:
        raise ValueError("Unexpected camera motion")
    render.filepath = str(out / f"cycles-{key}.png")
    bpy.ops.render.render(write_still=True)
    run["poses"].append(dict(key=key, xCm=cm, seed=cycles.seed))
    (out / "poses.json").write_text(json.dumps(run, indent=2) + "\n")
    print("SAVED", key, flush=True)
