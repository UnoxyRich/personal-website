"""Render the pictures the page projects onto its geometry.

The main one is the original render itself. It shows everything the player sees from
the seat. The others fill in what it cannot show:

  canopy   the garden without the room and the lantern
  hall     the temple without the garden
  horizon  hills and sky, all the way round
  mirror   what the water sees: the same camera, reflected in the table

`states` renders all five again while the scene's lights come on group by group:
evening sky only, moonlight, garden lamps, temple windows, lantern and room.

  blender --background --factory-startup --disable-autoexec 03.blend \
      -P tools/scene/plates.py -- plates|states <output dir> [names...]
"""

import json
import math
import re
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Vector

mode, out, *only = sys.argv[sys.argv.index("--") + 1 :]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if "Blue hour" in s.name)
bpy.context.window.scene = scene
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
cycles = scene.cycles
cycles.device = "GPU"
cycles.use_denoising = True
cycles.use_adaptive_sampling = True
bpy.context.view_layer.update()

ROOM, TABLE, GARDEN, HALL = {1, 2, 3, 4, 5, 18, 19}, {5}, {8, 9, 10, 12, 15, 17}, {6, 7}
camera = scene.camera
lamp = scene.objects["Tsuri-dōrō"]
home = camera.matrix_world.translation.copy()
WATER = lamp.matrix_world.translation.z - 0.453


def number(collection):
    found = re.search(r"(\d+)\s*\|", collection.name)
    if found:
        return int(found[1])
    return 3 if "Looking to the east" in collection.name else 18 if "Under the maple" in collection.name else 0


everything = []
for c in scene.collection.children:
    for o in c.objects:
        if o.type in ("MESH", "CURVE") and not c.hide_render and not o.hide_render:
            # The temple window is filed with the room, but it stands 18 metres outside.
            far = min((o.matrix_world @ Vector(b)).y for b in o.bound_box) > 5.9
            kind = number(c)
            if kind in ROOM and far:
                kind = 8 if o.name.startswith("Pine") else 6
            everything.append((kind, o, o.visible_camera))
lantern = [o for o in lamp.children_recursive if o.type not in ("LIGHT", "EMPTY")]


def view(kinds, no_lantern):
    for kind, o, was in everything:
        o.visible_camera = was and kind not in kinds
    for o in lantern:
        o.visible_camera = not no_lantern


saved = dict(lens=camera.data.lens, x=camera.data.shift_x, y=camera.data.shift_y, dof=camera.data.dof.use_dof, turn=camera.rotation_euler.copy())


def place(focal=None, height=None, dof=False, shift=0.0, at=None, dome=False):
    camera.data.type = "PANO" if dome else "PERSP"
    if dome:
        camera.data.panorama_type = "EQUIRECTANGULAR"
        camera.rotation_euler = Euler((math.pi / 2, 0, 0))
    else:
        camera.rotation_euler = saved["turn"]
    camera.data.lens = saved["lens"] if focal is None else camera.data.sensor_width * focal
    # A panorama must not inherit the lens shift, or the whole sky tilts by three degrees.
    camera.data.shift_x, camera.data.shift_y = (saved["x"], saved["y"]) if focal is None and not dome else (0, shift)
    camera.data.dof.use_dof = dof
    camera.location = at if at is not None else (home.x, home.y, home.z if height is None else height)
    bpy.context.view_layer.update()


# Name, what the camera must not see, camera, full size, small size for the light states.
shots = [
    ("room", (set(), False), dict(dof=saved["dof"]), None, (1068, 720)),
    ("mirror", (TABLE, False), dict(focal=1.0, height=2 * WATER - home.z, dof=saved["dof"], shift=0.21), (3072, 1440), (1024, 480)),
    ("canopy", (ROOM, True), dict(focal=0.8), (3840, 2400), (1200, 750)),
    ("hall", (ROOM | GARDEN, True), dict(focal=0.64), (3840, 2400), (1024, 640)),
    ("horizon", (ROOM | GARDEN | HALL, True), dict(dome=True, at=lamp.matrix_world.translation.copy()), (4096, 2048), (1536, 768)),
]
shots = [s for s in shots if not only or s[0] in only]
image = scene.render.image_settings
image.file_format, image.color_mode, image.color_depth = "PNG", "RGB", "16"
scene.render.resolution_percentage = 100


def render(name, size):
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(out / f"{name}.png")
    begin = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    print("DONE", name, size, round(time.perf_counter() - begin, 1), "s", flush=True)


if mode == "plates":
    cycles.samples, cycles.adaptive_threshold = 320, 0.008
    for name, (kinds, no_lantern), where, size, _ in shots:
        if size:
            view(kinds, no_lantern)
            place(**where)
            scene.render.use_compositing = name == "mirror"
            render(name, size)
    raise SystemExit

GARDEN_LAMPS = {"Gate / Maple crown", "Gate / Scarlet threads", "Gate / Light through leaves", "Hearth / Far side of the gate", "Gate / maple and moss"}
TEMPLE = {"Hall / Last embers", "Gate / sill return", "Gate / under tile"}
MOON = ("Moon ", "Cloud ", "Sky ", "Moss ", "Cloudbreak ")
MOON_TOO = {"Moonlit bough / Haze in front of the fork", "Moonlit bough / The elbow", "Shoji / Camellia on the left"}


def group(name):
    name = re.sub(r"\s+", " ", re.sub(r"\.\d+$", "", name))
    if name in GARDEN_LAMPS:
        return "garden"
    if name in TEMPLE:
        return "temple"
    return "moon" if name.startswith(MOON) or name in MOON_TOO else "lantern"


lights = {}
for o in scene.objects:
    if o.type == "LIGHT" and not o.hide_render:
        lights.setdefault(group(o.name), []).append(o)
print("LIGHTS", {k: len(v) for k, v in lights.items()}, flush=True)
(out / "lights.json").write_text(json.dumps({k: sorted(o.name for o in v) for k, v in lights.items()}, indent=1, ensure_ascii=False))
glow = {"temple": [], "lantern": []}
for m in bpy.data.materials:
    kind = "temple" if m.name.startswith("Mado   /   embers") else "lantern" if m.name.startswith("Kozo   /   Light through paper") else None
    if kind and m.node_tree:
        for node in m.node_tree.nodes:
            if node.type == "EMISSION":
                socket = node.inputs["Strength"]
                glow[kind].append((node, socket.default_value, socket.links[0].from_socket if socket.links else None))


def switch(on):
    for name, objects in lights.items():
        for o in objects:
            o.hide_render = name not in on
    for name, nodes in glow.items():
        for node, value, source in nodes:
            socket, tree = node.inputs["Strength"], node.id_data
            for link in list(socket.links):
                tree.links.remove(link)
            socket.default_value = value if name in on else 0
            if name in on and source:
                tree.links.new(source, socket)


cycles.samples, cycles.adaptive_threshold = 384, 0.008
scene.render.use_compositing = False
order = ["moon", "garden", "temple", "lantern"]
for name, (kinds, no_lantern), where, _, size in shots:
    view(kinds, no_lantern)
    place(**where)
    for i in range(5):
        switch(set(order[:i]))
        render(f"{name}-{i}", size)
