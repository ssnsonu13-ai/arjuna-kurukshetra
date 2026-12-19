/**
 * Motion-captured clips (Mixamo, fitted to the game's skeleton by
 * tools/blender/bake_clips.py). Each frame holds, for the 13 body parts, a
 * rotation in the figure's own space (+Y up, facing +Z) and the hips' offset.
 *
 * A figure plays a clip by sampling it into a ClipPose; the rig then turns its
 * parts to the clip's rotations, part by part as far as a weight says, and
 * rebuilds where each part sits from the game's own bone lengths. Parts left
 * at weight 0 keep the coded pose exactly (the bow arm's aim, for one).
 *
 * The clips are optional: until they arrive, or if they never do, every figure
 * moves as before.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BODY, P } from './skeleton';

export const PART_COUNT = 13;
/** int16 numbers per frame: the hips offset, then a rotation per part */
const STRIDE = 3 + PART_COUNT * 4;

export interface Clip {
  readonly name: string;
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
  /** seconds */
  readonly duration: number;
  /** where its first frame starts in the data, in int16s */
  readonly start: number;
}

let data: Int16Array | null = null;
const clips = new Map<string, Clip>();

/** Whether the clips have arrived. */
export function clipsReady(): boolean {
  return data !== null;
}

export function clip(name: string): Clip | null {
  return data ? (clips.get(name) ?? null) : null;
}

interface ClipIndex {
  parts: string[];
  clips: { name: string; frames: number; fps: number; loop: boolean }[];
}

/** Read the index and the frames; resolves false (and leaves every figure as before) on any failure. */
export async function loadClips(): Promise<boolean> {
  try {
    const base = new URL('../models/', location.href);
    const [ji, jb] = await Promise.all([fetch(new URL('clips.json', base)), fetch(new URL('clips.bin', base))]);
    if (!ji.ok || !jb.ok) return false;
    const index = (await ji.json()) as ClipIndex;
    const buf = await jb.arrayBuffer();
    return useClips(index, new Int16Array(buf));
  } catch (err) {
    console.warn('[clips] using the coded motion:', err);
    return false;
  }
}

/** Take clips already in memory (the loader and the tests). */
export function useClips(index: ClipIndex, frames: Int16Array): boolean {
  const order = ['Pelvis', 'Torso', 'Head', 'UArmL', 'LArmL', 'UArmR', 'LArmR', 'ThighL', 'ShinL', 'ThighR', 'ShinR', 'HandL', 'HandR'];
  if (index.parts.length !== PART_COUNT || index.parts.some((p, i) => p !== order[i] || P[p as keyof typeof P] !== i)) {
    throw new Error('clips were baked for another skeleton');
  }
  let start = 0;
  const found = new Map<string, Clip>();
  for (const c of index.clips) {
    if (!(c.frames > 0 && c.fps > 0)) throw new Error(`bad clip ${c.name}`);
    found.set(c.name, { ...c, duration: c.frames / c.fps, start });
    start += c.frames * STRIDE;
  }
  if (start !== frames.length) throw new Error(`clip data is ${frames.length} numbers, the index needs ${start}`);
  clips.clear();
  for (const [k, v] of found) clips.set(k, v);
  data = frames;
  return true;
}

/** One sampled moment of motion: a rotation per part and the hips' offset (figure space, unscaled). */
export class ClipPose {
  readonly q: Quaternion[] = Array.from({ length: PART_COUNT }, () => new Quaternion());
  readonly hips = new Vector3();

  copy(o: ClipPose): this {
    for (let i = 0; i < PART_COUNT; i++) this.q[i]!.copy(o.q[i]!);
    this.hips.copy(o.hips);
    return this;
  }

  /** Move toward another pose by k (0 keeps this one, 1 takes the other). */
  blend(o: ClipPose, k: number): this {
    if (k >= 1) return this.copy(o);
    if (k <= 0) return this;
    for (let i = 0; i < PART_COUNT; i++) this.q[i]!.slerp(o.q[i]!, k);
    this.hips.lerp(o.hips, k);
    return this;
  }
}

