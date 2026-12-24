"""Build a view from the active Kōyō camera, independent of any other website.

The listed parts become individually movable, full 3D meshes. The remaining
scene is rendered with those objects hidden from the camera for a depth and
radiance pass. This supplies the view behind the foreground when the eye moves.
"""
import bpy
import json
import re
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import use_cycles

# Collection slots refer to the visible evening geometry in 01–09.blend.
# Use separate triangle budgets for outlines, trim, and organic surfaces.
spec = {
    '01': [('chamber', [0,1,2,3], 6800), ('rest', [4], 4100), ('andon', [15], 4800), ('door', [17,18], 4400)],
    '02': [('vermillion', [0], 25000), ('filigree', [1], 27500), ('rain', [8,9], 4400)],
    '04': [('hall', [0,3], 7700), ('lattice', [1,2], 9100), ('table', [4], 1200), ('tea', [14], 5800)],
    '05': [('rail', [0,14], 6700), ('temple', [1], 18600), ('boughs', [7], 14700)],
    '06': [('pavilion', [0], 10800), ('roof', [1,2], 18100), ('lights', [11,12], 7500)],
    '07': [('veranda', [0,14], 9200), ('paper', [12], 15100), ('temple', [1], 14300)],
    '08': [('west', [0], 14000), ('gold', [1], 17000), ('fringe', [4], 13200), ('shoots', [9], 12300)],
    '09': [('lantern', [0], 20300), ('bronze', [8], 6200), ('parasol', [11], 12300), ('basin', [12], 7400)],
}
key = Path(bpy.data.filepath).stem
dest = Path(sys.argv[sys.argv.index('--')+1])/key
dest.mkdir(parents=True, exist_ok=True)
scene = next(s for s in bpy.data.scenes if ('Nightfall' if key=='09' else 'Blue hour') in s.name)
bpy.context.window.scene = scene
scene.frame_set(1)
camera = scene.camera
camera.data.dof.use_dof = False
world_to_eye = camera.matrix_world.inverted()
use_cycles(scene)
def frustum():
    upper, _, lower, _ = camera.data.view_frame(scene=scene)
    return [float(x/-upper.z) for x in (lower.x, upper.x, lower.y, upper.y)]
frame = frustum()
collections = []
for c in scene.collection.children:
    items = [o for o in c.all_objects if o.type in ('CURVE','MESH') and not o.hide_render and o.visible_camera]
    if items:
        collections.append(items)
seen = set()
metadata = []
dg = bpy.context.evaluated_depsgraph_get()
for label, slots, budget in spec[key]:
    parts = []
    with (dest/(label+'.bin')).open('wb') as raw:
        for i in slots:
            for obj in collections[i]:
                if obj.name in seen or re.search(r'mist|haze|wool nap|rain on the sill', obj.name, re.I):
                    continue
                if any('Old glass' in s.name for s in obj.material_slots):
                    continue
                if key=='08' and 'shoots' in obj.name.lower():
                    continue
                ev = obj.evaluated_get(dg)
                mesh = ev.to_mesh()
                try:
                    if not len(mesh.loop_triangles):
                        continue
                    xyz = np.empty((len(mesh.vertices), 3), dtype='f')
                    mesh.vertices.foreach_get('co', xyz.ravel())
                    mx = np.array(world_to_eye @ ev.matrix_world, dtype='f')
                    xyz = xyz @ mx[:3,:3].T + mx[:3,3]
                    tri = np.empty((len(mesh.loop_triangles), 3), dtype='i')
                    mesh.loop_triangles.foreach_get('vertices',tri.ravel())
                    # Leaves and details outside the whole camera envelope
                    # are never sent to the browser.
                    x,y,z = xyz.T
                    z = -z
                    keep = np.ones(len(tri), dtype=bool)
                    for test in (z<0,x<(frame[0]*1.22)*z,x>(frame[1]*1.22)*z,
                                 y<(frame[2]*1.22)*z,y>(frame[3]*1.22)*z):
                        keep &= ~np.all(test[tri], axis=1)
                    tri = tri[keep]
                    if not len(tri):
                        continue
                    used, index = np.unique(tri,return_inverse=True)
                    xyz[used].tofile(raw)
                    np.uint32(index).tofile(raw)
                    parts.append([len(used),len(tri)])
                    seen.add(obj.name)
                finally:
                    ev.to_mesh_clear()
    print(key, label, len(parts), sum(p[1] for p in parts), flush=True)
    if parts:
        metadata.append(dict(name=label,budget=budget,parts=parts))
for name in seen:
    scene.objects[name].visible_camera = False

camera.data.lens *= .91
background = frustum()
w,h = scene.render.resolution_x,scene.render.resolution_y
scale = 1792/max(w,h)
scene.render.resolution_x = round(w*scale)
scene.render.resolution_y = round(h*scale)
scene.render.resolution_percentage = 100
scene.render.use_compositing = False
scene.cycles.samples = 18
scene.cycles.adaptive_threshold = .043
scene.cycles.max_bounces = 4
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '8'
scene.render.filepath = str(dest/'light.png')
if '--only-mesh' not in sys.argv:
    bpy.ops.render.render(write_still=True)
cols = int(round(224*w/max(w,h)))
rows = int(round(224*h/max(w,h)))
if '--only-mesh' not in sys.argv:
    scene.render.resolution_x = cols
    scene.render.resolution_y = rows
    scene.render.use_compositing = True
    scene.cycles.use_denoising = False
    scene.cycles.samples = 1
    scene.view_layers[0].use_pass_z = True
    group = scene.compositing_node_group
    source = next(n for n in group.nodes if n.type=='R_LAYERS')
    output = next(n for n in group.nodes if n.type=='GROUP_OUTPUT')
    group.links.new(source.outputs['Depth'],output.inputs[0])
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_depth = '32'
    scene.render.filepath = str(dest/'range.exr')
    bpy.ops.render.render(write_still=True)
    depth = bpy.data.images.load(str(dest/'range.exr'))
    pixels = np.empty(cols*rows*4,dtype='f')
    depth.pixels.foreach_get(pixels)
    z = pixels.reshape(rows,cols,4)[:,:,0]
    print('z',np.percentile(z,[0,25,50,75,100]))
    np.float32(z).tofile(dest/'z.raw')
(dest/'scene.json').write_text(json.dumps(dict(frame=frame, background=background,
                         cols=cols,rows=rows,objects=metadata)))
