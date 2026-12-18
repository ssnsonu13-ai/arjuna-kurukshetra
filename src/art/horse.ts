/**
 * Horses, instanced: one body mesh plus eight leg segments per animal, all
 * animated procedurally from a stride phase.
 *
 * There are two sets of shapes. Horses near the eye are sculpted (sculpt.ts):
 * a real barrel, neck, head and legs. Those far off, where the difference
 * cannot be seen, keep the old light shapes built from a few primitives.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4, type Scene } from 'three';
import { clamp01, lerp, smoothstep } from '../core/math';
import { sculptCoarseness } from './body';
import { ball, box, cone, cyl, limb, merge } from './geo';
import { Sculpture, type Sculpted } from './sculpt';
import { mMove, mRotX, mRotY, mRotZ } from './skeleton';
import { Batch } from './soldiers';

/** Height of the barrel's centre above the ground for a horse of scale 1. */
const BODY_H = 1.22;
const UPPER = 0.52;

export const HORSE_COLORS = {
  white: new Color(0xf4f1ea),
  grey: new Color(0x9c9a96),
  bay: new Color(0x7a4a2a),
  chestnut: new Color(0x8f5630),
  /** Drona's team: "red and large ... like unto corals in colour". */
  red: new Color(0xa64a30),
  black: new Color(0x2e2a28),
  dun: new Color(0xb89868),
} as const;

export const DARK_HORSES: readonly Color[] = [
  HORSE_COLORS.bay,
  HORSE_COLORS.chestnut,
  HORSE_COLORS.black,
  HORSE_COLORS.dun,
  HORSE_COLORS.grey,
];

function horseBodyGeometry(): BufferGeometry {
  const W = 0xffffff;
  const dark = 0x5a5a5a;
  return merge([
    cyl(0.3, 0.34, 1.15, W, { r: [Math.PI / 2, 0, 0] }, 8),
    ball(0.33, W, { t: [0, 0, 0.55], s: [0.95, 1, 0.9] }),
    ball(0.36, W, { t: [0, 0.02, -0.55], s: [0.97, 1, 0.95] }),
    cyl(0.13, 0.23, 0.78, W, { t: [0, 0.46, 0.8], r: [0.75, 0, 0] }, 7),
    box(0.17, 0.22, 0.48, W, { t: [0, 0.78, 1.17], r: [0.6, 0, 0] }),
    box(0.13, 0.15, 0.2, W, { t: [0, 0.64, 1.39], r: [0.6, 0, 0] }),
    cone(0.035, 0.11, W, { t: [0.065, 0.97, 1.02] }, 4),
    cone(0.035, 0.11, W, { t: [-0.065, 0.97, 1.02] }, 4),
    box(0.045, 0.17, 0.72, dark, { t: [0, 0.62, 0.72], r: [-0.82, 0, 0] }),
    cyl(0.055, 0.02, 0.72, dark, { t: [0, -0.2, -0.98], r: [-0.4, 0, 0] }, 5),
    box(0.02, 0.03, 0.03, 0x111111, { t: [0.088, 0.83, 1.2] }),
    box(0.02, 0.03, 0.03, 0x111111, { t: [-0.088, 0.83, 1.2] }),
    // breast-band and girth of the harness
    cyl(0.335, 0.335, 0.07, 0xb03030, { t: [0, 0, 0.36], r: [Math.PI / 2, 0, 0] }, 8),
    cyl(0.25, 0.25, 0.05, 0xd9a441, { t: [0, 0.3, 0.62], r: [0.75, 0, 0] }, 7),
  ]);
}

function upperLegGeometry(): BufferGeometry {
  return limb(UPPER, 0.09, 0.055, 0xffffff, 5);
}

function lowerLegGeometry(): BufferGeometry {
  return merge([limb(0.46, 0.05, 0.04, 0xffffff, 5), box(0.1, 0.08, 0.12, 0x444444, { t: [0, -0.48, 0.01] })]);
}

// --- sculpted shapes for the horses near the eye ---

const COAT = 0;
const MANE = 1;
const RED = 2;
const GOLD = 3;
const EYE = 4;
const MUZZLE = 5;
const HOOF = 6;
/** Painted white where the instance's coat colour should show through. */
const HORSE_PAINT = [0xffffff, 0x4c4a48, 0xc23a34, 0xe0ae48, 0x0d0b0a, 0xb9b2ac, 0x3c3836];