const _a = new Quaternion();

function readFrame(c: Clip, f: number, out: ClipPose): void {
  const d = data!;
  let o = c.start + f * STRIDE;
  out.hips.set(d[o]! / 4096, d[o + 1]! / 4096, d[o + 2]! / 4096);
  o += 3;
  for (let i = 0; i < PART_COUNT; i++, o += 4) {
    out.q[i]!.set(d[o]! / 32767, d[o + 1]! / 32767, d[o + 2]! / 32767, d[o + 3]! / 32767).normalize();
  }
}

const _next = new ClipPose();

/**
 * The clip at time t seconds: looped clips wrap, the others hold their last
 * frame. Frames in between are blended.
 */
export function sampleClip(c: Clip, t: number, out: ClipPose): ClipPose {
  let f = t * c.fps;
  if (c.loop) {
    f %= c.frames;
    if (f < 0) f += c.frames;
  } else {
    f = Math.min(Math.max(f, 0), c.frames - 1);
  }
  const f0 = Math.floor(f);
  const f1 = c.loop ? (f0 + 1) % c.frames : Math.min(f0 + 1, c.frames - 1);
  readFrame(c, f0, out);
  const k = f - f0;
  if (k > 1e-4 && f1 !== f0) {
    readFrame(c, f1, _next);
    out.blend(_next, k);
  }
  return out;
}

const means = new Map<Clip, Quaternion[]>();
const _id = new Quaternion();

/** Each part's average turn over the whole clip. */
function meanOf(c: Clip): Quaternion[] {
  let m = means.get(c);
  if (m) return m;
  m = Array.from({ length: PART_COUNT }, () => new Quaternion(0, 0, 0, 0));
  const f = new ClipPose();
  for (let k = 0; k < c.frames; k++) {
    readFrame(c, k, f);
    for (let i = 0; i < PART_COUNT; i++) {
      const q = f.q[i]!;
      const s = m[i]!;
      // keep every sample on the same side of the sphere as the first
      const sign = k === 0 || s.x * q.x + s.y * q.y + s.z * q.z + s.w * q.w >= 0 ? 1 : -1;
      s.set(s.x + sign * q.x, s.y + sign * q.y, s.z + sign * q.z, s.w + sign * q.w);
    }
  }
  for (const q of m) q.normalize();
  means.set(c, m);
  return m;
}

/**
 * Only the movement of a clip, not its posture: each part's turn away from
 * its own average, scaled by gain. Laid over a coded pose (applyClip with
 * additive), a clip recorded sitting lends a standing figure its nods and
 * shifts without sitting him down.
 */
export function sampleMovement(c: Clip, t: number, gain: number, out: ClipPose): ClipPose {
  sampleClip(c, t, out);
  const m = meanOf(c);
  for (let i = 0; i < PART_COUNT; i++) {
    const q = out.q[i]!;
    q.multiply(_a.copy(m[i]!).invert());
    q.copy(_id.identity().slerp(q, gain));
  }
  out.hips.set(0, 0, 0);
  return out;
}

/**
 * Turn the hands with the forearms, as the game's own figures hold them: a
 * weapon carried in the fist then points where the game expects it to.
 */
export function handsFollowForearms(p: ClipPose): ClipPose {
  p.q[P.HandL]!.copy(p.q[P.LArmL]!);
  p.q[P.HandR]!.copy(p.q[P.LArmR]!);
  return p;
}

/** The clip at a fraction (0..1) of its length: for cycles kept in step with the game's own stride. */
export function sampleCycle(c: Clip, u: number, out: ClipPose): ClipPose {
  return sampleClip(c, (u - Math.floor(u)) * c.duration, out);
}

// --- putting a clip on a skeleton ----------------------------------------------------------------

