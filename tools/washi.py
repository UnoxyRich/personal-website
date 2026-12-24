"""Unwrap all six panels and bake Kōyō's original emissive paper shader."""
import bpy
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import use_cycles

dest = Path(sys.argv[sys.argv.index('--')+1])
scene = next(s for s in bpy.data.scenes if 'Blue hour' in s.name)
bpy.context.window.scene = scene
use_cycles(scene)
obj = next(o for o in scene.objects['Tsuri-dōrō'].children if 'Pleated washi' in o.name)
mesh = obj.data
assert len(mesh.vertices) == 6*37*33
uv = mesh.uv_layers.new(name='Emission')
mesh.uv_layers.active = uv
uv.active_render = True
for loop in mesh.loops:
    side, v = divmod(loop.vertex_index, 37*33)
    y, x = divmod(v, 37)
    uv.uv[loop.index].vector = ((side+x/36)/6, y/32)
material = obj.material_slots[0].material
nodes = material.node_tree.nodes
# Baking uses diffuse rays. Use the same luminous output as a camera ray.
strength = next(n for n in nodes if n.type == 'MATH' and n.operation == 'MAXIMUM')
for target in strength.inputs[:2]:
    for link in list(target.links):
        material.node_tree.links.remove(link)
    target.default_value = 1
texture = bpy.data.images.new('Washi', width=2304, height=896, float_buffer=True, alpha=False)
node = nodes.new('ShaderNodeTexImage')
node.image = texture
nodes.active = node
for other in scene.objects:
    if other != obj and other.type in ('MESH','LIGHT','CURVE'):
        other.hide_render = True
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
scene.cycles.samples = 8
scene.render.bake.margin = 0
bpy.ops.object.bake(type='EMIT')
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '8'
texture.save_render(str(dest/'washi.png'), scene=scene)
