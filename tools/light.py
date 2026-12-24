"""Capture light for the moving camera. Each ray belongs to a 3D surface."""
import bpy
import math
import sys
import numpy as np
from pathlib import Path
from mathutils import Euler
sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import ROOM, GARDEN, geometry, use_cycles

dest = Path(sys.argv[sys.argv.index('--')+1])
dest.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if 'Blue hour' in s.name)
bpy.context.window.scene = scene
lamp = scene.objects['Tsuri-dōrō']
use_cycles(scene)
cam = scene.camera
cam.data.dof.use_dof = False
cam.data.shift_x = cam.data.shift_y = 0
scene.render.resolution_percentage = 100
scene.render.use_compositing = False

def capture(name, w, h, samples, fmt='PNG'):
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.cycles.samples = samples
    scene.render.image_settings.file_format = fmt
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8' if fmt == 'PNG' else '32'
    scene.render.filepath = str(dest / name)
    bpy.ops.render.render(write_still=True)

# Preserve shadowing, reflected light and the emitter in the source scene.
# Omit the close geometry only for primary rays. Nothing is saved to 03.blend.
for obj in lamp.children_recursive:
    if obj.type not in ('LIGHT', 'EMPTY'):
        obj.visible_camera = False
for _, obj in geometry(scene, ROOM):
    obj.visible_camera = False

if '--skip-canopy' not in sys.argv:
    cam.data.lens = cam.data.sensor_width * .8
    capture('canopy.png', 4800, 3000, 48)

for _, obj in geometry(scene, GARDEN):
    obj.visible_camera = False
# Retain the detail of the distant ceramic roof tiles over the narrow
# central solid angle that would get only a few hundred pixels in a dome.
if '--skip-hall' not in sys.argv:
    cam.data.lens = cam.data.sensor_width * .64
    capture('hall.png', 4096, 2560, 48)
for _, obj in geometry(scene, {6, 7}):
    obj.visible_camera = False
cam.data.type = 'PANO'
cam.data.panorama_type = 'EQUIRECTANGULAR'
cam.location = lamp.matrix_world.translation
cam.rotation_euler = Euler((math.pi/2, 0, 0))
capture('horizon.png', 5120, 2560, 44)

scene.render.use_compositing = True
scene.cycles.use_denoising = False
scene.view_layers[0].use_pass_z = True
group = scene.compositing_node_group
source = next(n for n in group.nodes if n.type == 'R_LAYERS')
output = next(n for n in group.nodes if n.type == 'GROUP_OUTPUT')
group.links.new(source.outputs['Depth'], output.inputs[0])
capture('range.exr', 512, 256, 1, 'OPEN_EXR')
depth = bpy.data.images.load(str(dest/'range.exr'))
channels = np.empty(512*256*4, dtype='f')
depth.pixels.foreach_get(channels)
ranges = channels.reshape(256, 512, 4)[:, :, 0]
print('Distance percentiles (m)', np.percentile(ranges, [0,10,25,50,75,90,100]))
np.uint16(np.round(65535*.12/np.clip(ranges,.12,60))).tofile(dest/'depth.raw')
