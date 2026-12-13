import { describe, expect, it } from 'vitest';
import {
  HEAD_MULTIPLIER,
  HELPLESS_MULTIPLIER,
  SHIELD_PIERCE_DRAW,
  accuracy,
  arrowDamage,
  falloff,
  isFrontal,
  resolveArrowHit,
} from '../src/combat/damage';
import { UNIT_STATS } from '../src/combat/roster';

describe('arrowDamage', () => {
  it('rewards a full draw about threefold', () => {
    expect(arrowDamage(0)).toBe(14);
    expect(arrowDamage(1)).toBe(44);
    expect(arrowDamage(0.5)).toBeCloseTo(21.5, 6);
    expect(arrowDamage(1) / arrowDamage(0)).toBeGreaterThan(3);
  });

  it('is clamped and never falls as the draw grows', () => {
    expect(arrowDamage(-1)).toBe(14);
    expect(arrowDamage(4)).toBe(44);
    let last = 0;
    for (let d = 0; d <= 1.0001; d += 0.05) {
      const v = arrowDamage(d);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('lets a full draw fell a foot soldier in one arrow, and never a rider', () => {
    expect(arrowDamage(1)).toBeGreaterThanOrEqual(UNIT_STATS.sword.hp);
    expect(arrowDamage(1)).toBeGreaterThanOrEqual(UNIT_STATS.spear.hp);
    expect(arrowDamage(1)).toBeGreaterThanOrEqual(UNIT_STATS.archer.hp);
    expect(arrowDamage(1)).toBeLessThan(UNIT_STATS.rider.hp);
    expect(arrowDamage(0.3)).toBeLessThan(UNIT_STATS.archer.hp);
  });
});

describe('resolveArrowHit', () => {
  const base = { base: 40, draw: 1, head: false, shield: false, frontal: true, helpless: false };

  it('passes a plain hit through unchanged', () => {
    expect(resolveArrowHit(base)).toEqual({ damage: 40, blocked: false, critical: false });
  });

  it('doubles up on the head', () => {
    const r = resolveArrowHit({ ...base, head: true });
    expect(r.damage).toBeCloseTo(40 * HEAD_MULTIPLIER, 6);
    expect(r.critical).toBe(true);
  });

  it('lets a shield turn a weak arrow from the front only', () => {
    const weak = SHIELD_PIERCE_DRAW - 0.05;
    expect(resolveArrowHit({ ...base, shield: true, draw: weak }).blocked).toBe(true);
    expect(resolveArrowHit({ ...base, shield: true, draw: weak }).damage).toBe(0);
    expect(resolveArrowHit({ ...base, shield: true, draw: weak, frontal: false }).blocked).toBe(false);
    expect(resolveArrowHit({ ...base, shield: true, draw: SHIELD_PIERCE_DRAW }).blocked).toBe(false);
    expect(resolveArrowHit({ ...base, shield: true, draw: weak, helpless: true }).blocked).toBe(false);
  });

  it('punishes the helpless', () => {
    expect(resolveArrowHit({ ...base, helpless: true }).damage).toBeCloseTo(40 * HELPLESS_MULTIPLIER, 6);
    expect(resolveArrowHit({ ...base, helpless: true, head: true }).damage).toBeCloseTo(
      40 * HELPLESS_MULTIPLIER * HEAD_MULTIPLIER,
      6,
    );
  });
});

describe('falloff', () => {
  it('is whole at the centre and nothing at the rim', () => {
    expect(falloff(0, 7)).toBe(1);
    expect(falloff(7, 7)).toBe(0);
    expect(falloff(9, 7)).toBe(0);
    expect(falloff(1, 0)).toBe(0);
  });

  it('eases out, so most of the circle still hurts', () => {
    expect(falloff(3.5, 7)).toBeCloseTo(0.75, 6);
    let last = 1;
    for (let d = 0.5; d < 7; d += 0.5) {
      const v = falloff(d, 7);
      expect(v).toBeLessThanOrEqual(last);
      last = v;
    }
  });
});

describe('accuracy', () => {
  it('is a share between 0 and 1', () => {
    expect(accuracy(0, 0)).toBe(0);
    expect(accuracy(5, 10)).toBe(0.5);
    expect(accuracy(12, 10)).toBe(1);
    expect(accuracy(-1, 10)).toBe(0);
  });
});

describe('isFrontal', () => {
  it('knows the front of a man from his back', () => {
    // yaw 0 faces south (+Z)
    expect(isFrontal(0, 0, 1)).toBe(true);
    expect(isFrontal(0, 0, -1)).toBe(false);
    expect(isFrontal(0, 1, 0)).toBe(false);
    expect(isFrontal(Math.PI / 2, 1, 0)).toBe(true);
    expect(isFrontal(1.3, 0, 0)).toBe(true);
  });
});
