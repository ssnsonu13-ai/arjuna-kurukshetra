/** Bows, arrows and the conch, built from primitives. */
import type { BufferGeometry } from 'three';
import { lerp, smoothstep } from '../core/math';
import { ball, box, cone, cyl, merge } from './geo';
import { PAL } from './palette';

export interface BowStyle {
  /** Length of one limb, grip to tip. */
  half: number;
  /** Distance from grip to string at rest. */
  brace: number;
  wood: number;
  trim: number;
  grip: number;
  /** Golden bosses along the limbs. */
  bosses: boolean;
}

/**
 * Gandiva: the bow Varuna gave Arjuna through Agni before the burning of
 * Khandava. The epic calls it huge, radiant and studded with golden bosses.
 */
export const GANDIVA: BowStyle = {
  half: 0.86,
  brace: 0.19,
  wood: 0x3a2416,
  trim: PAL.gold,
  grip: PAL.crimson,
  bosses: true,
};

/** Vijaya, the bow of Karna. */
export const VIJAYA: BowStyle = {
  half: 0.84,
  brace: 0.19,
  wood: 0x2a2a30,
  trim: PAL.bronze,
  grip: PAL.gold,
  bosses: true,
};

export const WARBOW: BowStyle = {
  half: 0.74,
  brace: 0.17,
  wood: PAL.woodDark,
  trim: PAL.bronze,
  grip: PAL.leather,
  bosses: false,
};

/** Belly offset of the limb at fraction u of its length (0 at the grip, -brace at the tip). */
function limbCurve(style: BowStyle, u: number): number {
  return -(style.brace + 0.045) * Math.pow(u, 1.7) + 0.045 * smoothstep(0.78, 1, u);
}

/**
 * A recurve bow. Local frame: limbs along +/-Y, belly toward +Z, grip at the
 * origin, string (drawn separately) at z = -brace.
 */
export function bowGeometry(style: BowStyle): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const n = 8;
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const u0 = i / n;
      const u1 = (i + 1) / n;
      const y0 = u0 * style.half;
      const y1 = u1 * style.half;
      const z0 = limbCurve(style, u0);
      const z1 = limbCurve(style, u1);
      const len = Math.hypot(y1 - y0, z1 - z0);
      const ang = Math.atan2(z1 - z0, y1 - y0);
      const thick = lerp(0.036, 0.016, u0);
      parts.push(
        box(thick * 1.3, len + 0.008, thick, style.wood, {
          t: [0, (side * (y0 + y1)) / 2, (z0 + z1) / 2],
          r: [side * ang, 0, 0],
        }),
      );
    }
    if (style.bosses) {
      for (const u of [0.2, 0.42, 0.64, 0.84]) {
        parts.push(ball(0.02, style.trim, { t: [0, side * u * style.half, limbCurve(style, u) + 0.016] }, 0));
      }
    }
    parts.push(ball(0.024, style.trim, { t: [0, side * style.half, limbCurve(style, 1)] }, 0));
  }
  parts.push(cyl(0.026, 0.026, 0.17, style.grip, {}, 6));
  parts.push(cyl(0.03, 0.03, 0.02, style.trim, { t: [0, 0.09, 0] }, 6));
  parts.push(cyl(0.03, 0.03, 0.02, style.trim, { t: [0, -0.09, 0] }, 6));
  return merge(parts);
}

export const ARROW_LENGTH = 0.95;

/** An arrow lying along +Z with its nock at the origin. Vertex colours are light so instances can tint it. */
export function arrowGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  parts.push(cyl(0.008, 0.008, 0.86, 0xcbb089, { t: [0, 0, 0.43], r: [Math.PI / 2, 0, 0] }, 4));
  parts.push(cone(0.02, 0.1, 0xdfe3e8, { t: [0, 0, 0.9], r: [Math.PI / 2, 0, 0] }, 4));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    parts.push(
      box(0.003, 0.04, 0.15, 0xffffff, {
        t: [Math.sin(a) * 0.02, Math.cos(a) * 0.02, 0.1],
        r: [0, 0, -a],
      }),
    );
  }
  return merge(parts);
}

/** A conch shell held by its narrow end; the mouth opens toward +Z. */
export function conchGeometry(color: number = PAL.bone): BufferGeometry {
  return merge([
    cone(0.07, 0.2, color, { t: [0, 0, 0.02], r: [-Math.PI / 2, 0, 0] }, 7),
    ball(0.075, color, { t: [0, 0, 0.1], s: [1, 1, 0.8] }, 1),
    cone(0.03, 0.08, 0xf4d9c0, { t: [0, 0, 0.17], r: [Math.PI / 2, 0, 0] }, 6),
    cyl(0.03, 0.03, 0.02, PAL.gold, { t: [0, 0, -0.06], r: [Math.PI / 2, 0, 0] }, 6),
  ]);
}