const PARENT = [-1, P.Pelvis, P.Torso, P.Torso, P.UArmL, P.Torso, P.UArmR, P.Pelvis, P.ThighL, P.Pelvis, P.ThighR, P.LArmL, P.LArmR];
/** where each part sits in its parent's frame, at scale 1 */
const OFFSET: Vector3[] = [
  new Vector3(),
  new Vector3(),
  new Vector3(0, BODY.neckY, 0),
  new Vector3(BODY.shoulderX, BODY.shoulderY, 0),
  new Vector3(0, -BODY.upperArm, 0),
  new Vector3(-BODY.shoulderX, BODY.shoulderY, 0),
  new Vector3(0, -BODY.upperArm, 0),
  new Vector3(BODY.hipX, 0, 0),
  new Vector3(0, -BODY.thigh, 0),
  new Vector3(-BODY.hipX, 0, 0),
  new Vector3(0, -BODY.thigh, 0),
  new Vector3(0, -BODY.lowerArm, 0),
  new Vector3(0, -BODY.lowerArm, 0),
];

/** How much of the clip each part takes. */
export type ClipMask = Float32Array;

export function mask(fill = 1): ClipMask {
  return new Float32Array(PART_COUNT).fill(fill);
}

/** Legs and hips from the clip, the rest coded: walking while the arms aim. */
export function lowerBody(k: number, upper: number, out: ClipMask): ClipMask {
  for (let i = 0; i < PART_COUNT; i++) {
    const legs = i === P.Pelvis || i === P.ThighL || i === P.ShinL || i === P.ThighR || i === P.ShinR;
    out[i] = k * (legs ? 1 : upper);
  }
  return out;
}

const procQ = Array.from({ length: PART_COUNT }, () => new Quaternion());
const procP = Array.from({ length: PART_COUNT }, () => new Vector3());
const newQ = Array.from({ length: PART_COUNT }, () => new Quaternion());
const newP = Array.from({ length: PART_COUNT }, () => new Vector3());
const _s = new Vector3();
const _v = new Vector3();
const _yaw = new Quaternion();
const _yawInv = new Quaternion();
const _up = new Vector3(0, 1, 0);

/**
 * Turn the solved skeleton toward a clip pose. m holds the coded pose's world
 * matrices and is changed in place; (x, y, z, yaw, scale) place the figure.
 */
export function applyClip(
  m: Matrix4[],
  pose: ClipPose,
  w: ClipMask,
  x: number,
  y: number,
  z: number,
  yaw: number,
  scale: number,
  additive = false,
): void {
  _yaw.setFromAxisAngle(_up, yaw);
  for (let i = 0; i < PART_COUNT; i++) {
    m[i]!.decompose(procP[i]!, procQ[i]!, _s);
    const k = w[i]!;
    if (k > 0) {
      _a.multiplyQuaternions(_yaw, pose.q[i]!);
      if (additive) _a.multiply(_yawInv.copy(_yaw).invert()).multiply(procQ[i]!);
      newQ[i]!.copy(procQ[i]!).slerp(_a, Math.min(k, 1));
    } else {
      newQ[i]!.copy(procQ[i]!);
    }
  }
  // the hips: where the clip puts them (it keeps only their rise and fall, unless it travels)
  const k0 = Math.min(w[P.Pelvis]!, 1);
  _v.copy(pose.hips).applyQuaternion(_yaw).multiplyScalar(scale);
  _v.x += x;
  _v.y += y + BODY.pelvisY * scale;
  _v.z += z;
  newP[P.Pelvis]!.copy(procP[P.Pelvis]!).lerp(_v, k0);
  for (let i = 1; i < PART_COUNT; i++) {
    const p = PARENT[i]!;
    if (w[p]! > 0) {
      newP[i]!.copy(OFFSET[i]!).multiplyScalar(scale).applyQuaternion(newQ[p]!).add(newP[p]!);
    } else {
      // the parent kept its coded turn: keep the coded reach to it (arms solved by IK stay solved)
      newP[i]!.subVectors(procP[i]!, procP[p]!).add(newP[p]!);
    }
  }
  _s.setScalar(scale);
  for (let i = 0; i < PART_COUNT; i++) {
    m[i]!.compose(newP[i]!, newQ[i]!, _s);
  }
}
