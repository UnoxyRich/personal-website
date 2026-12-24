"""Bake light from the same Koyo courtyard, measured at the lamp's pivot."""
import bpy
import math
import sys
from pathlib import Path
from mathutils import Euler
import numpy as np

dest = Path(sys.argv[sys.argv.index('--')+1])
dest.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if 'Blue hour' in s.name)
bpy.context.window.scene=scene
parent=scene.objects['Tsuri-dōrō']
for obj in parent.children:
    # Leave the warm bounce from the actual emitter in the environment.
    if obj.type != 'LIGHT':
        obj.hide_render = True

prefs=bpy.context.preferences.addons['cycles'].preferences
backend = next((name for name, *_ in prefs.get_device_types(bpy.context) if name in ('METAL','OPTIX','HIP','CUDA')),None)
if backend:
    prefs.compute_device_type=backend
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == backend
scene.cycles.device='GPU' if backend else 'CPU'
camera=scene.camera
camera.data.dof.use_dof=False
camera.data.shift_y=0
camera.data.shift_x=0
camera.data.type='PANO'
camera.data.panorama_type='EQUIRECTANGULAR'
camera.location=parent.matrix_world.translation
camera.rotation_euler=Euler((math.pi/2,0,0))
scene.render.resolution_percentage=100
scene.render.use_compositing=False
scene.cycles.use_denoising=True
scene.cycles.max_bounces=5
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.026

def capture(name,w,samples,fmt):
    scene.render.resolution_x=w
    scene.render.resolution_y=w//2
    scene.cycles.samples=samples
    scene.render.image_settings.file_format=fmt
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='8' if fmt=='PNG' else '32'
    scene.render.filepath=str(dest/name)
    bpy.ops.render.render(write_still=True)

# Store inverse distance at each ray, for a 3D mesh on which to reproject
# the lighting as the viewer moves around the pendant.
if '--depth-only' not in sys.argv:
    capture('radiance.png',4096,56,'PNG')
scene.render.use_compositing=True
scene.cycles.use_denoising=False
scene.view_layers[0].use_pass_z=True
group=scene.compositing_node_group
source=next(n for n in group.nodes if n.type=='R_LAYERS')
output=next(n for n in group.nodes if n.type=='GROUP_OUTPUT')
group.links.new(source.outputs['Depth'],output.inputs[0])
capture('range.exr',512,1,'OPEN_EXR')
depth=bpy.data.images.load(str(dest/'range.exr'))
channels=np.empty(512*256*4,dtype='f')
depth.pixels.foreach_get(channels)
ranges=channels.reshape(256,512,4)[:,:,0]
print('Distance percentiles (m)',np.percentile(ranges,[0,10,25,50,75,90,100]))
np.uint16(np.round(65535*.12/np.clip(ranges,.12,60))).tofile(dest/'depth.raw')
