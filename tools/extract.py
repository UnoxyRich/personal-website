"""Evaluate the hanging lantern in place. Never modify the source file."""
import bpy
import numpy as np
import json
import sys
from pathlib import Path
from mathutils import Matrix
from math import radians

dest = Path(sys.argv[sys.argv.index('--')+1])
dest.mkdir(parents=True,exist_ok=True)
scene = next(s for s in bpy.data.scenes if 'Blue hour' in s.name)
bpy.context.window.scene=scene
deps=bpy.context.evaluated_depsgraph_get()
lamp=scene.objects['Tsuri-dōrō']
center=lamp.matrix_world.translation
y_up=Matrix.Rotation(radians(-90),4,'X')
local=y_up @ Matrix.Translation(-center)
lens=scene.camera.data
view=dict(focal=lens.lens/lens.sensor_width,shift=lens.shift_y,
          camera=list(local @ scene.camera.matrix_world.translation),
          aspect=scene.render.resolution_x/scene.render.resolution_y)
parts=[]
for obj in sorted(lamp.children,key=lambda o:o.name):
    if obj.type not in ('MESH','CURVE') or obj.hide_render:
        continue
    evaluated=obj.evaluated_get(deps)
    mesh=evaluated.to_mesh()
    try:
        count=len(mesh.vertices)
        vertices=np.empty((count,3),dtype='f')
        mesh.vertices.foreach_get('co',vertices.ravel())
        transform=np.array(local @ evaluated.matrix_world,dtype='f')
        positions=vertices @ transform[:3,:3].T+transform[:3,3]
        triangles=np.empty((len(mesh.loop_triangles),3),dtype='i')
        mesh.loop_triangles.foreach_get('vertices',triangles.ravel())
        if np.linalg.det(transform[:3,:3])<0:
            triangles[:,[1,2]]=triangles[:,[2,1]]
        name=' '.join(obj.name.split()).split('/ ')[-1]
        metal='gold' if 'Burnished' in obj.material_slots[0].name else 'bronze'
        kind='paper' if 'washi' in name else metal
        key=str(len(parts))+'.bin'
        parts.append(dict(file=key,name=name,kind=kind,count=count,faces=len(triangles)))
        with (dest/key).open('wb') as out:
            positions.tofile(out)
            triangles.tofile(out)
    finally:
        evaluated.to_mesh_clear()
(dest/'data.json').write_text(json.dumps(dict(view=view,parts=parts),indent=2))
print('Lantern',len(parts),'parts',sum(p['faces'] for p in parts),'triangles',view)