function horsePainted(m: Sculpted): BufferGeometry {
  const col = new Float32Array(m.count * 3);
  const c = new Color();
  for (let v = 0; v < m.count; v++) {
    c.set(HORSE_PAINT[m.region[v]!] ?? 0xffffff);
    col[v * 3] = c.r;
    col[v * 3 + 1] = c.g;
    col[v * 3 + 2] = c.b;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setAttribute('normal', new BufferAttribute(m.normal, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setIndex(new BufferAttribute(m.count > 65535 ? m.index : new Uint16Array(m.index), 1));
  g.computeBoundingSphere();
  return g;
}

function sculptedBody(): BufferGeometry {
  const s = new Sculpture([new Matrix4()]);
  // barrel, chest and quarters
  s.cone(0, COAT, [0, 0, -0.45], 0.33, [0, 0, 0.4], 0.3);
  s.ball(0, COAT, [0, -0.02, 0.5], [0.29, 0.33, 0.3], 0.08);
  s.ball(0, COAT, [0, 0.04, -0.55], [0.33, 0.35, 0.34], 0.08);
  s.ball(0, COAT, [0, 0.27, 0.32], [0.1, 0.1, 0.22], 0.08);
  for (const x of [1, -1]) {
    s.ball(0, COAT, [0.16 * x, -0.05, -0.55], [0.17, 0.28, 0.26], 0.06);
    s.ball(0, COAT, [0.17 * x, -0.08, 0.45], [0.14, 0.26, 0.2], 0.06);
  }
  // harness, painted on: breast-band, collar, noseband and brow-band
  s.paintBox(0, RED, [0, -0.02, 0.36], [0.5, 0.5, 0.04]);
  s.paintBox(0, GOLD, [0, 0.3, 0.64], [0.5, 0.032, 0.5], 0, [0.72, 0, 0]);
  return horsePainted(s.carve(0.03 * sculptCoarseness()));
}

/** Where the neck is hinged to the withers, and the tail to the croup, in body space. */
const NECK_PIVOT: readonly [number, number, number] = [0, 0.24, 0.5];
const TAIL_PIVOT: readonly [number, number, number] = [0, 0.2, -0.84];

/** Neck, head and mane, sculpted apart from the barrel so that the head can nod and toss. */
function sculptedNeck(): BufferGeometry {
  const s = new Sculpture([new Matrix4()]);
  s.cone(0, COAT, [0, 0.2, 0.55], 0.24, [0, 0.74, 1.0], 0.13, 0.1);
  s.cone(0, COAT, [0, 0.8, 1.02], 0.125, [0, 0.6, 1.38], 0.075, 0.05);
  s.ball(0, COAT, [0, 0.7, 1.08], [0.105, 0.13, 0.13], 0.04);
  s.ball(0, COAT, [0, 0.575, 1.4], [0.075, 0.07, 0.075], 0.03);
  for (const x of [1, -1]) {
    s.cone(0, COAT, [0.07 * x, 0.9, 1.0], 0.04, [0.09 * x, 1.04, 0.98], 0.014, 0.015);
    s.ball(0, EYE, [0.1 * x, 0.775, 1.14], 0.026, 0.004);
    s.cutBall(0, [0.042 * x, 0.585, 1.468], 0.016, 0.01);
  }
  // the mane in tufts along the crest, and the forelock
  s.cone(0, MANE, [0, 0.37, 0.35], 0.055, [0, 0.86, 0.9], 0.045, 0.02);
  for (let i = 0; i < 5; i++) {
    const u = (i + 0.5) / 5;
    s.ball(0, MANE, [0, 0.38 + 0.46 * u, 0.39 + 0.5 * u], [0.03, 0.05, 0.06], 0.03, [-0.75, 0, 0]);
  }
  s.ball(0, MANE, [0, 0.87, 1.04], [0.045, 0.05, 0.07], 0.02);
  s.paintBox(0, GOLD, [0, 0.3, 0.64], [0.5, 0.032, 0.5], 0, [0.72, 0, 0]);
  s.paintBox(0, RED, [0, 0.66, 1.27], [0.3, 0.3, 0.014], 0, [0.5, 0, 0]);
  s.paintBox(0, GOLD, [0, 0.83, 1.1], [0.3, 0.014, 0.1], 0, [0.5, 0, 0]);
  s.paintBall(0, MUZZLE, [0, 0.56, 1.43], 0.07);
  const g = horsePainted(s.carve(0.026 * sculptCoarseness()));
  g.translate(-NECK_PIVOT[0], -NECK_PIVOT[1], -NECK_PIVOT[2]);
  return g;
}

/** The tail, apart from the body, so that it can swish and stream out behind a gallop. */
function sculptedTail(): BufferGeometry {
  const s = new Sculpture([new Matrix4()]);
  s.cone(0, MANE, [0, 0.2, -0.86], 0.065, [0, -0.15, -1.05], 0.055, 0.03);
  s.cone(0, MANE, [0, -0.15, -1.05], 0.055, [0, -0.62, -1.08], 0.02, 0.02);
  s.ball(0, MANE, [0, -0.3, -1.07], [0.06, 0.22, 0.075], 0.04);
  s.cone(0, MANE, [0, -0.45, -1.08], 0.06, [0, -0.7, -1.1], 0.03, 0.03);
  const g = horsePainted(s.carve(0.024 * sculptCoarseness()));
  g.translate(-TAIL_PIVOT[0], -TAIL_PIVOT[1], -TAIL_PIVOT[2]);
  return g;
}

function sculptedUpperLeg(): BufferGeometry {
  const s = new Sculpture([new Matrix4()]);
  s.cone(0, COAT, [0, 0.04, 0], 0.1, [0, -0.5, 0], 0.052);
  s.ball(0, COAT, [0, -0.1, 0], [0.09, 0.2, 0.125], 0.05);
  s.ball(0, COAT, [0, -UPPER, 0.006], 0.06, 0.03);
  return horsePainted(s.carve(0.026 * sculptCoarseness()));
}

function sculptedLowerLeg(): BufferGeometry {
  const s = new Sculpture([new Matrix4()]);
  s.cone(0, COAT, [0, 0, 0], 0.05, [0, -0.38, 0], 0.037);
  s.ball(0, COAT, [0, -0.39, -0.006], 0.046, 0.02);
  s.cone(0, COAT, [0, -0.39, 0], 0.038, [0, -0.455, 0.028], 0.044, 0.02);
  s.cone(0, HOOF, [0, -0.468, 0.034], 0.052, [0, -0.51, 0.04], 0.062, 0.004);
  s.cutBox(0, [0, -0.62, 0], [0.3, 0.1, 0.3], 0, 0.004);
  return horsePainted(s.carve(0.021 * sculptCoarseness()));
}

/** Horses nearer than this, in metres, are drawn sculpted. */
const NEAR = 28;

const HIPS: readonly [number, number, number][] = [
  [0.17, -0.18, 0.5], // front left
  [-0.17, -0.18, 0.5], // front right
  [0.17, -0.18, -0.52], // hind left
  [-0.17, -0.18, -0.52], // hind right
];
const TROT = [0, Math.PI, Math.PI, 0];
const GALLOP = [0, 0.7, Math.PI + 0.35, Math.PI + 1.05];

const _body = new Matrix4();
const _leg = new Matrix4();
const _part = new Matrix4();

export class HorseRenderer {
  private readonly body: Batch;
  private readonly upper: Batch;
  private readonly lower: Batch;
  private readonly nearBody: Batch;
  private readonly nearUpper: Batch;
  private readonly nearLower: Batch;
  private readonly nearNeck: Batch;
  private readonly nearTail: Batch;
  private eyeX = 0;
  private eyeZ = 0;
  /** The clock, for the motions a horse makes on its own (a toss of the head, a swish of the tail). */
  private time = 0;

  constructor(scene: Scene, capacity: number) {
    this.body = new Batch(scene, horseBodyGeometry(), capacity, 'horse-body');
    this.upper = new Batch(scene, upperLegGeometry(), capacity * 4, 'horse-upper-leg');
    this.lower = new Batch(scene, lowerLegGeometry(), capacity * 4, 'horse-lower-leg');
    const near = Math.min(capacity, 28);
    this.nearBody = new Batch(scene, sculptedBody(), near, 'horse-body-near');
    this.nearUpper = new Batch(scene, sculptedUpperLeg(), near * 4, 'horse-upper-leg-near');
    this.nearLower = new Batch(scene, sculptedLowerLeg(), near * 4, 'horse-lower-leg-near');
    this.nearNeck = new Batch(scene, sculptedNeck(), near, 'horse-neck-near');
    this.nearTail = new Batch(scene, sculptedTail(), near, 'horse-tail-near');
  }

  /** @param eyeX,eyeZ where the camera stands, which decides which horses are drawn in full */
  begin(eyeX = 0, eyeZ = 0, time = 0): void {
    this.eyeX = eyeX;
    this.time = time;
    this.eyeZ = eyeZ;
    for (const b of this.batches()) b.n = 0;
  }

  private batches(): Batch[] {
    return [this.body, this.upper, this.lower, this.nearBody, this.nearUpper, this.nearLower, this.nearNeck, this.nearTail];
  }

  /**
   * @param phase stride phase, radians
   * @param stride 0 standing, ~0.35 walk, ~0.6 trot, 1 full gallop
   * @param pitch extra body pitch (negative rears up)
   * @param seed any number that stays the same for this horse, so that each tosses its head in its own time
   */
  add(x: number, y: number, z: number, yaw: number, phase: number, stride: number, color: Color, scale = 1, pitch = 0, seed = 0): void {
    const s = clamp01(stride);
    const gallop = smoothstep(0.6, 0.95, s);
    const bob = 0.05 * s * Math.abs(Math.sin(phase));
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const e = _body.elements;
    e[0] = c * scale;
    e[1] = 0;
    e[2] = -sn * scale;
    e[3] = 0;
    e[4] = 0;
    e[5] = scale;
    e[6] = 0;
    e[7] = 0;
    e[8] = sn * scale;
    e[9] = 0;
    e[10] = c * scale;
    e[11] = 0;
    e[12] = x;
    e[13] = y + (BODY_H + bob) * scale;
    e[14] = z;
    e[15] = 1;
    mRotX(e, pitch + 0.05 * gallop * Math.sin(phase));
    const near = (x - this.eyeX) ** 2 + (z - this.eyeZ) ** 2 < NEAR * NEAR && this.nearBody.n < this.nearBody.capacity;
    const upper = near ? this.nearUpper : this.upper;
    const lower = near ? this.nearLower : this.lower;
    (near ? this.nearBody : this.body).push(_body, color);
    if (near) this.neckAndTail(phase, s, gallop, pitch, seed, color);
    const amp = 0.78 * s;
    const kneeAmp = lerp(0.5, 1.25, s) * Math.min(1, s * 4);
    for (let i = 0; i < 4; i++) {
      const off = lerp(TROT[i]!, GALLOP[i]!, gallop);
      const ph = phase + off;
      const hip = HIPS[i]!;
      _leg.copy(_body);
      const le = _leg.elements;
      mMove(le, hip[0], hip[1], hip[2]);
      mRotX(le, -amp * Math.sin(ph) - pitch * 0.8);
      upper.push(_leg, color);
      mMove(le, 0, -UPPER, 0);
      mRotX(le, kneeAmp * Math.max(0, Math.cos(ph)) ** 1.5);
      lower.push(_leg, color);
    }
  }

  /**
   * The head nods with every stride, the neck stretches out at the gallop, and
   * a standing horse looks about, tosses its head and swishes its tail.
   */
  private neckAndTail(phase: number, s: number, gallop: number, pitch: number, seed: number, color: Color): void {
    const t = this.time;
    const still = 1 - smoothstep(0.04, 0.4, s);
    const trot = smoothstep(0.05, 0.4, s) * (1 - gallop);
    const toss = Math.max(0, Math.sin(t * 0.83 + seed * 2.3)) ** 10;
    const look = Math.sin(t * 0.31 + seed * 1.7) * 0.7 + Math.sin(t * 0.73 + seed) * 0.3;
    // (a positive turn about x lowers the head)
    let nod = 0.07 * trot * Math.sin(phase * 2 + 0.6) + 0.16 * gallop * Math.sin(phase + 1.3) + 0.14 * gallop;
    nod += still * (0.05 * Math.sin(t * 0.47 + seed) - 0.32 * toss + 0.04) + pitch * 0.8;
    _part.copy(_body);
    const ne = _part.elements;
    mMove(ne, NECK_PIVOT[0], NECK_PIVOT[1], NECK_PIVOT[2]);
    mRotY(ne, 0.2 * still * look + 0.03 * s * Math.sin(phase + seed));
    mRotX(ne, nod);
    this.nearNeck.push(_part, color);

    const swish = still * (0.22 * Math.sin(t * 1.35 + seed * 3.1) + 0.35 * toss * Math.sin(t * 9)) + 0.1 * s * Math.sin(phase * 0.5 + seed);
    const lift = 0.12 + 0.35 * trot + 0.85 * gallop + 0.12 * gallop * Math.sin(phase + 2.2) - pitch * 0.4;
    _part.copy(_body);
    const te = _part.elements;
    mMove(te, TAIL_PIVOT[0], TAIL_PIVOT[1], TAIL_PIVOT[2]);
    mRotX(te, lift);
    mRotZ(te, swish);
    this.nearTail.push(_part, color);
  }

  end(): void {
    for (const b of this.batches()) b.flush();
  }
}

/** A standing horse as one static geometry, for scenery. */
export function standingHorseGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const body = horseBodyGeometry();
  body.translate(0, BODY_H, 0);
  parts.push(body);
  for (const hip of HIPS) {
    const u = upperLegGeometry();
    u.translate(hip[0], BODY_H + hip[1], hip[2]);
    parts.push(u);
    const l = lowerLegGeometry();
    l.translate(hip[0], BODY_H + hip[1] - UPPER, hip[2]);
    parts.push(l);
  }
  return merge(parts);
}
