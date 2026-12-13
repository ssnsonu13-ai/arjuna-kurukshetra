import { describe, expect, it } from 'vitest';
import {
  TAU,
  angleDelta,
  bump,
  clamp,
  clamp01,
  damp,
  dampAngle,
  dist2,
  easeInOut,
  easeOut,
  formatClock,
  headingOf,
  hypot2,
  lerp,
  smoothstep,
  turnToward,
  wrapAngle,
} from '../src/core/math';

describe('clamping and blending', () => {
  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
    expect(clamp01(1.7)).toBe(1);
    expect(clamp01(-0.2)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
  });

  it('lerps', () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 1)).toBe(20);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
  });

  it('smoothsteps between its edges and is flat outside them', () => {
    expect(smoothstep(2, 4, 1)).toBe(0);
    expect(smoothstep(2, 4, 5)).toBe(1);
    expect(smoothstep(2, 4, 3)).toBeCloseTo(0.5, 9);
    let last = 0;
    for (let x = 2; x <= 4; x += 0.1) {
      const v = smoothstep(2, 4, x);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('damps the same distance whatever the frame rate', () => {
    const once = damp(0, 10, 3, 0.1);
    const twice = damp(damp(0, 10, 3, 0.05), 10, 3, 0.05);
    expect(twice).toBeCloseTo(once, 9);
    expect(once).toBeGreaterThan(0);
    expect(once).toBeLessThan(10);
    expect(damp(4, 10, 3, 0)).toBe(4);
  });
});

describe('angles', () => {
  it('wraps into [-PI, PI) without changing the direction', () => {
    for (const a of [-9, -Math.PI, -1, 0, 1, Math.PI, 4, 7, 100]) {
      const w = wrapAngle(a);
      expect(w).toBeGreaterThanOrEqual(-Math.PI);
      expect(w).toBeLessThan(Math.PI);
      expect(Math.sin(w)).toBeCloseTo(Math.sin(a), 9);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a), 9);
    }
  });

  it('finds the short way round', () => {
    expect(angleDelta(0.1, -0.1)).toBeCloseTo(-0.2, 9);
    expect(angleDelta(3.1, -3.1)).toBeCloseTo(TAU - 6.2, 9);
    expect(angleDelta(-3.1, 3.1)).toBeCloseTo(6.2 - TAU, 9);
    expect(Math.abs(angleDelta(0, 5))).toBeLessThanOrEqual(Math.PI);
  });

  it('turns by no more than the step, and lands exactly', () => {
    expect(turnToward(0, 1, 0.25)).toBeCloseTo(0.25, 9);
    expect(turnToward(0, -1, 0.25)).toBeCloseTo(-0.25, 9);
    expect(turnToward(0, 0.1, 0.25)).toBe(0.1);
    // across the seam at PI it still takes the short way
    expect(turnToward(3.1, -3.1, 0.05)).toBeCloseTo(3.15, 9);
  });

  it('damps an angle toward its target the short way', () => {
    const a = dampAngle(3.1, -3.1, 8, 0.1);
    expect(a).toBeGreaterThan(3.1);
    expect(a).toBeLessThan(3.1 + (TAU - 6.2));
  });

  it('gives a heading whose forward vector points along the offset', () => {
    // +Z is south and a heading of 0 faces it; +X is east
    expect(headingOf(0, 1)).toBeCloseTo(0, 9);
    expect(headingOf(1, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(headingOf(-1, 0)).toBeCloseTo(-Math.PI / 2, 9);
    expect(Math.abs(headingOf(0, -1))).toBeCloseTo(Math.PI, 9);
    for (const [dx, dz] of [
      [3, 4],
      [-2, 5],
      [-7, -1],
      [6, -6],
    ] as const) {
      const h = headingOf(dx, dz);
      const len = Math.hypot(dx, dz);
      expect(Math.sin(h)).toBeCloseTo(dx / len, 9);
      expect(Math.cos(h)).toBeCloseTo(dz / len, 9);
    }
  });
});

describe('distances', () => {
  it('measures on the ground plane', () => {
    expect(dist2(0, 0, 3, 4)).toBe(25);
    expect(hypot2(3, 4)).toBe(5);
    expect(dist2(2, 2, 2, 2)).toBe(0);
  });
});

describe('easing', () => {
  it('starts at 0 and ends at 1', () => {
    for (const f of [easeOut, easeInOut]) {
      expect(f(0)).toBeCloseTo(0, 9);
      expect(f(1)).toBeCloseTo(1, 9);
      expect(f(-4)).toBeCloseTo(0, 9);
      expect(f(4)).toBeCloseTo(1, 9);
      let last = 0;
      for (let t = 0; t <= 1; t += 0.05) {
        const v = f(t);
        expect(v).toBeGreaterThanOrEqual(last - 1e-12);
        last = v;
      }
    }
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 9);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
  });

  it('bumps up and back down', () => {
    expect(bump(0)).toBeCloseTo(0, 9);
    expect(bump(0.5)).toBeCloseTo(1, 9);
    expect(bump(1)).toBeCloseTo(0, 9);
  });
});

describe('formatClock', () => {
  it('prints minutes and two-digit seconds', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(5)).toBe('0:05');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(599.9)).toBe('9:59');
    expect(formatClock(3600)).toBe('60:00');
    expect(formatClock(-12)).toBe('0:00');
  });
});
