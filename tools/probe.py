"""Bake the environment reflected in the lantern's bronze and gilding."""
import bpy
import math
import sys
from pathlib import Path
from mathutils import Euler
sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import use_cycles

dest = Path(sys.argv[sys.argv.index('--')+1])
dest.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if 'Blue hour' in s.name)
bpy.context.window.scene = scene
parent = scene.objects['Tsuri-dōrō']
for obj in parent.children:
    if obj.type != 'LIGHT':
        obj.hide_render = True

use_cycles(scene)
camera = scene.camera
camera.data.dof.use_dof = False
camera.data.shift_y = camera.data.shift_x = 0
camera.data.type = 'PANO'
camera.data.panorama_type = 'EQUIRECTANGULAR'
camera.location = parent.matrix_world.translation
camera.rotation_euler = Euler((math.pi/2, 0, 0))
scene.render.resolution_percentage = 100
scene.render.use_compositing = False
scene.cycles.max_bounces = 5
scene.cycles.adaptive_threshold = .026
scene.render.resolution_x = 4096
scene.render.resolution_y = 2048
scene.cycles.samples = 56
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '8'
scene.render.filepath = str(dest/'radiance.png')
bpy.ops.render.render(write_still=True)
