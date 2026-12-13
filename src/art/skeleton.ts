/**
 * A small procedural skeleton shared by every human figure in the game.
 *
 * A `Pose` is a couple of dozen joint angles. `solveSkeleton` turns a pose
 * into one world matrix per body part; those matrices are then either copied
 * into a hero's own meshes or written into instanced meshes, which is how a
 * few hundred animated soldiers cost only a handful of draw calls.
 *
 * Conventions: +Y up, a figure faces +Z, its left side is +X. Limb parts are
 * modelled hanging from their joint down the -Y axis.
 */
import { Matrix4, Vector3 } from 'three';

/** Body proportions in metres for a figure of scale 1 (about 1.8 m tall). */
export const BODY = {
  pelvisY: 0.98,
  neckY: 0.56,
  shoulderX: 0.2,
  shoulderY: 0.46,
  upperArm: 0.29,
  lowerArm: 0.29,
  hipX: 0.095,
  thigh: 0.47,
  shin: 0.47,
} as const;

/** Indices into the matrix array produced by `solveSkeleton`. */
export const P = {
  Pelvis: 0,
  Torso: 1,
  Head: 2,
  UArmL: 3,
  LArmL: 4,
  UArmR: 5,
  LArmR: 6,
  ThighL: 7,
  ShinL: 8,
  ThighR: 9,
  ShinR: 10,
  HandL: 11,
  HandR: 12,
} as const;

export const PART_COUNT = 13;
/** Parts that have geometry (the two hand matrices are attachment points only). */
export const BODY_PART_COUNT = 11;

const POSE_KEYS = [
  'y',
  'lean',
  'roll',
  'twist',
  'torsoPitch',
  'torsoYaw',
  'torsoRoll',
  'headPitch',
  'headYaw',
  'lFlex',
  'lAbd',
  'lYaw',
  'lElbow',
  'rFlex',
  'rAbd',
  'rYaw',
  'rElbow',
  'lHip',
  'lHipAbd',
  'lKnee',
  'rHip',
  'rHipAbd',
  'rKnee',
] as const;

type PoseKey = (typeof POSE_KEYS)[number];

export class Pose implements Record<PoseKey, number> {
  /** Root height offset in body units (negative crouches). */
  y = 0;
  /** Whole-body pitch about the hips; positive leans forward. */
  lean = 0;
  /** Whole-body roll; positive tips toward the figure's right. */
  roll = 0;
  /** Extra whole-body yaw. */
  twist = 0;
  torsoPitch = 0;
  torsoYaw = 0;
  torsoRoll = 0;
  headPitch = 0;
  headYaw = 0;
  /** Shoulder: flex (forward +), abduct (away from the body +), yaw; elbow flex. */
  lFlex = 0;
  lAbd = 0;
  lYaw = 0;
  lElbow = 0;
  rFlex = 0;
  rAbd = 0;
  rYaw = 0;
  rElbow = 0;
  /** Hip flex (forward +), hip abduct, knee flex. */
  lHip = 0;
  lHipAbd = 0;
  lKnee = 0;
  rHip = 0;
  rHipAbd = 0;
  rKnee = 0;

  /** When set, the arm reaches for a world-space point instead of using the angles. */
  ikL = false;
  ikR = false;
  readonly lTarget = new Vector3();
  readonly rTarget = new Vector3();
  /** Which way the elbow should point (world space, need not be normalised). */
  readonly lPole = new Vector3(0, -1, 0);
  readonly rPole = new Vector3(0, -1, 0);

  reset(): this {
    for (const k of POSE_KEYS) this[k] = 0;
    this.ikL = false;
    this.ikR = false;
    return this;
  }

  copy(o: Pose): this {
    for (const k of POSE_KEYS) this[k] = o[k];
    this.ikL = o.ikL;
    this.ikR = o.ikR;
    this.lTarget.copy(o.lTarget);
    this.rTarget.copy(o.rTarget);
    this.lPole.copy(o.lPole);
    this.rPole.copy(o.rPole);
    return this;
  }

  /** Move every angle a fraction `t` of the way toward pose `o`. */
  blend(o: Pose, t: number): this {
    if (t <= 0) return this;
    if (t >= 1) {
      for (const k of POSE_KEYS) this[k] = o[k];
      return this;
    }
    for (const k of POSE_KEYS) this[k] += (o[k] - this[k]) * t;
    return this;
  }
}

// --- in-place local transforms on a column-major 4x4 (Matrix4.elements) ---

function rotX(e: number[], a: number): void {
  if (a === 0) return;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const y0 = e[4]!, y1 = e[5]!, y2 = e[6]!;
  const z0 = e[8]!, z1 = e[9]!, z2 = e[10]!;
  e[4] = y0 * c + z0 * s;
  e[5] = y1 * c + z1 * s;
  e[6] = y2 * c + z2 * s;
  e[8] = z0 * c - y0 * s;
  e[9] = z1 * c - y1 * s;
  e[10] = z2 * c - y2 * s;
}

