import { describe, expect, it } from 'vitest';
import {
  GRAVITY,
  arrowSpeed,
  flightTime,
  heightAfter,
  leadTarget,
  segmentHitsCylinder,
  solveLaunch,
} from '../src/combat/ballistics';

/** Fly a point mass along `dir` and report how close it comes to the target. */
function closestApproach(
  o: [number, number, number],
  dir: { x: number; y: number; z: number },
  speed: number,
  target: [number, number, number],
): number {
  let [x, y, z] = o;
  const vx = dir.x * speed;
  let vy = dir.y * speed;
  const vz = dir.z * speed;
  const dt = 1 / 2000;
  let best = Infinity;
  for (let i = 0; i < 2000 * 12; i++) {
    vy -= GRAVITY * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    const d = Math.hypot(x - target[0], y - target[1], z - target[2]);
    if (d < best) best = d;
    if (y < -50) break;
  }
  return best;
}

describe('arrowSpeed', () => {
  it('rises with the draw and is clamped to 0..1', () => {
    expect(arrowSpeed(0)).toBe(40);
    expect(arrowSpeed(1)).toBe(95);
    expect(arrowSpeed(0.5)).toBeCloseTo(67.5, 6);
    expect(arrowSpeed(-3)).toBe(40);
    expect(arrowSpeed(9)).toBe(95);
  });
});

describe('solveLaunch', () => {
  const out = { x: 0, y: 0, z: 0 };

  it('lobs an arrow onto a target at long range', () => {
    const o: [number, number, number] = [0, 1.45, 0];
    for (const t of [
      [60, 1, 20],
      [-35, 0.5, 44],
      [5, 7.4, -48],
      [110, 2, 0],
    ] as [number, number, number][]) {
      const ok = solveLaunch(o[0], o[1], o[2], t[0], t[1], t[2], 95, GRAVITY, out);
      expect(ok).toBe(true);
      expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(1, 6);
      expect(closestApproach(o, out, 95, t)).toBeLessThan(0.15);
    }
  });

  it('uses the flatter of the two arcs', () => {
    solveLaunch(0, 0, 0, 50, 0, 0, 95, GRAVITY, out);
    expect(Math.asin(out.y)).toBeLessThan(Math.PI / 4);
    expect(out.y).toBeGreaterThan(0);
  });

  it('reports a target out of range and aims straight at it', () => {
    const ok = solveLaunch(0, 0, 0, 0, 0, 900, 40, GRAVITY, out);
    expect(ok).toBe(false);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.y).toBeCloseTo(0, 6);
    expect(out.z).toBeCloseTo(1, 6);
  });

  it('survives a target on top of the origin', () => {
    const ok = solveLaunch(3, 2, 1, 3, 2, 1, 60, GRAVITY, out);
    expect(ok).toBe(false);
    expect([out.x, out.y, out.z]).toEqual([0, 0, 1]);
  });

  it('flies dead straight without gravity', () => {
    expect(solveLaunch(0, 0, 0, 30, 40, 0, 50, 0, out)).toBe(true);
    expect(out.x).toBeCloseTo(0.6, 6);
    expect(out.y).toBeCloseTo(0.8, 6);
  });
});

describe('segmentHitsCylinder', () => {
  // a man 2 m tall and half a metre thick, standing on the origin
  const hit = (p0: number[], p1: number[]): number =>
    segmentHitsCylinder(p0[0]!, p0[1]!, p0[2]!, p1[0]!, p1[1]!, p1[2]!, 0, 0, 0, 0.5, 2);

  it('finds where a level arrow enters the body', () => {
    expect(hit([-5, 1, 0], [5, 1, 0])).toBeCloseTo(0.45, 6);
  });

  it('misses to the side, above, and short', () => {
    expect(hit([-5, 1, 0.6], [5, 1, 0.6])).toBe(-1);
    expect(hit([-5, 2.4, 0], [5, 2.4, 0])).toBe(-1);
    expect(hit([-5, 1, 0], [-2, 1, 0])).toBe(-1);
    expect(hit([2, 1, 0], [5, 1, 0])).toBe(-1);
  });

  it('counts a segment that starts inside the body', () => {
    expect(hit([0.1, 1, 0], [4, 1, 0])).toBe(0);
  });

  it('catches an arrow plunging in through the top', () => {
    expect(hit([-0.2, 3, 0], [0.1, 0.5, 0])).toBeCloseTo(0.4, 6);
    expect(hit([0.1, 5, 0], [0.1, 1, 0])).toBeCloseTo(0.75, 6);
  });

  it('does not tunnel when the arrow covers metres in one step', () => {
    expect(hit([-40, 1.2, 0.1], [40, 1.2, 0.1])).toBeGreaterThan(0);
  });

  it('respects the height of the base', () => {
    // the bird on its mast: only the bird, not the air below it
    const t = segmentHitsCylinder(-5, 1, 0, 5, 1, 0, 0, 7, 0, 0.42, 0.9);
    expect(t).toBe(-1);
    expect(segmentHitsCylinder(-5, 7.4, 0, 5, 7.4, 0, 0, 7, 0, 0.42, 0.9)).toBeGreaterThan(0);
  });
});

describe('leading and timing', () => {
  it('aims ahead of a moving target', () => {
    const out = { x: 0, z: 0 };
    leadTarget(0, 0, 0, 50, 5, 0, 50, out);
    expect(out.x).toBeGreaterThan(4.7);
    expect(out.x).toBeLessThan(5.3);
    expect(out.z).toBeCloseTo(50, 6);
  });

  it('does not lead a standing target', () => {
    const out = { x: 0, z: 0 };
    leadTarget(1, 2, 30, 40, 0, 0, 60, out);
    expect(out).toEqual({ x: 30, z: 40 });
  });

  it('times a flight by its horizontal speed', () => {
    expect(flightTime(1, 0, 50, 100)).toBeCloseTo(2, 6);
    expect(flightTime(0, 0, 50, 100)).toBe(0);
  });

  it('drops under gravity', () => {
    expect(heightAfter(10, 0, GRAVITY, 1)).toBeCloseTo(4, 6);
    expect(heightAfter(0, 12, GRAVITY, 2)).toBeCloseTo(0, 6);
  });
});
