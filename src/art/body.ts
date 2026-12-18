/**
 * The bodies of the named figures.
 *
 * Each is sculpted in code (sculpt.ts) as one continuous surface: a body with
 * real shoulders, chest and limbs that is bound to the game's skeleton and
 * bends with it; a head with a modelled face; and a pair of hands. The clay is
 * laid out in the skeleton's own bone frames, so the figures stand exactly
 * where the old assembled ones did and every animation still fits.
 *
 * All the figures share these shapes and differ in what is painted on them and
 * worn over them (figures.ts), as actors in one troupe would.
 */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, type Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sculpture, mirrored, type Detail, type Sculpted } from './sculpt';
import { P, Pose, makeMatrices, solveSkeleton } from './skeleton';

/** What a patch of the surface is, which decides its colour and its shine. */
export const REGION = {
  Skin: 0,
  Dhoti: 1,
  Sash: 2,
  Hair: 3,
  Lips: 4,
  Eye: 5,
  Iris: 6,
  Dark: 7,
  Beard: 8,
  Armor: 9,
  Trim: 10,
  Nail: 11,
} as const;

/** How much each region catches the light, 0 (matt cloth) to 1 (polished metal). */
const SHINE = [0.035, 0.01, 0.05, 0.2, 0.22, 0.9, 0.9, 0.1, 0.06, 1, 1, 0.4];

/** The colours a figure is painted with. */
export interface BodyPaint {
  skin: number;
  dhoti: number;
  sash: number;
  hair: number;
  beard: number;
  armor: number;
  trim: number;
}

// --- the pose the body is sculpted in: arms and legs a little apart, so that clay does not weld across them ---

const REST = makeMatrices();
{
  const pose = new Pose();
  pose.lAbd = 0.78;
  pose.rAbd = 0.78;
  pose.lHipAbd = 0.13;
  pose.rHipAbd = 0.13;
  solveSkeleton(pose, 0, 0, 0, 0, 1, REST);
}
const REST_INV: Matrix4[] = REST.map((m) => m.clone().invert());

/** The inverse of each bone's matrix in the sculpting pose: what a skinned mesh binds with. */
export function restInverses(): Matrix4[] {
  return REST_INV.map((m) => m.clone());
}

const _l = [0, 0, 0];

