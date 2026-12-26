"""Render the valley for the last chapter, seen from where the page's camera ends.

The scene's own hillside, trees and temple halls are placed again around the valley.
The page projects this picture onto its live geometry from the same point, then adds
the lake and the lanterns itself. Nothing is saved back to the .blend.

  blender --background --factory-startup --disable-autoexec 03.blend \
      -P tools/scene/valley.py -- <output dir> [width] [samples]
"""

import json
import math
import re
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

arguments = sys.argv[sys.argv.index("--") + 1 :]
out = Path(arguments[0])
width = int(arguments[1]) if len(arguments) > 1 else 5120
samples = int(arguments[2]) if len(arguments) > 2 else 256
out.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if "Blue hour" in s.name)
bpy.context.window.scene = scene
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
cycles = scene.cycles
cycles.device, cycles.use_denoising, cycles.use_adaptive_sampling = "GPU", True, True
cycles.samples, cycles.adaptive_threshold = samples, 0.012 if samples > 100 else 0.05
bpy.context.view_layer.update()
lamp = scene.objects["Tsuri-dōrō"].matrix_world.translation.copy()

# Page coordinates: metres, lantern at the origin, y up, garden along -Z.
eye = (-0.9, 4.4, 0.6)
LON, LAT = (-70, 70), (-34, 56)
EYE = Vector((lamp.x + eye[0], lamp.y - eye[2], lamp.z + eye[1]))


def around(angle, far, height):
    """A point at an angle from the view axis, with its height in page coordinates."""
    a = math.radians(angle)
    return Vector((EYE.x + math.sin(a) * far, EYE.y + math.cos(a) * far, lamp.z + height))


def number(collection):
    found = re.search(r"(\d+)\s*\|", collection.name)
    return int(found[1]) if found else 3 if "Looking to the east" in collection.name else 0


groups = {}
for c in list(scene.collection.children):
    groups.setdefault(number(c), []).append(c)
    for o in c.objects:
        # The mist is lit by spotlights, and three loose crowns only cast shadows. From up
        # here they would hang in the sky.
        if "patch of mist" in o.name or o.name.startswith(("Pine", "Cryptomeria")):
            o.visible_camera = False
hills, temple, outer = groups[11][0], groups[6][0], groups[7][0]
window = next(c for c in scene.collection.children if "Looking to the east" in c.name)
# The outer hall leans, which only works from the seat. A level hall takes its place.
for o in outer.objects:
    if o.type in ("MESH", "CURVE"):
        o.visible_camera = False
        o.hide_render = True
for o in scene.objects["Tsuri-dōrō"].children_recursive:
    if o.type not in ("LIGHT", "EMPTY"):
        o.visible_camera = False


def copy_of(sources, name, where, turn, size, flip=False, lamps=()):
    """Place a collection again, turned about its own middle, at the same height."""
    group = bpy.data.collections.new(name)
    for source in sources:
        for o in source.objects:
            if o.type in ("MESH", "CURVE") and not o.hide_render and not o.name.startswith("Pine"):
                twin = o.copy()
                twin.parent = None
                twin.matrix_world = o.matrix_world.copy()
                group.objects.link(twin)
    points = [o.matrix_world @ Vector(b) for o in group.objects for b in o.bound_box]
    xs, ys = [p.x for p in points], [p.y for p in points]
    middle = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, lamp.z))
    move = Matrix.Translation(where) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Diagonal((-size if flip else size, size, size, 1)) @ Matrix.Translation(-middle)
    for lamp_name in lamps:
        for o in [o for o in scene.objects if o.type == "LIGHT" and " ".join(o.name.split()).startswith(lamp_name)]:
            twin = o.copy()
            twin.matrix_world = o.matrix_world.copy()
            twin.visible_camera = False
            group.objects.link(twin)
    for o in group.objects:
        o.matrix_world = move @ o.matrix_world
    scene.collection.children.link(group)


begin = time.perf_counter()
# Angle, distance, size, turn, height, mirrored. Near hills hold the lake, big ones close it.
ring = [
    (-47, 165, 1.0, 38, 0, True), (47, 172, 1.05, -38, 0, False),
    (-84, 150, 1.0, 78, 0, False), (84, 156, 1.0, -78, 0, True),
    (-24, 340, 2.2, 14, -2, False), (26, 370, 2.5, -16, -2, True),
    (-66, 340, 2.3, 60, -2, True), (66, 360, 2.4, -60, -2, False),
]
for i, (angle, far, size, turn, height, flip) in enumerate(ring):
    copy_of([hills], f"Hill {i}", around(angle, far, height), turn, size, flip)
