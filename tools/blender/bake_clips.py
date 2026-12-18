"""
Bakes Mixamo animations onto the game's skeleton.

    blender -b -P tools/blender/bake_clips.py -- body.json clips.json OUT.bin OUT.json

body.json is what export-body.ts writes (it carries the game's rest pose);
clips.json lists the clips: [{"name", "file", "loop", "keepRoot", "fps"}].

For every frame and every one of the game's 13 body parts the output holds a
rotation, in the figure's own space (+Y up, facing +Z), plus the hips'
offset. The rotation of a part is the Mixamo bone's change from its own rest
pose, applied to the game's rest pose of that part after the two rests have
been turned to point the same way (Mixamo rests in a T, the game in an A):

    part(t) = bone(t) * bone_rest^-1 * align * part_rest

so a limb points exactly where the Mixamo limb points, and keeps the game's
own twist. Positions are not taken from Mixamo: the game builds them from its
own bone lengths, so the body is never stretched.

The output is int16: four numbers per rotation (x, y, z, w times 32767) and
three per hips offset (metres times 4096), frame after frame.
"""
import json
import struct
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
BODY, LIST, OUT_BIN, OUT_JSON = argv[:4]

body = json.load(open(BODY))
PARTS = body["parts"]  # Pelvis, Torso, Head, UArmL, LArmL, UArmR, LArmR, ThighL, ShinL, ThighR, ShinR, HandL, HandR
REST = [Matrix([[r[0], r[4], r[8], r[12]], [r[1], r[5], r[9], r[13]], [r[2], r[6], r[10], r[14]], [0, 0, 0, 1]]) for r in body["rest"]]

# game part -> (Mixamo bone, the joint it points to)
MAP = {
    "Pelvis": ("Hips", "Spine"),
    "Torso": ("Spine2", "Neck"),
    "Head": ("Head", "HeadTop_End"),
    "UArmL": ("LeftArm", "LeftForeArm"),
    "LArmL": ("LeftForeArm", "LeftHand"),
    "UArmR": ("RightArm", "RightForeArm"),
    "LArmR": ("RightForeArm", "RightHand"),
    "ThighL": ("LeftUpLeg", "LeftLeg"),
    "ShinL": ("LeftLeg", "LeftFoot"),
    "ThighR": ("RightUpLeg", "RightLeg"),
    "ShinR": ("RightLeg", "RightFoot"),
    "HandL": ("LeftHand", "LeftHandMiddle1"),
    "HandR": ("RightHand", "RightHandMiddle1"),
}
UPRIGHT = {"Pelvis", "Torso", "Head"}  # these stand up their +Y; limbs hang down their -Y

# Blender (Z up, the figure facing -Y) to the game's space (Y up, facing +Z)
B2G = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
G2B = B2G.inverted()


def game_rot(m):
    """A Blender world matrix, as a rotation in the game's space."""
    return (B2G @ m @ G2B).to_quaternion()


def game_pos(v):
    return Vector((v.x, v.z, -v.y))


def bone_name(n):
    return "mixamorig:" + n


clips = json.load(open(LIST))
index = {"parts": PARTS, "clips": []}
blob = bytearray()

for clip in clips:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=clip["file"], automatic_bone_orientation=False)
    arm = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"][0]
    scene = bpy.context.scene
    act = arm.animation_data.action
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    W = arm.matrix_world

    # --- rest: each bone's orientation, and the turn that points the game's part along the Mixamo limb ---
    align = {}
    rest_rot = {}
    for i, part in enumerate(PARTS):
        b, tip = MAP[part]
        db = arm.data.bones[bone_name(b)]
        dt = arm.data.bones[bone_name(tip)]
        mrest = W @ db.matrix_local
        rest_rot[part] = game_rot(mrest)
        d_mix = (game_pos(W @ dt.head_local) - game_pos(W @ db.head_local)).normalized()
        y = Vector((REST[i][0][1], REST[i][1][1], REST[i][2][1])).normalized()
        d_game = y if part in UPRIGHT else -y
        align[part] = d_game.rotation_difference(d_mix)
    hips_rest = game_pos(W @ arm.data.bones[bone_name("Hips")].head_local)
    # the game's pelvis stands BODY.pelvisY (0.98) up at scale 1: offsets are scaled to the game's figure
    k = 0.98 / hips_rest.y

    step = max(1, round(30 / clip.get("fps", 30)))
    frames = list(range(f0, f1 + 1, step))
    if clip.get("loop") and len(frames) > 2:
        frames = frames[:-1]  # Mixamo loops end on their first frame
    hips_bone = arm.pose.bones[bone_name("Hips")]
    first = None
    for f in frames:
        scene.frame_set(f)
        hp = game_pos(W @ hips_bone.head)
        if first is None:
            first = hp
        off = (hp - hips_rest) * k
        if not clip.get("keepRoot"):
            # the game moves the figure itself: keep only the rise and fall of the hips
            off = Vector((0.0, off.y, 0.0))
        else:
            off = Vector(((hp.x - first.x) * k, off.y, (hp.z - first.z) * k))
        blob += struct.pack("<3h", *[max(-32767, min(32767, round(c * 4096))) for c in off])
        for i, part in enumerate(PARTS):
            pb = arm.pose.bones[bone_name(MAP[part][0])]
            q_now = game_rot(W @ pb.matrix)
            q_rest_game = REST[i].to_quaternion()
            q = q_now @ rest_rot[part].inverted() @ align[part] @ q_rest_game
            q.normalize()
            if q.w < 0:
                q = -q
            blob += struct.pack("<4h", *[round(c * 32767) for c in (q.x, q.y, q.z, q.w)])
    index["clips"].append({
        "name": clip["name"],
        "frames": len(frames),
        "fps": 30 / step,
        "loop": bool(clip.get("loop")),
    })
    print(f"clip {clip['name']}: {len(frames)} frames")

open(OUT_BIN, "wb").write(bytes(blob))
json.dump(index, open(OUT_JSON, "w"))
print(f"wrote {len(blob)} bytes")
