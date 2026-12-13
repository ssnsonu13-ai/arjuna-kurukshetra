/**
 * Horses, instanced: one body mesh plus eight leg segments per animal, all
 * animated procedurally from a stride phase.
 */
import { Color, Matrix4, type BufferGeometry, type Scene } from 'three';
import { clamp01, lerp, smoothstep } from '../core/math';
import { ball, box, cone, cyl, limb, merge } from './geo';
import { mMove, mRotX } from './skeleton';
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

export class HorseRenderer {
  private readonly body: Batch;
  private readonly upper: Batch;
  private readonly lower: Batch;

  constructor(scene: Scene, capacity: number) {
    this.body = new Batch(scene, horseBodyGeometry(), capacity, 'horse-body');
    this.upper = new Batch(scene, upperLegGeometry(), capacity * 4, 'horse-upper-leg');
    this.lower = new Batch(scene, lowerLegGeometry(), capacity * 4, 'horse-lower-leg');
  }

  begin(): void {
    this.body.n = 0;
    this.upper.n = 0;
    this.lower.n = 0;
  }

  /**
   * @param phase stride phase, radians
   * @param stride 0 standing, ~0.35 walk, ~0.6 trot, 1 full gallop
   * @param pitch extra body pitch (negative rears up)
   */
  add(x: number, y: number, z: number, yaw: number, phase: number, stride: number, color: Color, scale = 1, pitch = 0): void {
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
    this.body.push(_body, color);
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
      this.upper.push(_leg, color);
      mMove(le, 0, -UPPER, 0);
      mRotX(le, kneeAmp * Math.max(0, Math.cos(ph)) ** 1.5);
      this.lower.push(_leg, color);
    }
  }

  end(): void {
    this.body.flush();
    this.upper.flush();
    this.lower.flush();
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