halls = [
    (-23, 34, 1.0, 20, False), (-36, 58, 0.95, 30, True), (36, 52, 1.0, -28, True),
    (-52, 72, 1.0, 52, False), (53, 70, 1.05, -50, True), (-14, 92, 1.0, 6, True),
    (13, 104, 1.0, -8, False), (-42, 104, 1.0, 34, False), (28, 96, 1.0, -20, False),
    (43, 112, 1.0, -36, True), (-28, 122, 1.05, 18, True), (1, 126, 1.1, 0, False),
    (-63, 98, 1.0, 62, True), (62, 104, 1.0, -60, False),
]
for i, (angle, far, size, turn, flip) in enumerate(halls):
    copy_of([temple, window], f"Hall {i}", around(angle, far, 0.4), turn, size, flip)
    for k, (side, height, power) in enumerate(((0, -1.0, 260), (3.5, -2.0, 150))):
        light = bpy.data.lights.new(f"Hall {i} {k}", "POINT")
        light.energy, light.color, light.shadow_soft_size = power, (1.0, 0.42, 0.13), 0.5
        node = bpy.data.objects.new(light.name, light)
        node.location = around(angle, far - 9, height) + Vector((side, 0, 0))
        node.visible_camera = False
        scene.collection.objects.link(node)
# Two more maples, with the lamps that light the first one, frame the lake.
maple = [groups[k][0] for k in (8, 9, 10, 15)]
lamps = ("Gate / Maple crown", "Gate / Scarlet threads", "Gate / Light through leaves", "Moon / Behind the fork", "Moon / The high leaves", "Moon / Between the trunks", "Moss / Bark at the fork")
for i, (angle, far, turn, height, flip) in enumerate(((-47, 15, 40, 2.3, True), (45, 14, -30, 2.0, False))):
    copy_of(maple, f"Maple {i}", around(angle, far, height), turn, 1.15, flip, lamps)
# Moonlight for the new slopes, from the same side as the original.
for angle in (-60, 0, 60):
    light = bpy.data.lights.new(f"Moon {angle}", "AREA")
    light.energy, light.color, light.size = 90000, (0.35, 0.56, 1.0), 40
    node = bpy.data.objects.new(light.name, light)
    node.location = around(angle, 135, 62) + Vector((40, 0, 0))
    node.rotation_euler = (around(angle, 170, 0) - node.location).to_track_quat("-Z", "Y").to_euler()
    node.visible_camera = False
    scene.collection.objects.link(node)
print("PLACED", len(ring), "hills", len(halls), "halls", round(time.perf_counter() - begin, 1), "s", flush=True)

camera = scene.camera
camera.data.dof.use_dof = False
camera.data.shift_x = camera.data.shift_y = 0
camera.data.type, camera.data.panorama_type = "PANO", "EQUIRECTANGULAR"
camera.data.longitude_min, camera.data.longitude_max = (math.radians(v) for v in LON)
camera.data.latitude_min, camera.data.latitude_max = (math.radians(v) for v in LAT)
camera.data.clip_end = 5000
camera.rotation_euler = Euler((math.pi / 2, 0, 0))
camera.location = EYE
height = round(width * (LAT[1] - LAT[0]) / (LON[1] - LON[0]))
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = width, height, 100
scene.render.use_compositing = False
image = scene.render.image_settings
image.file_format, image.color_mode, image.color_depth = "PNG", "RGB", "16"
scene.render.filepath = str(out / "valley.png")
begin = time.perf_counter()
bpy.ops.render.render(write_still=True)
print("DONE valley", width, height, round(time.perf_counter() - begin, 1), "s", flush=True)

# Distance for every pixel. The page needs it to know where the far shore stands in
# front of the lake, and mist is laid into the valley with it.
scene.view_layers[0].use_pass_z = True
cycles.samples, cycles.use_denoising = 1, False
scene.render.use_compositing = True
group = scene.compositing_node_group
source = next(n for n in group.nodes if n.type == "R_LAYERS")
output = next(n for n in group.nodes if n.type == "GROUP_OUTPUT")
group.links.new(source.outputs["Depth"], output.inputs[0])
image.file_format, image.color_depth = "OPEN_EXR", "32"
scene.render.filepath = str(out / "valley-depth.exr")
bpy.ops.render.render(write_still=True)
depth = bpy.data.images.load(str(out / "valley-depth.exr"))
pixels = np.empty(len(depth.pixels), "f4")
depth.pixels.foreach_get(pixels)
pixels.reshape(depth.size[1], depth.size[0], -1)[::-1, :, 0].astype("<f4").tofile(out / "valley-depth.f32")
(out / "valley.json").write_text(json.dumps(dict(eye=eye, lon=LON, lat=LAT, width=width, height=height)))
print("DONE depth", depth.size[:], flush=True)
