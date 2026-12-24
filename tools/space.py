"""Export the actual room and garden, relative to the hanging light.

A maple contains tens of thousands of unique leaves. Fit three shared basis
vectors to the vertex layouts of each species. Nine small coefficients per
instance preserve its scale, orientation and bend, with no per-frame CPU work.
"""
import gzip
import json
from pathlib import Path
import struct
import sys
import bpy
import numpy as np
from mathutils import Matrix
from math import pi
sys.path.insert(0, str(Path(__file__).resolve().parent))
from koyo_scene import ROOM, GARDEN, geometry

dest = Path(sys.argv[sys.argv.index('--')+1])
scene = next(s for s in bpy.data.scenes if 'Blue hour' in s.name)
bpy.context.window.scene = scene
pivot = scene.objects['Tsuri-dōrō'].matrix_world.translation
local = Matrix.Rotation(-pi/2, 4, 'X') @ Matrix.Translation(-pivot)
groups = {}
leaves = {}

def vertices(obj, mesh):
    pos = np.empty((len(mesh.vertices), 3), dtype='f')
    mesh.vertices.foreach_get('co', pos.ravel())
    transform = np.array(local @ obj.matrix_world, dtype='f')
    return pos @ transform[:3, :3].T + transform[:3, 3]

def triangles(mesh):
    tri = np.empty((len(mesh.loop_triangles), 3), dtype='i')
    mesh.loop_triangles.foreach_get('vertices', tri.ravel())
    return tri

def add(label, pos, tri):
    groups.setdefault(label, []).append((pos, tri))

# Export full-size structural elements. Decimate dense bark and the tiny bronze
# fittings while preserving the exact silhouette of the beams and the doors.
for kind, obj in geometry(scene, ROOM | GARDEN | {6, 7}):
    if obj.type != 'MESH':
        continue
    mat = obj.material_slots[0].name if len(obj.material_slots) else ''
    if 'Old glass' in mat or 'Polished table top' in obj.name:
        continue
    mesh = obj.data
    if 'carmine leaf' in mat or 'wax and chlorophyll' in mat:
        stride = 35 if kind == 12 else 50 if 'floating spray' in obj.name else 44
        leaves.setdefault(stride, []).append(vertices(obj, mesh).reshape(-1, stride, 3))
        continue
    if 'petioles' in obj.name or 'shoots' in obj.name.lower():
        continue
    if 'branchlets' in obj.name:
        # Retain the branch skeleton. The tips already carry individual leaves.
        pos = vertices(obj, mesh).reshape(-1, 4, 3)
        axes = np.linalg.norm(pos[:, 0] - pos[:, 2], axis=1)
        pos = pos[axes > .045]
        tri = np.arange(4 * len(pos), dtype='i').reshape(-1, 4)[:, [0,1,2,0,2,3]]
        add('twig', pos.reshape(-1, 3), tri.reshape(-1, 3))
        continue
    if kind in (6,7):
        if max(obj.dimensions)<.19:
            continue
        label='temple'
    elif kind in ROOM:
        label = 'wood'
        if kind in (3, 19) and 'Mado' not in obj.name:
            label = 'paper' if 'rice paper' in obj.name else 'shoji'
        elif kind == 18 and 'Pine' not in obj.name:
            label = 'fern'
        elif 'Mado' in obj.name or 'Pine' in obj.name:
            label = 'far'
    else:
        label = 'bark' if 'bark' in mat else 'twig'
    if len(mesh.vertices) > 750:
        ratio = .16 if label == 'bark' else .065 if label in ('twig', 'far', 'fern') else .19
        if label == 'temple':
            ratio = .02
        mod = obj.modifiers.new(name='Preview reduction', type='DECIMATE')
        mod.ratio = ratio
        for m in obj.modifiers:
            if m != mod:
                m.show_viewport = False
        me = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    else:
        me = mesh
    tri = triangles(me)
    if len(tri):
        add(label, vertices(obj, me), tri)

blocks = bytearray()
def store(data):
    offset = len(blocks)
    blocks.extend(data.tobytes())
    blocks.extend(b'\0' * (-len(blocks) % 4))
    return offset

def quantize(values):
    low = values.min(axis=0)
    step = np.maximum(1e-9, (values.max(axis=0)-low)/65535)
    pos = np.uint16(np.rint((values-low) / step))
    return dict(offset=store(pos), count=len(values), low=low.tolist(), step=step.tolist())

shapes = []
for name, meshes in groups.items():
    start = 0
    faces = []
    for pos, tri in meshes:
        faces.append(tri+start)
        start += len(pos)
    xyz = np.concatenate([m[0] for m in meshes])
    used, tri = np.unique(np.concatenate(faces).ravel(),return_inverse=True)
    xyz = xyz[used]
    tri = tri.ravel()
    assert xyz.shape[0] < 65536 and np.max(tri) < len(xyz), (name, xyz.shape)
    print(name, len(xyz), 'vertices,', len(tri)//3, 'faces')
    shapes.append(dict(name=name, **quantize(xyz), start=store(np.uint16(tri)), size=len(tri)))

fans = []
for stride, meshes in leaves.items():
    coords = np.concatenate(meshes)
    if stride == 44:
        sample = [0] + [base + k for base in range(0, 42, 6) for k in (1, 3, 4, 5)] + [43]
    if stride == 50:
        sample = [0] + list(range(1, 50, 2))
    if stride == 35:
        sample = [17, 2, 5, 10, 15, 20, 25, 32, 29, 24, 19, 14, 9, 2]
    surface = coords[:, sample, :]
    centers = surface[:, 0]
    offsets = (surface - centers[:, None, :]).transpose(0, 2, 1).reshape(-1, len(sample))
    _, basis = np.linalg.eigh(offsets.T @ offsets)
    basis = basis[:, -3:]
    weights = offsets @ basis
    span = abs(weights).max(axis=0) / 127
    signed = np.int8(np.rint(weights/span)).reshape(-1, 3, 3).transpose(0, 2, 1)
    template = basis * span
    restored = template @ signed.astype('f')
    error = np.linalg.norm(restored + centers[:,None,:] - surface, axis=2)
    print(stride, len(coords), 'leaves. Median / P90 basis error (mm)', np.percentile(error,[50,90])*1e3)
    fans.append(dict(species='camellia' if stride == 35 else 'maple',
                     **quantize(centers), weights=store(signed), template=template.tolist()))
info = json.dumps(dict(version=1, shapes=shapes, fans=fans), separators=(',', ':')).encode()
data = struct.pack('<I', len(info)) + info + b'\0' * (-len(info)%4) + blocks
(dest/'space.kyo').write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
print('Packed', (dest/'space.kyo').stat().st_size, 'bytes')
