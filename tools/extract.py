"""Extract only selected, independent 3D parts. Run in Blender with --disable-autoexec."""
import json
from math import radians
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector
import numpy as np


def clean(s):
    return ' '.join(s.split())


number = Path(bpy.data.filepath).stem
dest = Path(sys.argv[sys.argv.index('--') + 1]) / number
dest.mkdir(parents=True, exist_ok=True)
objects = bpy.data.objects
scene = next(s for s in bpy.data.scenes if ('Nightfall' if number == '09' else 'Blue hour') in s.name)
bpy.context.window.scene = scene
deps = bpy.context.evaluated_depsgraph_get()
parts = []
y_up = Matrix.Rotation(radians(-90), 4, 'X')


def frame(center, size, azimuth=0):
    return Matrix.Scale(size, 4) @ Matrix.Rotation(radians(azimuth), 4, 'Y') @ y_up @ Matrix.Translation(-Vector(center))


def camera_space():
    return next(o.matrix_world for o in objects if o.type == 'CAMERA' and o.name.startswith('02')).inverted()


def samples(label, width=512):
    """Read physical material channels from the packed Blender datablocks."""
    tex = next(x for x in bpy.data.images if label in x.name)
    w, h = tex.size
    data = np.empty(w * h * 4, dtype='f')
    tex.pixels.foreach_get(data)
    stride = w // width
    return data.reshape(h//stride, stride, width, stride, 4).mean((1, 3))


def field(name, data):
    # Six bits per material channel. Keep the rest of the pack gzip friendly.
    np.uint8(np.round(np.clip(data, 0., 1.) * 63) * 4).tofile(dest / (name + '.raw'))


def collect(o, group, xf, material, limit=0, *, evaluated=False, with_uv=False):
    # Preserve the authored topology. Only bake bevels on the near joinery.
    temp = o.evaluated_get(deps) if evaluated or o.type == 'CURVE' else None
    mesh = temp.to_mesh() if temp else o.data
    try:
        if temp and 'Thin cedar lattice' in o.name:
            # Give each straight beam enough longitudinal loops to curve up
            # at the corners of a roof without changing its bevel profile.
            bm = bmesh.new()
            bm.from_mesh(mesh)
            long_edges = [e for e in bm.edges if (xf.to_3x3() @ (e.verts[1].co-e.verts[0].co)).length > 1.]
            bmesh.ops.subdivide_edges(bm, edges=long_edges, cuts=21, use_grid_fill=True)
            bm.to_mesh(mesh)
            bm.free()
        count = len(mesh.vertices)
        vertices = np.empty((count, 3), dtype='f')
        mesh.vertices.foreach_get('co', vertices.ravel())
        m = np.array(xf, dtype='f')
        positions = vertices @ m[:3, :3].T + m[:3, 3]
        tri = np.empty((len(mesh.loop_triangles), 3), dtype='i')
        mesh.loop_triangles.foreach_get('vertices', tri.ravel())
        if np.linalg.det(m[:3, :3]) < 0:
            tri[:, [1, 2]] = tri[:, [2, 1]]
        if type(material) == str:
            material = [material]
            slots = np.zeros(len(tri), dtype='i')
        else:
            slots = np.empty(len(tri), dtype='i')
            mesh.loop_triangles.foreach_get('material_index', slots)
            assert slots.max() < len(material), (o.name, slots.max())
        filename = str(len(parts)) + '.raw'
        parts.append(dict(file=filename, group=group, source=clean(o.name), surface=material,
                          vertices=count, triangles=len(tri), uv=with_uv, limit=limit))
        with (dest / filename).open('wb') as out:
            positions.tofile(out)
            tri.tofile(out)
            slots.astype('u1').tofile(out)
            if with_uv:
                uvs = np.empty((len(mesh.loops), 2), dtype='f')
                mesh.uv_layers.active.data.foreach_get('uv', uvs.ravel())
                indices = np.empty(len(mesh.loops), dtype='i')
                mesh.loops.foreach_get('vertex_index', indices)
                uv = np.zeros((count, 2), dtype='f')
                uv[indices] = uvs
                uv.tofile(out)
    finally:
        if temp:
            temp.to_mesh_clear()


def threshold():
    lantern = frame((-.624, 3.893, .206), 6.5, 11)
    screen = frame((-1.369, 4.198, .803), 3.6)
    grain = samples('maple_albedo')[..., :3].mean(2) ** .4545
    normals = samples('maple_normal')
    field('cortex', np.stack((grain, normals[..., 0], normals[..., 1], normals[..., 2]), -1))
    for o in objects:
        n = clean(o.name)
        if n.startswith('Andon /') and o.type in ('MESH', 'CURVE'):
            name = n.split('/ ')[1].split('.')[0]
            mat = 'cypress'
            if name == 'Pleated washi':
                mat = 'paper'
            if name in ('Corner ferrule', 'Escutcheon', 'Pin', 'Pull ring'):
                mat = 'brass'
            if name in ('Foot', 'Oil drawer', 'Slipped base', 'Floor of the lamp'):
                mat = 'lacquer'
            collect(o, 'andon', lantern @ o.matrix_world, mat, evaluated=mat != 'paper')
        elif n == 'Felt runner':
            collect(o, 'runner', frame((0., .79, -.003), 1) @ o.matrix_world, 'felt')
        elif n.startswith('West •') and 'garden light' not in n and 'Yukimi' in o.users_collection[0].name:
            mat = 'shoji' if 'rice paper' in n else 'cedar'
            collect(o, 'screen', screen @ o.matrix_world, mat)


def sanctuary():
    temple = frame((138.47, 197.546, 42.4), .112, 15)
    roof = frame((.24, 33.2, 1.1), .55)
    branch = Matrix.Translation((.53, -.25, 6.8)) @ camera_space()
    instances = []
    originals = {}
    saplings = {}
    slopes = {'09': [], '10': []}
    for o in objects:
        n = clean(o.name)
        ridge = next((k for k in slopes if any(clean(c.name).startswith('Dusk / ' + k + ' ') for c in o.users_collection)), None)
        if ridge and n.startswith('Valley /'):
            if 'Forest floor' in n:
                collect(o, 'slope' + ridge, temple @ o.matrix_world, 'ridge', 5100)
                continue
            species = clean(o.data.name).split('.')[0]
            if species not in saplings:
                saplings[species] = len(saplings)
                collect(o, 'sapling', y_up, 'pine', 1280 if len(saplings) < 4 else 580)
            m = np.array(temple @ o.matrix_world @ y_up.inverted())[:3, :].flatten()
            slopes[ridge].append([saplings[species], *m])
        elif n.startswith('Three storeys') and n.endswith('.001'):
            collect(o, 'temple', temple @ o.matrix_world, ['foundation', 'plaster', 'timber', 'vermilion', 'tile'])
        elif n.startswith('Sōrin') and n.endswith('.001'):
            collect(o, 'spire', temple @ o.matrix_world, 'gilt')
        elif 'shōji tracery' in n:
            collect(o, 'windows', temple @ o.matrix_world, 'windows')
        elif n.startswith('Acer / palmatum') and '05 A.1' in o.users_collection[0].name:
            # Retain each individual transform but store the 19 leaf meshes just once.
            if o.data.name not in originals:
                originals[o.data.name] = len(originals)
                collect(o, 'canopy', Matrix.Identity(4), 'foliage', 56)
            m = np.array(branch @ o.matrix_world)[:3, :].flatten()
            instances.append([originals[o.data.name], *m])
        elif n.startswith('West maple') and 'last leaves' not in n and o.matrix_world.translation.y > 15:
            collect(o, 'bough', branch @ o.matrix_world, 'bark', 3600 if 'stem' in n or 'long lean' in n else 530)
        elif n in ('Rime / Supple twigs', 'Rime / Sun-bleached arm', 'Rime / Toward the hill'):
            collect(o, 'twigs', branch @ o.matrix_world, 'twig', 11500 if 'twigs' in n else 1750)
        elif n.startswith(('East pitch •', 'West pitch •', 'Front gable •', 'Onigawara •')):
            # Omit the local-space prototypes. Only positioned roof sections
            # belong to the hall seen behind the branches.
            center = o.matrix_world @ (sum((Vector(x) for x in o.bound_box), Vector()) / 8)
            if center.y < 29 or 'moulded tile crests' in n:
                continue
            mat, limit = 'kawara', 680
            if 'overlapping tiles' in n:
                limit = 17600
            elif 'Onigawara' in n:
                mat, limit = 'crest', 3500
            elif 'shikkui wall' in n:
                mat = 'gable'
            elif any(v in n for v in ('bargeboard', 'cypress', 'rafter', 'timbers')):
                mat, limit = 'sugi', 1750
            collect(o, 'hall', roof @ o.matrix_world, mat, limit)
    for key, trees in slopes.items():
        np.array(trees, dtype='f').tofile(dest / ('trees' + key + '.raw'))
    np.array(instances, dtype='f').tofile(dest / 'maples.raw')


def copper():
    leaf = Matrix.Scale(47, 4) @ Matrix.Translation((.0112, -.0064, .3919)) @ camera_space()
    field('veinField', samples('Vascular tissue', 1024))
    placements = {'filigree': [], 'highFork': [], 'overhang': [], 'midCrown': []}
    species = {}
    for o in objects:
        n = clean(o.name)
        if n == 'Principal / Copper 0141.001':
            collect(o, 'leaf', leaf @ o.matrix_world, 'maple', with_uv=True)
        elif n.startswith(('Rain / Dew', 'Rain / Pendant')):
            if o.matrix_world.translation.x < -.016 and o.matrix_world.translation.z > .1:
                collect(o, 'dew', leaf @ o.matrix_world, 'water', 270)
        if o.type != 'MESH' or o.hide_render:
            continue
        group = next((key for prefix, key in [
            ('Filigree • leaves', 'filigree'), ('High fork', 'highFork'),
            ('Overhang', 'overhang'), ('glowing mid-distance', 'midCrown')
        ] if any(prefix in clean(c.name) for c in o.users_collection)), None)
        if not group:
            continue
        if 'Venation' in o.data.uv_layers:
            key = o.data.name
            if key not in species:
                species[key] = len(species)
                collect(o, 'acer', Matrix.Identity(4), 'acer',
                        260 if key.startswith('Specimen') else 108)
            m = np.array(y_up @ o.matrix_world)[:3, :].flatten()
            placements[group].append([species[key], *m])
        elif n.startswith(('Laterals and petioles', 'Main leader')):
            collect(o, group, y_up @ o.matrix_world, 'twig' if 'Laterals' in n else 'bark',
                    8200 if 'Laterals' in n else 3400)
    for key, rows in placements.items():
        np.array(rows, dtype='f').tofile(dest / (key + '.raw'))


def nightfall():
    garden = frame((.727, .168, .82), 1.75)
    loam = samples('loam_albedo')[..., :3] ** .4545
    depth = samples('loam_height')[..., 0:1]
    field('loam', np.concatenate([loam, depth], axis=2))
    axis = Vector((.269, .594, .77)).normalized()
    axis_x = axis.cross(Vector((0, 0, 1))).normalized()
    axis_y = axis.cross(axis_x)
    align = Matrix((axis_x, axis_y, axis)).to_4x4()
    umbrella = Matrix.Scale(3.48, 4) @ align @ Matrix.Translation(Vector((.477, -.532, -.311)))
    np.array(garden @ umbrella.inverted(), dtype='f').tofile(dest/'rest.raw')
    for o in objects:
        n = clean(o.name)
        if o.type not in ('MESH', 'CURVE'):
            continue
        if n.startswith('Washi /'):
            collect(o, 'wagasa', umbrella @ o.matrix_world, ['persimmon', 'ivory', 'thread'])
        elif n in ('Bamboo / Inner ribs', 'Lacquered shaft', 'Wrapped grip', 'Ferrule'):
            collect(o, 'ribs' if n.startswith('Bamboo') else 'shaft', umbrella @ o.matrix_world,
                    'ribs' if n.startswith('Bamboo') else 'lacquer')
        elif n.startswith(('Night / Brass', 'Night / Runner', 'Night / Heel', 'Night / Polished')):
            collect(o, 'shaft', umbrella @ o.matrix_world, 'brass', 190)
        elif n.startswith(('Night / Crossed silk', 'Night / Rattan', 'Night / Silk bindings')):
            collect(o, 'cord', umbrella @ o.matrix_world, 'binding', 1800)
        elif 'Tōrō' in o.users_collection[0].name and 'Haircap' not in n:
            group = 'cap' if 'Kasa' in n or 'Hōju' in n else 'stone'
            budget = 18000 if 'Mushroom' in n else 4400
            collect(o, group, garden @ o.matrix_world, 'rock' if 'twig' not in n else 'twig', budget)
        elif n.startswith('Tomoshibi /'):
            flame = 'flame' in n
            collect(o, 'flame' if flame else 'oil', garden @ o.matrix_world, 'flame' if flame else 'bronze', 360)
        elif n.startswith(('Tobi-ishi / Slate', 'Roji / Damp earth')):
            earth = 'Damp' in n
            collect(o, 'path', garden @ o.matrix_world, 'soil' if earth else 'slate', 9100 if earth else 1800)
        elif n.startswith('Shibagaki / Split bamboo'):
            collect(o, 'fence', garden @ o.matrix_world, 'bamboo', 2700)
        elif n in ('Dryopteris / Ferns', 'Dryopteris / Above the stones'):
            collect(o, 'fern', garden @ o.matrix_world, 'fern', 11000)
        elif n.startswith(('Shibagaki / Stake', 'Shibagaki / Lintel', 'Plaster boundary', 'Beyond the garden')) and not n.endswith('/ Shadow'):
            collect(o, 'enclosure', garden @ o.matrix_world, 'cedar')
        elif n.startswith(('Boulder /', 'Talus /', 'Tsumi-ishi /', 'Soil in the joints', 'Spill of moss', 'Under the exposed roots')):
            center = o.matrix_world @ (sum((Vector(x) for x in o.bound_box), Vector()) / 8)
            if center.y < 4.7 and -2.65 < center.x < 2.8:
                collect(o, 'terrace', garden @ o.matrix_world, 'moss' if 'moss' in n else 'boulder', 105 if n.startswith('Boulder') else 64)
        elif n.startswith(('Acer / Left', 'Acer / Lower', 'Boughs / Mature wood', 'Far copse')):
            collect(o, 'trunks', garden @ o.matrix_world, 'bark', 2700)
        elif n.startswith(('Acer / Sparse leaves', 'Japanese maple /', 'Azalea /', 'Camellia /')):
            collect(o, 'grove', garden @ o.matrix_world, 'shrub', 4400)
        elif n.startswith(('Haircap moss', 'Moss shoots')):
            collect(o, 'haircap', garden @ o.matrix_world, 'moss', 22400 if 'Kasa' in n else 2200)
        elif n.startswith(('Koshikake /', 'Sekimori-ishi /', 'Unglazed trough')):
            mat = 'bench' if n.startswith('Koshikake') else 'slate'
            collect(o, 'details', garden @ o.matrix_world, mat, 1400)
        elif n.startswith(('Shibagaki / Hemp', 'Shibagaki / Irregular')):
            collect(o, 'details', garden @ o.matrix_world, 'binding', 850)
        elif n.startswith(('Saxifraga /', 'Sasanqua /','Ardisia /','Ophiopogon /', 'Hamamelis /','Woodland / Canopy')):
            mat = 'golden' if n.startswith('Hamamelis') else 'grass' if n.startswith('Ophiopogon') else 'shrub'
            collect(o, 'understory', garden @ o.matrix_world, mat, 6600 if mat == 'golden' else 3520)
        elif n.startswith(('Acorns,', 'Tiny pebbles', 'Momiji / Retaining', 'Moss spilling', 'Windfall / Twigs')):
            mat = 'petal' if 'Momiji' in n else 'moss' if n.startswith('Moss') else 'gravel'
            collect(o, 'litter', garden @ o.matrix_world, mat, 600 if mat=='moss' else 5400)
        elif n.startswith(('Kasa / Last leaves', 'Late autumn / Reds', 'Leaf mould', 'Momiji / Cap', 'Momiji / Fallen', 'Momiji / The lower path', 'Momiji / Leaf drifts')):
            collect(o, 'windfall', garden @ o.matrix_world, 'petal', 3250)
        elif n.startswith('Senryō /'):
            mat = 'berry' if 'Berries' in n else 'twig' if 'Stems' in n else 'shrub'
            collect(o, 'shrub', garden @ o.matrix_world, mat, 8100 if mat == 'shrub' else 3300)


{'01': threshold, '05': sanctuary, '02': copper, '09': nightfall}[number]()
(dest / 'parts.json').write_text(json.dumps(parts, ensure_ascii=False, indent=2))
print('Koyo', number, len(parts), 'parts', sum(p['triangles'] for p in parts), 'triangles')