/** A rest-space point in a bone's own frame (into `_l`). */
function toLocal(bone: number, x: number, y: number, z: number): void {
  const e = REST_INV[bone]!.elements;
  _l[0] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
  _l[1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
  _l[2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
}

function smooth(lo: number, hi: number, t: number): number {
  const u = Math.max(0, Math.min(1, (t - lo) / (hi - lo)));
  return u * u * (3 - 2 * u);
}

// ---------------------------------------------------------------------------
// The body: trunk, arms and legs, the waist-cloth and the dhoti
// ---------------------------------------------------------------------------

function bodyClay(): Sculpture {
  const s = new Sculpture(REST);
  const { Skin, Dhoti, Sash } = REGION;
  const T = P.Torso;

  // --- trunk ---
  s.ball(T, Skin, [0, 0.33, 0], [0.152, 0.2, 0.106]);
  s.ball(T, Skin, [0, 0.13, 0.004], [0.117, 0.16, 0.09], 0.06);
  s.cone(T, Skin, [-0.125, 0.445, -0.012], 0.07, [0.125, 0.445, -0.012], 0.07, 0.05);
  for (const x of [1, -1]) {
    // chest, the slope of the neck into the shoulder, the broad muscle of the back
    s.ball(T, Skin, [0.076 * x, 0.378, 0.074], [0.082, 0.06, 0.042], 0.035, [0, 0, 0.12 * x]);
    s.cone(T, Skin, [0.045 * x, 0.535, -0.03], 0.042, [0.155 * x, 0.475, -0.025], 0.04, 0.04);
    s.ball(T, Skin, [0.105 * x, 0.31, -0.058], [0.07, 0.13, 0.05], 0.045);
    for (let row = 0; row < 3; row++) {
      s.ball(T, Skin, [0.034 * x, 0.262 - row * 0.058, 0.09 - row * 0.003], [0.03, 0.025, 0.012], 0.022);
    }
  }
  s.cone(T, Skin, [0, 0.5, -0.014], 0.06, [0, 0.6, -0.006], 0.049, 0.03);
  // the furrow of the spine
  s.cutCone(T, [0, 0.5, -0.14], 0.016, [0, 0.14, -0.118], 0.014, 0.035);

  // --- hips, wrapped in the dhoti ---
  s.ball(P.Pelvis, Dhoti, [0, -0.055, 0.002], [0.166, 0.125, 0.116], 0.03);
  for (const x of [1, -1]) s.ball(P.Pelvis, Dhoti, [0.07 * x, -0.085, -0.055], [0.085, 0.085, 0.07], 0.04);
  // the waist-cloth, bound over the top of the dhoti
  s.ball(P.Pelvis, Sash, [0, 0.05, 0.002], [0.152, 0.062, 0.109], 0.012);

  // --- legs ---
  for (const [thigh, shin, x] of [
    [P.ThighL, P.ShinL, 1],
    [P.ThighR, P.ShinR, -1],
  ] as const) {
    s.cone(thigh, REGION.Skin, [0, -0.36, 0], 0.06, [0, -0.47, 0], 0.054, 0.035);
    // the dhoti: drawn up between the legs, falling full over the thigh and gathered in at the calf
    s.cone(thigh, Dhoti, [0, -0.04, 0.002], 0.098, [0, -0.47, 0.008], 0.083, 0.035);
    s.ball(thigh, Dhoti, [0.012 * x, -0.2, 0.012], [0.098, 0.17, 0.1], 0.05);
    s.ball(shin, Skin, [0, 0, 0.022], [0.05, 0.058, 0.05], 0.03);
    s.cone(shin, Skin, [0, 0, 0], 0.054, [0, -0.41, 0], 0.034, 0.03);
    s.cone(shin, Dhoti, [0, 0.01, 0.008], 0.084, [0, -0.245, -0.012], 0.06, 0.035);
    s.ball(shin, Dhoti, [0, -0.262, -0.012], [0.064, 0.014, 0.066], 0.008);
    s.ball(shin, Skin, [0, -0.13, -0.022], [0.046, 0.11, 0.044], 0.035);
    s.ball(shin, Skin, [0, -0.425, -0.004], [0.034, 0.035, 0.036], 0.02);
    s.ball(shin, Skin, [0, -0.447, -0.022], [0.034, 0.026, 0.04], 0.02);
    s.cone(shin, Skin, [0, -0.445, 0], 0.03, [0, -0.452, 0.125], 0.024, 0.02);
    s.ball(shin, Skin, [0, -0.452, 0.115], [0.047, 0.02, 0.055], 0.02);
    s.ball(shin, Skin, [0, -0.457, 0.165], [0.044, 0.015, 0.03], 0.015);
    s.cutBox(shin, [0, -0.52, 0.06], [0.14, 0.05, 0.24], 0, 0.006);
  }

  // --- arms ---
  for (const [upper, lower, x] of [
    [P.UArmL, P.LArmL, 1],
    [P.UArmR, P.LArmR, -1],
  ] as const) {
    s.ball(upper, Skin, [0.01 * x, -0.032, 0], [0.059, 0.084, 0.061], 0.045);
    s.cone(upper, Skin, [0, 0, 0], 0.049, [0, -0.29, 0], 0.038, 0.03);
    s.ball(upper, Skin, [0, -0.14, 0.019], [0.037, 0.09, 0.036], 0.03);
    s.ball(upper, Skin, [0, -0.12, -0.022], [0.038, 0.1, 0.034], 0.03);
    s.ball(lower, Skin, [0, 0, -0.006], [0.04, 0.045, 0.042], 0.025);
    s.cone(lower, Skin, [0, 0, 0], 0.042, [0, -0.245, 0], 0.028, 0.03);
    s.ball(lower, Skin, [0.004 * x, -0.075, 0.004], [0.043, 0.085, 0.04], 0.03);
  }
  return s;
}

/**
 * How far forward the front of the trunk stands at a point of the chest or
 * belly, in the torso's frame: what a necklace or a garland lies on.
 */
export function chestFront(x: number, y: number): number {
  const dome = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): number => {
    const u = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2;
    return u > 0 ? cz + rz * Math.sqrt(u) : -1;
  };
  let z = Math.max(dome(0, 0.33, 0, 0.152, 0.2, 0.106), dome(0, 0.13, 0.004, 0.117, 0.16, 0.09));
  z = Math.max(z, dome(0.076, 0.378, 0.074, 0.082, 0.06, 0.042), dome(-0.076, 0.378, 0.074, 0.082, 0.06, 0.042));
  if (Math.abs(x) < 0.16 && Math.abs(y - 0.445) < 0.07) z = Math.max(z, -0.012 + Math.sqrt(0.07 ** 2 - (y - 0.445) ** 2));
  return z;
}

/** Folds in the dhoti and the turns of the waist-cloth. */
const bodyDetail: Detail = (region, bone, x, y, z) => {
  if (region === REGION.Dhoti) {
    toLocal(bone, x, y, z);
    const around = Math.atan2(_l[0]!, _l[2]!);
    if (bone === P.Pelvis) return 0.003 * Math.sin(around * 9 + _l[1]! * 12);
    if (bone === P.ShinL || bone === P.ShinR) {
      const gather = Math.max(0, Math.min(1, -_l[1]! / 0.25));
      // the same pleats as the thigh's, carried on across the knee
      return (0.0042 + 0.001 * gather) * Math.sin(around * 8 + _l[1]! * 5 + (bone === P.ShinL ? -2.35 : -0.65));
    }
    const down = Math.max(0, Math.min(1, -_l[1]! / 0.4));
    return (0.002 + 0.0022 * down) * Math.sin(around * 8 + _l[1]! * 5 + (bone === P.ThighL ? 0 : 1.7));
  }
  if (region === REGION.Sash) {
    toLocal(bone, x, y, z);
    return 0.002 * Math.sin(_l[1]! * 165 + Math.sin(Math.atan2(_l[0]!, _l[2]!) * 2) * 1.4);
  }
  return 0;
};

interface Joint {
  parent: number;
  /** Signed distance along the bone from its joint, in the bone's frame: 1 = up the y axis, -1 = down it. */
  along: 1 | -1;
  /** The bone takes over from its parent between these two distances. */
  lo: number;
  hi: number;
  /** Clay of the parent further than this from the bone's axis does not follow the bone at all. */
  reach: number;
}

const JOINTS: (Joint | undefined)[] = [];
JOINTS[P.Torso] = { parent: P.Pelvis, along: 1, lo: -0.03, hi: 0.13, reach: Infinity };
JOINTS[P.UArmL] = { parent: P.Torso, along: -1, lo: -0.06, hi: 0.06, reach: 0.105 };
JOINTS[P.UArmR] = { parent: P.Torso, along: -1, lo: -0.06, hi: 0.06, reach: 0.105 };
JOINTS[P.LArmL] = { parent: P.UArmL, along: -1, lo: -0.04, hi: 0.04, reach: Infinity };
JOINTS[P.LArmR] = { parent: P.UArmR, along: -1, lo: -0.04, hi: 0.04, reach: Infinity };
JOINTS[P.ThighL] = { parent: P.Pelvis, along: -1, lo: -0.05, hi: 0.1, reach: 0.125 };
JOINTS[P.ThighR] = { parent: P.Pelvis, along: -1, lo: -0.05, hi: 0.1, reach: 0.125 };
JOINTS[P.ShinL] = { parent: P.ThighL, along: -1, lo: -0.045, hi: 0.045, reach: Infinity };
JOINTS[P.ShinR] = { parent: P.ThighR, along: -1, lo: -0.045, hi: 0.045, reach: Infinity };

const CHILDREN: number[][] = [];
JOINTS.forEach((j, bone) => {
  if (j) (CHILDREN[j.parent] ??= []).push(bone);
});

/** How much of a point belongs to a bone rather than to the bone's parent. */
function share(bone: number, x: number, y: number, z: number, gated: boolean): number {
  const j = JOINTS[bone]!;
  toLocal(bone, x, y, z);
  let w = smooth(j.lo, j.hi, _l[1]! * j.along);
  if (gated && j.reach !== Infinity) {
    const off = Math.hypot(_l[0]!, _l[2]!);
    w *= 1 - smooth(j.reach, j.reach * 1.5, off);
  }
  return w;
}

/** Up to four bones and their weights for every vertex. */
function bind(s: Sculpted): { index: Uint16Array; weight: Float32Array } {
  const index = new Uint16Array(s.count * 4);
  const weight = new Float32Array(s.count * 4);
  for (let v = 0; v < s.count; v++) {
    const x = s.position[v * 3]!;
    const y = s.position[v * 3 + 1]!;
    const z = s.position[v * 3 + 2]!;
    const own = s.bone[v]!;
    let mine = 1;
    let n = 1;
    if (JOINTS[own]) {
      mine = share(own, x, y, z, false);
      index[v * 4 + n] = JOINTS[own]!.parent;
      weight[v * 4 + n] = 1 - mine;
      n++;
    }
    for (const child of CHILDREN[own] ?? []) {
      const w = share(child, x, y, z, true) * mine;
      if (w <= 0.001 || n > 3) continue;
      index[v * 4 + n] = child;
      weight[v * 4 + n] = w;
      mine -= w;
      n++;
    }
    index[v * 4] = own;
    weight[v * 4] = mine;
  }
  return { index, weight };
}

// ---------------------------------------------------------------------------
// The head
// ---------------------------------------------------------------------------

export interface HeadStyle {
  beard: boolean;
  /** Locks falling to the shoulders. */
  long: boolean;
  /** A knot of hair on the crown of the head. */
  knot: boolean;
}

function headClay(style: HeadStyle): Sculpture {
  const s = new Sculpture(REST);
  const H = P.Head;
  const { Skin, Hair, Lips, Dark, Beard } = REGION;

  // skull, face and jaw
  s.ball(H, Skin, [0, 0.152, -0.014], [0.075, 0.094, 0.102]);
  s.ball(H, Skin, [0, 0.1, 0.026], [0.055, 0.08, 0.066], 0.03);
  s.cone(H, Skin, [-0.023, 0.06, 0.016], 0.026, [0.023, 0.06, 0.016], 0.026, 0.026);
  s.ball(H, Skin, [0, 0.036, 0.066], [0.023, 0.022, 0.023], 0.024);
  s.cone(H, Skin, [-0.034, 0.1495, 0.075], 0.015, [0.034, 0.1495, 0.075], 0.015, 0.02);
  for (const x of [1, -1]) {
    s.ball(H, Skin, [0.037 * x, 0.106, 0.057], [0.021, 0.022, 0.019], 0.032);
    s.ball(H, Skin, [0.073 * x, 0.118, -0.004], [0.009, 0.025, 0.016], 0.006, [0, 0, -0.15 * x]);
  }
  // neck, long enough to sit down inside the shoulders
  s.cone(H, Skin, [0, -0.06, -0.016], 0.045, [0, 0.05, -0.008], 0.04, 0.016);

  // nose
  s.cone(H, Skin, [0, 0.142, 0.087], 0.0098, [0, 0.102, 0.108], 0.0118, 0.012);
  s.ball(H, Skin, [0, 0.097, 0.1105], 0.0128, 0.008);
  for (const x of [1, -1]) s.ball(H, Skin, [0.0112 * x, 0.094, 0.0995], 0.0086, 0.006);

  // eyes: a lid closed over each eyeball, opened in the shape of an almond (the eyes themselves are separate: see eyeGeometry)
  for (const x of [1, -1]) {
    s.cutBall(H, [0.031 * x, 0.129, 0.097], [0.019, 0.011, 0.017], 0.012);
    s.ball(H, Skin, [0.031 * x, 0.1282, 0.0775], [0.0165, 0.0152, 0.0155], 0.005);
    s.cutBall(H, [0.031 * x, 0.1266, 0.095], [0.0148, 0.0056, 0.0105], 0.003, [0, 0, 0.14 * x]);
    // kohl round the eye, and the brow in two strokes
    s.paintBall(H, Dark, [0.031 * x, 0.1268, 0.095], [0.0164, 0.0074, 0.012], [0, 0, 0.14 * x]);
    s.cone(H, Dark, [0.011 * x, 0.1522, 0.0918], 0.0042, [0.03 * x, 0.1558, 0.0892], 0.004, 0.004);
    s.cone(H, Dark, [0.03 * x, 0.1558, 0.0892], 0.004, [0.05 * x, 0.153, 0.079], 0.003, 0.004);
  }

  // mouth: the bow of the upper lip, the fuller lower lip, the line between them
  for (const x of [1, -1]) s.cone(H, Lips, [0.002 * x, 0.0672, 0.0856], 0.0052, [0.0165 * x, 0.065, 0.0795], 0.003, 0.005);
  s.ball(H, Lips, [0, 0.0584, 0.0826], [0.0138, 0.0062, 0.0066], 0.005);
  s.cutCone(H, [-0.016, 0.0632, 0.0915], 0.0018, [0.016, 0.0632, 0.0915], 0.0018, 0.003);

  // hair: over the crown, down the back of the head
  s.ball(H, Hair, [0, 0.2, -0.02], [0.081, 0.058, 0.103], 0.004);
  s.ball(H, Hair, [0, 0.13, -0.052], [0.078, 0.094, 0.08], 0.012);
  if (style.long) {
    s.cone(H, Hair, [0, 0.1, -0.098], 0.042, [0, -0.035, -0.088], 0.026, 0.015);
    for (const x of [1, -1]) s.cone(H, Hair, [0.05 * x, 0.1, -0.082], 0.036, [0.062 * x, -0.025, -0.072], 0.022, 0.015);
  }
  if (style.knot) {
    s.ball(H, Hair, [0, 0.268, -0.03], [0.042, 0.036, 0.042], 0.012);
    s.ball(H, Hair, [0, 0.25, -0.03], [0.03, 0.016, 0.03], 0.008);
  }
  if (style.beard) {
    s.ball(H, Beard, [0, 0.034, 0.052], [0.05, 0.05, 0.046], 0.01);
    s.cone(H, Beard, [0, 0.03, 0.06], 0.04, [0, -0.07, 0.072], 0.016, 0.02);
    for (const x of [1, -1]) {
      s.cone(H, Beard, [0.058 * x, 0.082, 0.012], 0.02, [0.03 * x, 0.034, 0.06], 0.026, 0.012);
      s.cone(H, Beard, [0.003 * x, 0.0745, 0.096], 0.0078, [0.032 * x, 0.06, 0.084], 0.0062, 0.005);
    }
  }
  return s;
}

/** The lie of the hair. */
const headDetail: Detail = (region, _bone, x, y, z) => {
  if (region === REGION.Hair) {
    toLocal(P.Head, x, y, z);
    return 0.0017 * Math.sin(Math.atan2(_l[0]!, _l[2]! + 0.02) * 24 + _l[1]! * 30);
  }
  if (region === REGION.Beard) {
    toLocal(P.Head, x, y, z);
    return 0.0016 * Math.sin(_l[0]! * 240 + _l[1]! * 40);
  }
  return 0;
};

// ---------------------------------------------------------------------------
// A hand, closed as on the grip of a bow. Sculpted for the left arm.
// ---------------------------------------------------------------------------

function handClay(): Sculpture {
  const s = new Sculpture(REST);
  const A = P.LArmL;
  const { Skin } = REGION;
  s.cone(A, Skin, [0, -0.225, 0], 0.029, [0, -0.262, 0], 0.028);
  s.box(A, Skin, [0.006, -0.288, 0], [0.012, 0.024, 0.028], 0.014, 0.012);
  for (let i = 0; i < 4; i++) {
    // fingers: out from the knuckle, round, and back in toward the palm
    const z = 0.03 - i * 0.02;
    const r = i === 3 ? 0.0082 : 0.0092;
    s.cone(A, Skin, [0.016, -0.306, z], r, [-0.004, -0.324, z], r, 0.006);
    s.cone(A, Skin, [-0.004, -0.324, z], r, [-0.022, -0.308, z], r * 0.95, 0.004);
    s.cone(A, Skin, [-0.022, -0.308, z], r * 0.95, [-0.016, -0.29, z], r * 0.9, 0.004);
  }
  // thumb, laid over the fingers
  s.cone(A, Skin, [0.004, -0.27, 0.03], 0.0115, [-0.012, -0.292, 0.042], 0.01, 0.008);
  s.cone(A, Skin, [-0.012, -0.292, 0.042], 0.01, [-0.026, -0.3, 0.03], 0.009, 0.004);
  return s;
}

// ---------------------------------------------------------------------------
// The cuirass: the trunk again, a finger's breadth larger, with its openings cut
// ---------------------------------------------------------------------------

function cuirassClay(): Sculpture {
  const s = new Sculpture(REST);
  const T = P.Torso;
  const { Armor, Trim } = REGION;
  const g = 0.013;
  s.ball(T, Armor, [0, 0.33, 0], [0.158 + g, 0.2 + g, 0.108 + g]);
  s.ball(T, Armor, [0, 0.19, 0.004], [0.13 + g, 0.12, 0.094 + g], 0.05);
  s.cone(T, Armor, [-0.11, 0.44, -0.012], 0.07 + g, [0.11, 0.44, -0.012], 0.07 + g, 0.05);
  for (const x of [1, -1]) {
    s.ball(T, Armor, [0.076 * x, 0.378, 0.076], [0.086, 0.064, 0.048], 0.03, [0, 0, 0.12 * x]);
    s.ball(T, Armor, [0.105 * x, 0.31, -0.058], [0.07 + g, 0.13, 0.05 + g], 0.045);
  }
  // a boss over the heart and a raised border at the neck and the waist
  s.ball(T, Trim, [0, 0.345, 0.128], [0.044, 0.044, 0.014], 0.006);
  s.ball(T, Armor, [0, 0.345, 0.14], [0.02, 0.02, 0.01], 0.004);
  s.ball(T, Trim, [0, 0.124, 0.004], [0.14 + g, 0.022, 0.102 + g], 0.006);
  // openings: neck, arms, and a level edge at the waist
  s.cutCone(T, [0, 0.46, -0.008], 0.092, [0, 0.66, -0.008], 0.11, 0.012);
  for (const x of [1, -1]) s.cutBall(T, [0.218 * x, 0.452, -0.004], [0.088, 0.1, 0.1], 0.012);
  s.cutBox(T, [0, 0.005, 0], [0.3, 0.1, 0.3], 0, 0.004);
  s.paintCone(T, Trim, [0, 0.47, -0.008], 0.102, [0, 0.6, -0.008], 0.12);
  for (const x of [1, -1]) s.paintBall(T, Trim, [0.218 * x, 0.452, -0.004], [0.098, 0.11, 0.11]);
  return s;
}

/** Rows of overlapping scales. */
const cuirassDetail: Detail = (region, _bone, x, y, z) => {
  if (region !== REGION.Armor) return 0;
  toLocal(P.Torso, x, y, z);
  const v = _l[1]! / 0.044;
  const row = Math.floor(v);
  const fy = v - row;
  const u = (Math.atan2(_l[0]!, _l[2]!) * 0.13) / 0.042 + (row & 1) * 0.5;
  const fu = u - Math.floor(u);
  const across = 1 - (2 * fu - 1) * (2 * fu - 1);
  // each scale stands proud at its lower edge
  return -0.0042 * (1 - fy) * (0.35 + 0.65 * across) + 0.0012;
};

// ---------------------------------------------------------------------------
// Meshes
// ---------------------------------------------------------------------------

interface Shape {
  s: Sculpted;
  position: BufferAttribute;
  normal: BufferAttribute;
  index: BufferAttribute;
  shine: BufferAttribute;
  skinIndex?: BufferAttribute;
  skinWeight?: BufferAttribute;
  /** Light left at each vertex by the creases around it (baked in Blender), 1 in the open. */
  ao?: Float32Array;
}

function shape(s: Sculpted, skinned: boolean): Shape {
  const shine = new Float32Array(s.count);
  for (let v = 0; v < s.count; v++) shine[v] = SHINE[s.region[v]!] ?? 0;
  const out: Shape = {
    s,
    position: new BufferAttribute(s.position, 3),
    normal: new BufferAttribute(s.normal, 3),
    index: new BufferAttribute(s.count > 65535 ? s.index : new Uint16Array(s.index), 1),
    shine: new BufferAttribute(shine, 1),
  };
  if (skinned) {
    const { index, weight } = bind(s);
    out.skinIndex = new BufferAttribute(index, 4);
    out.skinWeight = new BufferAttribute(weight, 4);
  }
  return out;
}

const _c = new Color();
const _d = new Color();

function regionColor(region: number, paint: BodyPaint, out: Color): Color {
  switch (region) {
    case REGION.Dhoti:
      return out.set(paint.dhoti);
    case REGION.Sash:
      return out.set(paint.sash);
    case REGION.Hair:
      return out.set(paint.hair);
    case REGION.Lips:
      return out.set(paint.skin).lerp(_d.set(0xa8443e), 0.5);
    case REGION.Eye:
      return out.set(0xf3ede2);
    case REGION.Iris:
      return out.set(0x1c110b);
    case REGION.Dark:
      return out.set(paint.hair).lerp(_d.set(0x0c0908), 0.5);
    case REGION.Beard:
      return out.set(paint.beard);
    case REGION.Armor:
      return out.set(paint.armor);
    case REGION.Trim:
      return out.set(paint.trim);
    case REGION.Nail:
      return out.set(paint.skin).lerp(_d.set(0xe8c9b0), 0.35);
    default:
      return out.set(paint.skin);
  }
}

/** A geometry that shares the shape's buffers and carries its own colours. */
function painted(sh: Shape, paint: BodyPaint): BufferGeometry {
  const { s } = sh;
  const color = new Float32Array(s.count * 3);
  for (let v = 0; v < s.count; v++) {
    regionColor(s.region[v]!, paint, _c);
    // hollows of the relief a little darker, ridges a little lighter
    const k = Math.max(0.72, Math.min(1.14, 1 - s.relief[v]! * 46)) * (sh.ao ? sh.ao[v]! : 1);
    color[v * 3] = _c.r * k;
    color[v * 3 + 1] = _c.g * k;
    color[v * 3 + 2] = _c.b * k;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', sh.position);
  g.setAttribute('normal', sh.normal);
  g.setAttribute('shine', sh.shine);
  g.setAttribute('color', new BufferAttribute(color, 3));
  if (sh.skinIndex && sh.skinWeight) {
    g.setAttribute('skinIndex', sh.skinIndex);
    g.setAttribute('skinWeight', sh.skinWeight);
  }
  g.setIndex(sh.index);
  g.computeBoundingSphere();
  return g;
}

/** Grid steps, metres: [body, head and hands, cuirass]. */
const STEPS = {
  fine: [0.012, 0.0048, 0.0092],
  coarse: [0.0165, 0.0066, 0.0128],
} as const;

let steps: readonly [number, number, number] = STEPS.fine;
const shapes = new Map<string, Shape>();

/** Choose how finely the figures are sculpted. Call before the first one is made. */
export function setSculptDetail(level: 'fine' | 'coarse'): void {
  if (steps === STEPS[level]) return;
  steps = STEPS[level];
  shapes.clear();
}

/** How much coarser than the finest the sculpting grid is: 1 at full detail. */
export function sculptCoarseness(): number {
  return steps[0] / STEPS.fine[0];
}

function cached(key: string, make: () => Shape): Shape {
  let sh = shapes.get(key);
  if (!sh) {
    const t0 = performance.now();
    sh = make();
    shapes.set(key, sh);
    if (import.meta.env.DEV) {
      console.log(`[sculpt] ${key}: ${(performance.now() - t0).toFixed(0)} ms, ${sh.s.count} vertices, ${sh.s.index.length / 3} triangles`);
    }
  }
  return sh;
}

/** The body modelled in Blender (tools/blender/build_hero.py), once loaded; else the clay is used. */
let modelBody: Shape | null = null;

/** The model body's data, in the game's rest pose, bones numbered as `P`. */
export interface ModelBody {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  region: Uint8Array;
  ao: Float32Array | null;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
}

/** Use a body modelled in Blender for every hero made from now on. */
export function useModelBody(m: ModelBody): void {
  const count = m.position.length / 3;
  const shine = new Float32Array(count);
  for (let v = 0; v < count; v++) shine[v] = SHINE[m.region[v]!] ?? 0;
  const s: Sculpted = {
    position: m.position,
    normal: m.normal,
    index: m.index,
    region: m.region,
    bone: new Uint8Array(count),
    relief: new Float32Array(count),
    count,
  };
  modelBody = {
    s,
    position: new BufferAttribute(m.position, 3),
    normal: new BufferAttribute(m.normal, 3),
    index: new BufferAttribute(count > 65535 ? m.index : new Uint16Array(m.index), 1),
    shine: new BufferAttribute(shine, 1),
    skinIndex: new BufferAttribute(m.skinIndex, 4),
    skinWeight: new BufferAttribute(m.skinWeight, 4),
    ...(m.ao ? { ao: m.ao } : {}),
  };
}

/** The body below the neck, to be drawn as a skinned mesh on the skeleton's bones. */
export function bodyGeometry(paint: BodyPaint): BufferGeometry {
  if (modelBody) return painted(modelBody, paint);
  return painted(
    cached('body', () => shape(bodyClay().carve(steps[0], bodyDetail), true)),
    paint,
  );
}

/** The raw body, for the Blender pipeline (tools/blender): its clay before painting. */
export function bodyForExport(): {
  position: Float32Array; normal: Float32Array; index: Uint32Array; region: Uint8Array | number[];
  skinIndex: Uint16Array; skinWeight: Float32Array; rest: number[][];
} {
  const sh = cached('body', () => shape(bodyClay().carve(steps[0], bodyDetail), true));
  return {
    position: sh.s.position,
    normal: sh.s.normal,
    index: Uint32Array.from(sh.s.index),
    region: Array.from(sh.s.region),
    skinIndex: sh.skinIndex!.array as Uint16Array,
    skinWeight: sh.skinWeight!.array as Float32Array,
    rest: REST.map((m) => Array.from(m.elements)),
  };
}

/** Head and neck, in the frame of the head bone's rest matrix (see `toPart`). */
export function headGeometry(paint: BodyPaint, style: HeadStyle): BufferGeometry {
  const key = `head${style.beard ? 'b' : ''}${style.long ? 'l' : ''}${style.knot ? 'k' : ''}`;
  return painted(
    cached(key, () => shape(toPart(headClay(style).carve(steps[1], headDetail), P.Head), false)),
    paint,
  );
}

/** A closed hand, in the frame of its forearm. */
export function handGeometry(paint: BodyPaint, left: boolean): BufferGeometry {
  const l = (): Sculpted => toPart(handClay().carve(steps[1]), P.LArmL);
  return painted(
    cached(left ? 'handL' : 'handR', () => shape(left ? l() : mirrored(l()), false)),
    paint,
  );
}

/** The two eyes, in the frame of the head: plain round shapes, so that they stay crisp at any distance. */
export function eyeGeometry(): BufferGeometry {
  if (!eyes) {
    const parts: BufferGeometry[] = [];
    const piece = (r: number, color: number, shine: number, at: readonly [number, number, number], sx = 1, sy = 1, sz = 1): void => {
      const g = new IcosahedronGeometry(r, 2);
      g.deleteAttribute('uv');
      g.scale(sx, sy, sz);
      g.translate(at[0], at[1], at[2]);
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      _c.set(color);
      for (let i = 0; i < n; i++) col.set([_c.r, _c.g, _c.b], i * 3);
      g.setAttribute('color', new BufferAttribute(col, 3));
      g.setAttribute('shine', new BufferAttribute(new Float32Array(n).fill(shine), 1));
      parts.push(g);
    };
    for (const x of [1, -1]) {
      piece(0.0138, 0xf1ebdf, 0.4, [0.031 * x, 0.1282, 0.0775]);
      piece(0.0092, 0x2a160c, 0.9, [0.031 * x, 0.128, 0.0842], 1, 1, 0.86);
      piece(0.0036, 0x050303, 1, [0.031 * x, 0.128, 0.0896], 1, 1, 0.7);
      piece(0.0013, 0xffffff, 1, [0.031 * x + 0.0026, 0.1302, 0.0916]);
    }
    eyes = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
  }
  return eyes;
}
let eyes: BufferGeometry | null = null;

/** A cuirass of scales, in the frame of the torso. */
export function cuirassGeometry(paint: BodyPaint): BufferGeometry {
  return painted(
    cached('cuirass', () => shape(toPart(cuirassClay().carve(steps[2], cuirassDetail), P.Torso), false)),
    paint,
  );
}

/** Move a sculpture out of the rest pose into the frame of the one bone it hangs on. */
function toPart(s: Sculpted, bone: number): Sculpted {
  const e = REST_INV[bone]!.elements;
  for (let v = 0; v < s.count; v++) {
    const x = s.position[v * 3]!;
    const y = s.position[v * 3 + 1]!;
    const z = s.position[v * 3 + 2]!;
    s.position[v * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    s.position[v * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    s.position[v * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    const nx = s.normal[v * 3]!;
    const ny = s.normal[v * 3 + 1]!;
    const nz = s.normal[v * 3 + 2]!;
    s.normal[v * 3] = e[0]! * nx + e[4]! * ny + e[8]! * nz;
    s.normal[v * 3 + 1] = e[1]! * nx + e[5]! * ny + e[9]! * nz;
    s.normal[v * 3 + 2] = e[2]! * nx + e[6]! * ny + e[10]! * nz;
  }
  return s;
}

// ---------------------------------------------------------------------------
// The rank and file. A soldier near the eye is drawn from the same clay as a
// hero, but each part is carved on its own, closed, in the frame of its bone,
// so that hundreds can be drawn by instancing. The colour of a part comes from
// the instance (cloth, armour, skin); `tint` says where on the part that
// colour applies, so that hair and eyes keep their own.
// ---------------------------------------------------------------------------

export interface TroopKit {
  /** Shoulders and neck, in the skin's colour, under the cuirass. */
  trunk: BufferGeometry;
  cuirass: BufferGeometry;
  pelvis: BufferGeometry;
  thigh: BufferGeometry;
  shin: BufferGeometry;
  upperArm: BufferGeometry;
  lowerArm: BufferGeometry;
  head: BufferGeometry;
}

function troopPainted(s: Sculpted): BufferGeometry {
  const color = new Float32Array(s.count * 3);
  const tint = new Float32Array(s.count);
  const shine = new Float32Array(s.count);
  for (let v = 0; v < s.count; v++) {
    const region = s.region[v]!;
    let r = 1;
    let g = 1;
    let b = 1;
    let t = 1;
    let sh = SHINE[region] ?? 0;
    switch (region) {
      case REGION.Sash:
      case REGION.Trim:
        r = g = b = 0.6;
        sh = region === REGION.Trim ? 0.45 : sh;
        break;
      case REGION.Armor:
        sh = 0.5;
        break;
      case REGION.Hair:
      case REGION.Dark:
      case REGION.Beard:
      case REGION.Iris:
        r = 0.105;
        g = 0.082;
        b = 0.074;
        t = 0;
        break;
      case REGION.Eye:
        r = 0.95;
        g = 0.93;
        b = 0.89;
        t = 0;
        break;
      case REGION.Lips:
        g = 0.72;
        b = 0.7;
        break;
    }
    const k = Math.max(0.72, Math.min(1.14, 1 - s.relief[v]! * 46));
    color[v * 3] = r * k;
    color[v * 3 + 1] = g * k;
    color[v * 3 + 2] = b * k;
    tint[v] = t;
    shine[v] = sh;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(s.position, 3));
  geo.setAttribute('normal', new BufferAttribute(s.normal, 3));
  geo.setAttribute('color', new BufferAttribute(color, 3));
  geo.setAttribute('shine', new BufferAttribute(shine, 1));
  geo.setAttribute('tint', new BufferAttribute(tint, 1));
  geo.setIndex(new BufferAttribute(s.count > 65535 ? s.index : new Uint16Array(s.index), 1));
  geo.computeBoundingSphere();
  return geo;
}

const troops = new Map<number, TroopKit>();

/**
 * The sculpted parts of a common soldier, made once for each level of detail.
 * @param coarser how many times coarser than the soldiers nearest the eye: the men further off
 */
export function troopKit(coarser = 1): TroopKit {
  const c = sculptCoarseness() * coarser;
  const made = troops.get(c);
  if (made) return made;
  const t0 = performance.now();
  const body = bodyClay();
  const part = (clay: Sculpture, bone: number, h: number, detail?: Detail): BufferGeometry =>
    troopPainted(toPart(clay.carve(h * c, detail), bone));
  const of = (bone: number): Sculpture => body.only((b) => b === bone);
  const T = P.Torso;
  // only the top of the trunk shows, at the neck and the arms of the cuirass
  const trunk = of(T).cutBox(T, [0, 0.1, 0], [0.3, 0.2, 0.3], 0, 0.01);
  const head = part(headClay({ beard: false, long: false, knot: false }), P.Head, 0.0128, headDetail);
  const eyesGeo = eyeGeometry().clone();
  const n = eyesGeo.getAttribute('position').count;
  eyesGeo.setAttribute('tint', new BufferAttribute(new Float32Array(n), 1));
  const order = new Uint16Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  eyesGeo.setIndex(new BufferAttribute(order, 1));
  // further off than a few paces the eyes are a pixel: the coarser men go without the eyeballs
  const faced = coarser > 1 ? head.clone() : mergeGeometries([head, eyesGeo], false);
  head.dispose();
  eyesGeo.dispose();
  faced.computeBoundingSphere();
  const troop: TroopKit = {
    trunk: part(trunk, T, 0.0205),
    cuirass: part(cuirassClay(), T, 0.0168, cuirassDetail),
    pelvis: part(of(P.Pelvis), P.Pelvis, 0.024, bodyDetail),
    thigh: part(of(P.ThighL), P.ThighL, 0.024, bodyDetail),
    // a soldier's dhoti is kilted to the knee: his shins are bare
    shin: part(body.only((b, region) => b === P.ShinL && region !== REGION.Dhoti), P.ShinL, 0.019),
    upperArm: part(of(P.UArmL), P.UArmL, 0.021),
    lowerArm: part(of(P.LArmL).and(handClay()), P.LArmL, 0.0155),
    head: faced,
  };
  troops.set(c, troop);
  if (import.meta.env.DEV) {
    const each = Object.entries(troop).map(([k, g]) => `${k} ${(g.index?.count ?? 0) / 3}`);
    console.log(`[sculpt] troop kit x${coarser}: ${(performance.now() - t0).toFixed(0)} ms; triangles: ${each.join(', ')}`);
  }
  return troop;
}
