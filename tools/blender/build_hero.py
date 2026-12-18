"""
Rebuilds the game's hero body in Blender and exports it as a glTF model.

    blender -b -P tools/blender/build_hero.py -- body.json public/models/hero-body.glb

The input is what export-body.ts writes: the clay body the game sculpts,
its rest skeleton and its bone weights. In Blender it is

  1. remeshed into even quads and smoothed, so it shades cleanly;
  2. given its bone weights and paint regions back from the clay;
  3. given pleats where the dhoti falls over the thighs and shins;
  4. given smoother weights at the joints, so knees and elbows bend softly;
  5. baked with ambient occlusion into a colour attribute (the soft dark
     of creases and folds the game's lights cannot make);
  6. exported with its armature: bones named after the game's body parts.

Coordinates: the game is +Y up, Blender +Z up. A game point (x, y, z) is
(x, -z, y) here; the glTF exporter turns it back.
"""
import json
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = argv[0], argv[1]
VOXEL = float(argv[2]) if len(argv) > 2 else 0.0115
AO_SAMPLES = 256

data = json.load(open(SRC))
PARTS = data["parts"][:11]  # the two hand matrices are attachment points only
REGION_SKIN, REGION_DHOTI, REGION_SASH = 0, 1, 2


def g2b(x, y, z):
    return (x, -z, y)


# --- a clean scene ---
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# --- the clay, as the game made it ---
pos = data["position"]
nv = len(pos) // 3
verts = [g2b(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) for i in range(nv)]
idx = data["index"]
faces = [(idx[i], idx[i + 1], idx[i + 2]) for i in range(0, len(idx), 3)]
clay_mesh = bpy.data.meshes.new("Clay")
clay_mesh.from_pydata(verts, [], faces)
clay_mesh.update()
clay = bpy.data.objects.new("Clay", clay_mesh)
scene.collection.objects.link(clay)

# weights as vertex groups, regions as a colour (red = region / 16), both to be carried over
groups = [clay.vertex_groups.new(name=n) for n in PARTS]
si, sw = data["skinIndex"], data["skinWeight"]
for v in range(nv):
    for k in range(4):
        w = sw[v * 4 + k]
        b = si[v * 4 + k]
        if w > 1e-4 and b < len(groups):
            groups[b].add([v], w, "ADD")
reg = clay_mesh.color_attributes.new("reg", "FLOAT_COLOR", "POINT")
region = data["region"]
for v in range(nv):
    reg.data[v].color = (region[v] / 16.0, 0, 0, 1)

# --- the new body: the clay remeshed into even quads ---
body = clay.copy()
body.data = clay.data.copy()
body.name = "Body"
body.data.name = "Body"
scene.collection.objects.link(body)
for vg in list(body.vertex_groups):
    body.vertex_groups.remove(vg)
body.data.color_attributes.remove(body.data.color_attributes["reg"])

bpy.context.view_layer.objects.active = body
body.select_set(True)
body.data.remesh_voxel_size = VOXEL
body.data.use_remesh_fix_poles = True
bpy.ops.object.voxel_remesh()
# relax the voxel steps out of the surface
m = body.modifiers.new("Relax", "CORRECTIVE_SMOOTH")
m.iterations = 6
m.smooth_type = "LENGTH_WEIGHTED"
m.use_only_smooth = True
bpy.ops.object.modifier_apply(modifier="Relax")
sw_ = body.modifiers.new("Hold", "SHRINKWRAP")  # but keep to the clay's shape
sw_.target = clay
sw_.wrap_method = "NEAREST_SURFACEPOINT"
bpy.ops.object.modifier_apply(modifier="Hold")
m = body.modifiers.new("Relax2", "SMOOTH")
m.factor = 0.4
m.iterations = 2
bpy.ops.object.modifier_apply(modifier="Relax2")

# --- weights and regions back from the clay ---
for n in PARTS:
    body.vertex_groups.new(name=n)
body.data.color_attributes.new("reg", "FLOAT_COLOR", "POINT")
dt = body.modifiers.new("Carry", "DATA_TRANSFER")
dt.object = clay
dt.use_vert_data = True
dt.data_types_verts = {"VGROUP_WEIGHTS", "COLOR_VERTEX"}
dt.vert_mapping = "POLYINTERP_NEAREST"
dt.layers_vgroup_select_src = "ALL"
dt.layers_vgroup_select_dst = "NAME"
dt.layers_vcol_vert_select_src = "ALL"
dt.layers_vcol_vert_select_dst = "NAME"
bpy.ops.object.modifier_apply(modifier="Carry")

me = body.data
nb = len(me.vertices)
regv = [0] * nb
src_reg = me.color_attributes["reg"]
for v in range(nb):
    # an interpolated region rounds to the nearest; cloth wins a tie with skin
    regv[v] = int(round(src_reg.data[v].color[0] * 16.0))
me.color_attributes.remove(src_reg)

# --- the bones, in the rest pose the game sculpts in ---
rest = [Matrix([[r[0], r[4], r[8], r[12]], [r[1], r[5], r[9], r[13]], [r[2], r[6], r[10], r[14]], [0, 0, 0, 1]]) for r in data["rest"]]
LENGTH = {"Pelvis": 0.12, "Torso": 0.5, "Head": 0.2, "UArmL": 0.29, "LArmL": 0.29, "UArmR": 0.29, "LArmR": 0.29,
          "ThighL": 0.47, "ShinL": 0.47, "ThighR": 0.47, "ShinR": 0.47}
