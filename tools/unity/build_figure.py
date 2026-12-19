"""
Rigs a figure exported by export-figure.ts on a Mixamo-named skeleton and
writes it as FBX for Unity (Humanoid avatar, so Mixamo clips retarget onto it).
  blender -b -noaudio -P tools/unity/build_figure.py -- IN.json OUT.fbx [decimate_ratio]
"""
import bpy, bmesh, json, sys, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
ratio = float(argv[2]) if len(argv) > 2 else 1.0
data = json.load(open(src))
parts = data['parts']
bpy.ops.wm.read_factory_settings(use_empty=True)

def B(x, y, z):          # three.js (y up, faces +z) -> Blender (z up, faces -y)
    return Vector((x, -z, y))

# --- joints of the sculpting pose (src/art/body.ts REST, BODY in skeleton.ts)
SH, EL, WR = (0.2, 1.44), (0.404, 1.234), (0.608, 1.028)
HP, KN, AN = (0.095, 0.98), (0.156, 0.514), (0.217, 0.048)
def arm(side, t):        # point along the arm, t: 0 shoulder, 1 elbow, 2 wrist
    a, b = (SH, EL) if t <= 1 else (EL, WR)
    k = t if t <= 1 else t - 1
    return (side * (a[0] + (b[0] - a[0]) * k), a[1] + (b[1] - a[1]) * k)
handEnd = (WR[0] + (WR[0] - EL[0]) * 0.42, WR[1] + (WR[1] - EL[1]) * 0.42)

BONES = []   # name, head(three), tail(three), parent
def bone(n, h, t, p): BONES.append(('mixamorig:' + n, h, t, ('mixamorig:' + p) if p else None))
bone('Hips', (0, 0.98, 0), (0, 1.07, 0), None)
bone('Spine', (0, 1.07, 0), (0, 1.17, 0), 'Hips')
bone('Spine1', (0, 1.17, 0), (0, 1.29, 0), 'Spine')
bone('Spine2', (0, 1.29, 0), (0, 1.44, 0), 'Spine1')
bone('Neck', (0, 1.47, 0), (0, 1.54, 0), 'Spine2')
bone('Head', (0, 1.54, 0), (0, 1.76, 0), 'Neck')
bone('HeadTop_End', (0, 1.76, 0), (0, 1.86, 0), 'Head')
for side, S in ((1, 'Left'), (-1, 'Right')):
    bone(S + 'Shoulder', (side * 0.05, 1.42, -0.01), (side * SH[0], SH[1], 0), 'Spine2')
    bone(S + 'Arm', (side * SH[0], SH[1], 0), (side * EL[0], EL[1], 0), S + 'Shoulder')
    bone(S + 'ForeArm', (side * EL[0], EL[1], 0), (side * WR[0], WR[1], 0), S + 'Arm')
    bone(S + 'Hand', (side * WR[0], WR[1], 0), (side * handEnd[0], handEnd[1], 0), S + 'ForeArm')
    bone(S + 'UpLeg', (side * HP[0], HP[1], 0), (side * KN[0], KN[1], 0), 'Hips')
    bone(S + 'Leg', (side * KN[0], KN[1], 0), (side * AN[0], AN[1], 0), S + 'UpLeg')
    bone(S + 'Foot', (side * AN[0], AN[1], 0), (side * (AN[0] + 0.01), 0.012, 0.11), S + 'Leg')
    bone(S + 'ToeBase', (side * (AN[0] + 0.01), 0.012, 0.11), (side * (AN[0] + 0.015), 0.01, 0.19), S + 'Foot')

