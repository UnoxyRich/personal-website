"""Render a lateral camera sweep without writing to the original Blender scene.

  blender --background --factory-startup --disable-autoexec 03.blend \
    --python-exit-code 1 -P tools/bench/reference.py -- <run directory> [validation|motion|boundary]

These frames are for scoring. Do not use them as textures. The lateral
sweep repeats its centre. The boundary test repeats every view with a new seed.
"""

import json
from math import cos, pi, sin
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0]).resolve()
mode = args[1] if len(args) > 1 else "sweep"
if mode not in ("sweep", "validation", "motion", "boundary"):
    raise ValueError("Use sweep, validation, motion or boundary")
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
# Validation uses eight other viewpoints on two diagonals. Coordinates are
# centimetres, in the browser's right/up/back axes. No image is used by WebGL.
offsets = [(x, 0, 0) for x in (0, -10, 10, -20, 20, -5, 5, -40, 40, 0)]
if mode == "validation":
    offsets = [(x * side, y * side, z) for side in (-1, 1)
               for x, y, z in ((7, 3, -2), (14, -4, -6), (22, 6, -9), (30, -5, -12))]
elif mode == "motion":
    # One continuous, two-second camera move with fixed light and wind.
    # The path was set before comparing either renderer. Only the camera moves.
    run["fps"] = 24
    offsets = [tuple(round(a, 5) for a in (-24 * cos(t), 4 * sin(2 * t), -8 * sin(t)))
               for t in (pi * i / 47 for i in range(48))]
elif mode == "boundary":
    # A diagnostic transect through the 0.3 to 6.9 cm smoothstep in buried().
    # The unit direction (2, 1, -2) / 3 changes all three axes at once.
    distances = [-8.1, -6.9, -5.7, -3.6, -1.5, -0.3, 0, 0.3, 1.5, 3.6, 5.7, 6.9, 8.1]
    offsets = [tuple(round(d * k / 3, 5) for k in (2, 1, -2)) for d in distances] * 2
    run["distances"] = distances
    run["seeds"] = [17, 73]
for i, (cm, vertical, back) in enumerate(offsets):
    repeat = mode == "sweep" and i > 0 and cm == 0
    if mode == "boundary":
        key = f"{i:03d}"
        cycles.seed = run["seeds"][i // len(distances)]
    else:
        key = f"{i:03d}" if mode == "motion" else "repeat" if repeat else f"{cm:+d}"
        cycles.seed = seed + int(repeat)
    shift = Vector((cm / 100, -back / 100, vertical / 100))
    cam.location = origin + shift
    bpy.context.view_layer.update()
    if (cam.matrix_world.translation - origin - shift).length > .00001:
        raise ValueError("Unexpected camera motion")
    render.filepath = str(out / f"cycles-{key}.png")
    bpy.ops.render.render(write_still=True)
    run["poses"].append(dict(key=key, xCm=cm, yCm=vertical, zCm=back, seed=cycles.seed))
    (out / "poses.json").write_text(json.dumps(run, indent=2) + "\n")
    print("SAVED", key, flush=True)