function rotY(e: number[], a: number): void {
  if (a === 0) return;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x0 = e[0]!, x1 = e[1]!, x2 = e[2]!;
  const z0 = e[8]!, z1 = e[9]!, z2 = e[10]!;
  e[0] = x0 * c - z0 * s;
  e[1] = x1 * c - z1 * s;
  e[2] = x2 * c - z2 * s;
  e[8] = x0 * s + z0 * c;
  e[9] = x1 * s + z1 * c;
  e[10] = x2 * s + z2 * c;
}

function rotZ(e: number[], a: number): void {
  if (a === 0) return;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x0 = e[0]!, x1 = e[1]!, x2 = e[2]!;
  const y0 = e[4]!, y1 = e[5]!, y2 = e[6]!;
  e[0] = x0 * c + y0 * s;
  e[1] = x1 * c + y1 * s;
  e[2] = x2 * c + y2 * s;
  e[4] = y0 * c - x0 * s;
  e[5] = y1 * c - x1 * s;
  e[6] = y2 * c - x2 * s;
}

function move(e: number[], x: number, y: number, z: number): void {
  e[12] = e[12]! + e[0]! * x + e[4]! * y + e[8]! * z;
  e[13] = e[13]! + e[1]! * x + e[5]! * y + e[9]! * z;
  e[14] = e[14]! + e[2]! * x + e[6]! * y + e[10]! * z;
}

const _from = new Vector3();
const _to = new Vector3();
const _elbow = new Vector3();
const _dir = new Vector3();
const _pole = new Vector3();
const _ax = new Vector3();
const _ay = new Vector3();
const _az = new Vector3();

/**
 * Matrix for a limb segment that starts at `from` and points at `to`
 * (the segment's -Y axis runs along from->to); `hint` fixes the twist.
 */
function orient(out: Matrix4, from: Vector3, to: Vector3, hint: Vector3, scale: number): void {
  _ay.subVectors(from, to);
  if (_ay.lengthSq() < 1e-10) _ay.set(0, 1, 0);
  _ay.normalize();
  _az.copy(hint).addScaledVector(_ay, -hint.dot(_ay));
  if (_az.lengthSq() < 1e-8) {
    _az.set(Math.abs(_ay.y) > 0.9 ? 1 : 0, Math.abs(_ay.y) > 0.9 ? 0 : 1, 0);
    _az.addScaledVector(_ay, -_az.dot(_ay));
  }
  _az.normalize();
  _ax.crossVectors(_ay, _az);
  const e = out.elements;
  e[0] = _ax.x * scale;
  e[1] = _ax.y * scale;
  e[2] = _ax.z * scale;
  e[3] = 0;
  e[4] = _ay.x * scale;
  e[5] = _ay.y * scale;
  e[6] = _ay.z * scale;
  e[7] = 0;
  e[8] = _az.x * scale;
  e[9] = _az.y * scale;
  e[10] = _az.z * scale;
  e[11] = 0;
  e[12] = from.x;
  e[13] = from.y;
  e[14] = from.z;
  e[15] = 1;
}

/** Two-bone reach: place the elbow so the hand lands on (or points at) the target. */
function solveArm(
  upper: Matrix4,
  lower: Matrix4,
  hand: Matrix4,
  shoulder: Vector3,
  target: Vector3,
  pole: Vector3,
  forward: Vector3,
  scale: number,
): void {
  const l1 = BODY.upperArm * scale;
  const l2 = BODY.lowerArm * scale;
  _dir.subVectors(target, shoulder);
  let d = _dir.length();
  if (d < 1e-5) {
    _dir.set(0, -1, 0);
    d = 1e-5;
  } else {
    _dir.multiplyScalar(1 / d);
  }
  const reach = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.002);
  const a = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_pole.lengthSq() < 1e-8) _pole.set(0, -1, 0).addScaledVector(_dir, _dir.y);
  _pole.normalize();
  _elbow.copy(shoulder).addScaledVector(_dir, a).addScaledVector(_pole, h);
  _to.copy(shoulder).addScaledVector(_dir, reach);
  orient(upper, shoulder, _elbow, forward, scale);
  orient(lower, _elbow, _to, forward, scale);
  hand.copy(lower);
  move(hand.elements, 0, -BODY.lowerArm, 0);
}

const _fwd = new Vector3();

/**
 * Compute the world matrix of every body part.
 * @param out array of PART_COUNT matrices to fill
 */
