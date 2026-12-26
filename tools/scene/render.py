"""Time one Cycles frame of Kōyō 03 with the settings saved in the file.

  blender --background --factory-startup --disable-autoexec 03.blend \
      -P tools/scene/render.py -- <output.png> <report.json> [percent] [samples] [threshold] [bounces] [light]
"""

import json
import sys
import time

import bpy

args = sys.argv[sys.argv.index("--") + 1 :]
scene = next(s for s in bpy.data.scenes if "Blue hour" in s.name)
bpy.context.window.scene = scene
scene.frame_set(1)
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
c = scene.cycles
c.device = "GPU"
if len(args) > 2:
    scene.render.resolution_percentage = int(args[2])
if len(args) > 3 and float(args[3]):
    c.samples = int(args[3])
if len(args) > 4:
    c.adaptive_threshold = float(args[4])
if len(args) > 5:
    c.max_bounces = int(args[5])
if len(args) > 6:
    c.light_sampling_threshold = float(args[6])
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "16"
scene.render.filepath = args[0]
settings = dict(
    width=round(scene.render.resolution_x * scene.render.resolution_percentage / 100),
    height=round(scene.render.resolution_y * scene.render.resolution_percentage / 100),
    samples=c.samples,
    adaptive=c.use_adaptive_sampling,
    threshold=round(c.adaptive_threshold, 5),
    minimum=c.adaptive_min_samples,
    denoise=c.use_denoising,
    denoiser=c.denoiser if c.use_denoising else None,
    bounces=c.max_bounces,
    light=round(c.light_sampling_threshold, 5),
    limit=c.time_limit,
)
times = []
for attempt in range(2):
    begin = time.perf_counter()
    bpy.ops.render.render(write_still=attempt == 0)
    times.append(round(time.perf_counter() - begin, 2))
report = dict(blender=bpy.app.version_string, device="Apple M4 Max, Metal", seconds=times, **settings)
open(args[1], "w").write(json.dumps(report, indent=2))
print("TIMED", json.dumps(report))
