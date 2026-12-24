"""Shared coordinates and collection selection for Kōyō 03, in metres."""
import re

ROOM = {1, 2, 3, 4, 5, 18, 19}
GARDEN = {8, 9, 10, 12, 15, 17}

def collection_id(collection):
    match = re.search(r'(\d+)\s*\|', collection.name)
    if match:
        return int(match[1])
    if 'Looking to the east' in collection.name:
        return 3
    if 'Under the maple' in collection.name:
        return 18
    return 0

def geometry(scene, collections):
    seen = set()
    for c in scene.collection.children:
        kind = collection_id(c)
        if kind not in collections or c.hide_render:
            continue
        for o in c.objects:
            if o.name not in seen and o.type in ('MESH', 'CURVE') and not o.hide_render and o.visible_camera:
                seen.add(o.name)
                yield kind, o

def use_cycles(scene):
    import bpy
    prefs = bpy.context.preferences.addons['cycles'].preferences
    backend = next((name for name, *_ in prefs.get_device_types(bpy.context)
                    if name in ('METAL', 'OPTIX', 'HIP', 'CUDA')), None)
    if backend:
        prefs.compute_device_type = backend
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == backend
    scene.cycles.device = 'GPU' if backend else 'CPU'
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .023