export function solveSkeleton(
  pose: Pose,
  x: number,
  y: number,
  z: number,
  yaw: number,
  scale: number,
  out: Matrix4[],
): void {
  const pelvis = out[P.Pelvis]!;
  const pe = pelvis.elements;
  // root: translate, face, lean
  const cy = Math.cos(yaw + pose.twist);
  const sy = Math.sin(yaw + pose.twist);
  pe[0] = cy * scale;
  pe[1] = 0;
  pe[2] = -sy * scale;
  pe[3] = 0;
  pe[4] = 0;
  pe[5] = scale;
  pe[6] = 0;
  pe[7] = 0;
  pe[8] = sy * scale;
  pe[9] = 0;
  pe[10] = cy * scale;
  pe[11] = 0;
  pe[12] = x;
  pe[13] = y + (BODY.pelvisY + pose.y) * scale;
  pe[14] = z;
  pe[15] = 1;
  rotX(pe, pose.lean);
  rotZ(pe, pose.roll);

  const torso = out[P.Torso]!;
  torso.copy(pelvis);
  const te = torso.elements;
  rotY(te, pose.torsoYaw);
  rotX(te, pose.torsoPitch);
  rotZ(te, pose.torsoRoll);

  const head = out[P.Head]!;
  head.copy(torso);
  const he = head.elements;
  move(he, 0, BODY.neckY, 0);
  rotY(he, pose.headYaw);
  rotX(he, pose.headPitch);

  // --- arms ---
  const uL = out[P.UArmL]!;
  const lL = out[P.LArmL]!;
  const hL = out[P.HandL]!;
  if (pose.ikL) {
    _from.set(BODY.shoulderX, BODY.shoulderY, 0).applyMatrix4(torso);
    _fwd.set(te[8]!, te[9]!, te[10]!);
    solveArm(uL, lL, hL, _from, pose.lTarget, pose.lPole, _fwd, scale);
  } else {
    uL.copy(torso);
    const e = uL.elements;
    move(e, BODY.shoulderX, BODY.shoulderY, 0);
    rotY(e, pose.lYaw);
    rotZ(e, pose.lAbd);
    rotX(e, -pose.lFlex);
    lL.copy(uL);
    const f = lL.elements;
    move(f, 0, -BODY.upperArm, 0);
    rotX(f, -pose.lElbow);
    hL.copy(lL);
    move(hL.elements, 0, -BODY.lowerArm, 0);
  }

  const uR = out[P.UArmR]!;
  const lR = out[P.LArmR]!;
  const hR = out[P.HandR]!;
  if (pose.ikR) {
    _from.set(-BODY.shoulderX, BODY.shoulderY, 0).applyMatrix4(torso);
    _fwd.set(te[8]!, te[9]!, te[10]!);
    solveArm(uR, lR, hR, _from, pose.rTarget, pose.rPole, _fwd, scale);
  } else {
    uR.copy(torso);
    const e = uR.elements;
    move(e, -BODY.shoulderX, BODY.shoulderY, 0);
    rotY(e, pose.rYaw);
    rotZ(e, -pose.rAbd);
    rotX(e, -pose.rFlex);
    lR.copy(uR);
    const f = lR.elements;
    move(f, 0, -BODY.upperArm, 0);
    rotX(f, -pose.rElbow);
    hR.copy(lR);
    move(hR.elements, 0, -BODY.lowerArm, 0);
  }

  // --- legs ---
  const tL = out[P.ThighL]!;
  tL.copy(pelvis);
  let e = tL.elements;
  move(e, BODY.hipX, 0, 0);
  rotZ(e, pose.lHipAbd);
  rotX(e, -pose.lHip);
  const sL = out[P.ShinL]!;
  sL.copy(tL);
  e = sL.elements;
  move(e, 0, -BODY.thigh, 0);
  rotX(e, pose.lKnee);

  const tR = out[P.ThighR]!;
  tR.copy(pelvis);
  e = tR.elements;
  move(e, -BODY.hipX, 0, 0);
  rotZ(e, -pose.rHipAbd);
  rotX(e, -pose.rHip);
  const sR = out[P.ShinR]!;
  sR.copy(tR);
  e = sR.elements;
  move(e, 0, -BODY.thigh, 0);
  rotX(e, pose.rKnee);
}

export function makeMatrices(): Matrix4[] {
  const arr: Matrix4[] = [];
  for (let i = 0; i < PART_COUNT; i++) arr.push(new Matrix4());
  return arr;
}

/** World position of a point given in a part's local space. */
export function partPoint(m: Matrix4, lx: number, ly: number, lz: number, out: Vector3): Vector3 {
  return out.set(lx, ly, lz).applyMatrix4(m);
}

// The in-place matrix helpers are reused by the horse and elephant rigs.
export { rotX as mRotX, rotY as mRotY, rotZ as mRotZ, move as mMove };