arm_data = bpy.data.armatures.new('Armature')
rig = bpy.data.objects.new('Armature', arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for n, h, t, p in BONES:
    eb = arm_data.edit_bones.new(n)
    eb.head, eb.tail = B(*h), B(*t)
    eb.roll = 0
    if p: eb.parent = arm_data.edit_bones[p]; eb.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

def smooth(e0, e1, x):
    k = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return k * k * (3 - 2 * k)

def split(y, bands):
    """bands: [(boneName, centreY)] ascending; weights blending between neighbours."""
    if y <= bands[0][1]: return {bands[0][0]: 1.0}
    if y >= bands[-1][1]: return {bands[-1][0]: 1.0}
    for (a, ya), (b, yb) in zip(bands, bands[1:]):
        if ya <= y <= yb:
            k = smooth(ya, yb, y)
            return {a: 1 - k, b: k}

SPINE = [('Hips', 1.0), ('Spine', 1.12), ('Spine1', 1.23), ('Spine2', 1.36), ('Neck', 1.5), ('Head', 1.58)]
def weights_for(part, x, y, z):
    n = parts[part]
    side = 'Left' if x > 0 else 'Right'
    if n == 'Pelvis': return split(y, SPINE[:2]) if y > 1.0 else {'Hips': 1.0}
    if n == 'Torso': return split(y, SPINE)
    if n == 'Head': return split(y, SPINE[3:])
    if n in ('UArmL', 'UArmR'):
        s = 'Left' if n.endswith('L') else 'Right'
        d = abs(x)  # along the arm, by distance out from the body
        if d < 0.22: return {s + 'Shoulder': 1 - smooth(0.12, 0.22, d), s + 'Arm': smooth(0.12, 0.22, d)}
        return {s + 'Arm': 1.0}
    if n in ('LArmL', 'LArmR', 'HandL', 'HandR'):
        s = 'Left' if n.endswith('L') else 'Right'
        d = abs(x)
        k = smooth(WR[0] - 0.03, WR[0] + 0.02, d)
        return {s + 'ForeArm': 1 - k, s + 'Hand': k}
    if n in ('ThighL', 'ThighR'):
        s = 'Left' if n.endswith('L') else 'Right'
        return {s + 'UpLeg': 1.0}
    if n in ('ShinL', 'ShinR'):
        s = 'Left' if n.endswith('L') else 'Right'
        k = smooth(0.06, 0.12, y)
        return {s + 'Leg': k, s + 'Foot': 1 - k}
    return {'Hips': 1.0}

objs = []
for m in data['meshes']:
    if m['label'] == 'strand-Pelvis': continue  # waist sash tails: they cut through the legs once they walk
    p = m['position']; idx = m['index']; col = m['color']
    verts = [B(p[i], p[i + 1], p[i + 2]) for i in range(0, len(p), 3)]
    faces = [tuple(idx[i:i + 3]) for i in range(0, len(idx) - 2, 3)]
    me = bpy.data.meshes.new(m['label'])
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate(clean_customdata=False)
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
    nv = len(verts)
    for i in range(nv):
        c = (col[i * 3], col[i * 3 + 1], col[i * 3 + 2]) if len(col) >= nv * 3 else (0.8, 0.8, 0.8)
        # three stores linear colours; Blender byte colours are sRGB
        attr.data[i].color = (c[0], c[1], c[2], 1.0)
    ob = bpy.data.objects.new(m['label'], me)
    bpy.context.scene.collection.objects.link(ob)
    groups = {}
    def g(name):
        if name not in groups: groups[name] = ob.vertex_groups.new(name='mixamorig:' + name)
        return groups[name]
    for i in range(nv):
        x, y, z = p[i * 3], p[i * 3 + 1], p[i * 3 + 2]
        if 'skinIndex' in m:
            acc = {}
            for j in range(4):
                w = m['skinWeight'][i * 4 + j]
                if w <= 0: continue
                for bn, bw in weights_for(m['skinIndex'][i * 4 + j], x, y, z).items():
                    acc[bn] = acc.get(bn, 0) + w * bw
        else:
            part = m['part']
            if m['label'].startswith('strand-'):
                acc = {'Head': 1.0} if parts[part] == 'Head' else {'Spine2': 1.0} if parts[part] == 'Torso' else {'Hips': 1.0}
            elif m['label'] == 'rigid-Head' or m['label'] == 'wear-Head':
                acc = {'Head': 1.0} if y > 1.52 else split(y, SPINE[3:])
            else:
                acc = weights_for(part, x, y, z)
        for bn, bw in acc.items():
            if bw > 1e-4: g(bn).add([i], bw, 'ADD')
    objs.append(ob)

# one mesh, one material reading the vertex colours
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = 'Figure'
bm = bmesh.new(); bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.to_mesh(body.data); bm.free()
if ratio < 1.0:
    mod = body.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
for poly in body.data.polygons: poly.use_smooth = True
mat = bpy.data.materials.new('Figure'); body.data.materials.append(mat)
mod = body.modifiers.new('Armature', 'ARMATURE'); mod.object = rig
body.parent = rig
print('FIGURE', body.name, 'verts', len(body.data.vertices), 'tris', sum(len(p.vertices) - 2 for p in body.data.polygons))

bpy.ops.export_scene.fbx(filepath=dst, use_selection=False, object_types={'ARMATURE', 'MESH'},
    add_leaf_bones=False, bake_anim=False, mesh_smooth_type='FACE', colors_type='LINEAR',
    apply_unit_scale=True, apply_scale_options='FBX_SCALE_UNITS', primary_bone_axis='Y', secondary_bone_axis='X',
    armature_nodetype='NULL')
print('WROTE', dst)
