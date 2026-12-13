/**
 * Arrow flight maths. Pure functions, no engine types, so they can be unit
 * tested and shared by the player, enemy archers and the astras.
 */

/** Downward acceleration applied to every arrow, m/s^2. */
export const GRAVITY = 12;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Launch speed for a draw of 0..1 (a snap-shot is slow and drops quickly). */
export function arrowSpeed(draw: number): number {
  const d = Math.min(1, Math.max(0, draw));
  return 40 + 55 * d;
}

/**
 * Direction that lobs a projectile from the origin onto the target with the
 * given speed, using the flatter of the two possible arcs. Writes a unit
 * vector into `out` and returns true; returns false (leaving `out` aimed
 * straight at the target) when the target is out of range.
 */
export function solveLaunch(
  ox: number,
  oy: number,
  oz: number,
  tx: number,
  ty: number,
  tz: number,
  speed: number,
  gravity: number,
  out: Vec3,
): boolean {
  const dx = tx - ox;
  const dy = ty - oy;
  const dz = tz - oz;
  const d = Math.sqrt(dx * dx + dz * dz);
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-6) {
    out.x = 0;
    out.y = 0;
    out.z = 1;
    return false;
  }
  // Fallback: straight at the target.
  out.x = dx / len;
  out.y = dy / len;
  out.z = dz / len;
  if (d < 1e-4 || gravity <= 0) return gravity <= 0 || Math.abs(dy) > 0;
  const v2 = speed * speed;
  const disc = v2 * v2 - gravity * (gravity * d * d + 2 * dy * v2);
  if (disc < 0) return false;
  const theta = Math.atan2(v2 - Math.sqrt(disc), gravity * d);
  const c = Math.cos(theta);
  out.x = (dx / d) * c;
  out.y = Math.sin(theta);
  out.z = (dz / d) * c;
  return true;
}

/** Time for a projectile launched along `dir` at `speed` to cover horizontal distance `d`. */
export function flightTime(dirX: number, dirZ: number, speed: number, d: number): number {
  const h = Math.sqrt(dirX * dirX + dirZ * dirZ) * speed;
  return h > 1e-6 ? d / h : 0;
}

/**
 * Where to aim so an arrow meets a target moving at a steady velocity.
 * One refinement pass is plenty at these ranges.
 */
export function leadTarget(
  ox: number,
  oz: number,
  tx: number,
  tz: number,
  tvx: number,
  tvz: number,
  speed: number,
  out: { x: number; z: number },
): void {
  let px = tx;
  let pz = tz;
  for (let i = 0; i < 2; i++) {
    const d = Math.sqrt((px - ox) * (px - ox) + (pz - oz) * (pz - oz));
    const t = d / Math.max(1, speed);
    px = tx + tvx * t;
    pz = tz + tvz * t;
  }
  out.x = px;
  out.z = pz;
}

/**
 * First intersection of the segment P0->P1 with an upright cylinder standing on
 * (cx, cy, cz). Returns the parameter t in [0, 1], or -1 when there is no hit.
 * Arrows move over a metre a frame, so testing the swept segment (not the tip)
 * is what stops them tunnelling through a soldier.
 */
export function segmentHitsCylinder(
  p0x: number,
  p0y: number,
  p0z: number,
  p1x: number,
  p1y: number,
  p1z: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  height: number,
): number {
  const dx = p1x - p0x;
  const dy = p1y - p0y;
  const dz = p1z - p0z;
  const fx = p0x - cx;
  const fz = p0z - cz;
  const a = dx * dx + dz * dz;
  const c = fx * fx + fz * fz - radius * radius;
  const top = cy + height;
  if (a < 1e-10) {
    // Travelling straight up or down.
    if (c > 0) return -1;
    const lo = Math.min(p0y, p1y);
    const hi = Math.max(p0y, p1y);
    if (hi < cy || lo > top) return -1;
    if (Math.abs(dy) < 1e-10) return 0;
    const tEnter = dy < 0 ? (top - p0y) / dy : (cy - p0y) / dy;
    return Math.min(1, Math.max(0, tEnter));
  }
  let t: number;
  if (c <= 0) {
    t = 0; // starts inside the circle
  } else {
    const b = 2 * (fx * dx + fz * dz);
    const disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > 1) return -1;
  }
  const y = p0y + dy * t;
  if (y >= cy && y <= top) return t;
  // Entered the circle above or below the body: it may still dip into it
  // before leaving the circle again.
  if (Math.abs(dy) < 1e-10) return -1;
  const ty = (y > top ? top - p0y : cy - p0y) / dy;
  if (ty < t || ty > 1) return -1;
  const ex = fx + dx * ty;
  const ez = fz + dz * ty;
  return ex * ex + ez * ez <= radius * radius ? ty : -1;
}

/** Height of a projectile after time t. */
export function heightAfter(y0: number, vy: number, gravity: number, t: number): number {
  return y0 + vy * t - 0.5 * gravity * t * t;
}