PARENT = {"Torso": "Pelvis", "Head": "Torso", "UArmL": "Torso", "LArmL": "UArmL", "UArmR": "Torso", "LArmR": "UArmR",
          "ThighL": "Pelvis", "ShinL": "ThighL", "ThighR": "Pelvis", "ShinR": "ThighR"}
arm_data = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Rig", arm_data)
scene.collection.objects.link(rig)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for i, name in enumerate(PARTS):
    mtx = rest[i]
    o = mtx.to_translation()
    # limbs hang down their -Y; pelvis, torso and head stand up their +Y
    axis = Vector((mtx[0][1], mtx[1][1], mtx[2][1])).normalized()
    if name in ("Pelvis", "Torso", "Head"):
        d = axis
    else:
        d = -axis
    eb = arm_data.edit_bones.new(name)
    eb.head = Vector(g2b(o.x, o.y, o.z))
    t = o + d * LENGTH[name]
    eb.tail = Vector(g2b(t.x, t.y, t.z))
    zx = Vector((mtx[0][2], mtx[1][2], mtx[2][2]))
    eb.align_roll(Vector(g2b(zx.x, zx.y, zx.z)))
for name, parent in PARENT.items():
    arm_data.edit_bones[name].parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

# --- pleats where the dhoti falls: folds running down each thigh and shin ---
LEGS = [("ThighL", "ShinL"), ("ThighR", "ShinR")]
bm = bmesh.new()
bm.from_mesh(me)
bm.verts.ensure_lookup_table()
bm.normal_update()


def seg_of(name):
    i = PARTS.index(name)
    mtx = rest[i]
    a = mtx.to_translation()
    down = -Vector((mtx[0][1], mtx[1][1], mtx[2][1])).normalized()
    side = Vector((mtx[0][0], mtx[1][0], mtx[2][0])).normalized()
    fwd = Vector((mtx[0][2], mtx[1][2], mtx[2][2])).normalized()
    return a, down, side, fwd


segs = [seg_of(n) for pair in LEGS for n in pair]
for v in bm.verts:
    r = regv[v.index]
    if r != REGION_DHOTI:
        continue
    p = Vector((v.co.x, v.co.z, -v.co.y))  # back to game space
    best = None
    for k, (a, down, side, fwd) in enumerate(segs):
        t = (p - a).dot(down)
        if t < -0.05 or t > 0.5:
            continue
        q = p - a - down * t
        dist = q.length
        if best is None or dist < best[0]:
            best = (dist, k, t, math.atan2(q.dot(fwd), q.dot(side)))
    if best is None:
        continue
    dist, k, t, ang = best
    shin = k % 2 == 1
    # deep, few folds over the thigh; finer gathered ones at the calf
    n_folds = 7 if not shin else 11
    wave = math.sin(ang * n_folds + t * (3.0 if not shin else 9.0) + k * 1.7)
    amp = 0.0042 if not shin else 0.0026
    fade = min(1.0, max(0.0, (t + 0.05) / 0.08))
    v.co += v.normal * (amp * fade * (0.55 + 0.45 * wave))
bm.to_mesh(me)
bm.free()
me.update()

# --- softer joints: smooth every bone's weights a little, then keep four per vertex ---
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
for vg in body.vertex_groups:
    body.vertex_groups.active_index = vg.index
    bpy.ops.object.vertex_group_smooth(group_select_mode="ACTIVE", factor=0.5, repeat=3)
bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
bpy.ops.object.mode_set(mode="OBJECT")

# --- soft shading in the creases: ambient occlusion baked into a colour attribute ---
bpy.ops.object.shade_smooth()
ao = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
me.color_attributes.active_color = ao
mat = bpy.data.materials.new("Hero")
mat.use_nodes = True
me.materials.append(mat)
world = bpy.data.worlds.new("Sky")
scene.world = world
world.light_settings.distance = 0.08  # only creases and folds darken, not whole limbs
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = AO_SAMPLES
scene.render.bake.target = "VERTEX_COLORS"
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
# smooth out the bake's noise over neighbouring vertices, then keep it gentle:
# full white in the open, never darker than about half in the deepest fold
vals = [d.color[0] for d in ao.data]
nbrs = [[] for _ in range(nb)]
for e in me.edges:
    a_, b_ = e.vertices
    nbrs[a_].append(b_)
    nbrs[b_].append(a_)
for _ in range(3):
    vals = [(vals[i] * 2 + sum(vals[j] for j in nbrs[i])) / (2 + len(nbrs[i])) for i in range(nb)]
for i, d in enumerate(ao.data):
    a = 0.5 + 0.5 * vals[i]
    d.color = (a, a, a, 1.0)

# the paint region, carried as a custom attribute (the exporter writes "_REGION")
attr = me.attributes.new("_REGION", "FLOAT", "POINT")
for v in range(nb):
    attr.data[v].value = float(regv[v])

# --- skin it to the rig and export ---
body.parent = rig
mod = body.modifiers.new("Armature", "ARMATURE")
mod.object = rig
bpy.data.objects.remove(clay, do_unlink=True)

bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
rig.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_skins=True,
    export_animations=False,
    export_colors=True,
    export_attributes=True,
    export_normals=True,
    export_texcoords=False,
    export_materials="NONE",
    export_all_influences=False,
)
print(f"hero body: {nb} vertices, {len(me.polygons)} faces -> {OUT}")
