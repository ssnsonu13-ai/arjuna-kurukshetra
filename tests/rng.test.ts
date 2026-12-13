import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';

describe('Rng', () => {
  it('replays the same stream from the same seed', () => {
    const a = new Rng(1234);
    const b = new Rng(1234);
    for (let i = 0; i < 200; i++) expect(a.next()).toBe(b.next());
  });

  it('gives different streams from different seeds', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    let same = 0;
    for (let i = 0; i < 100; i++) if (a.next() === b.next()) same++;
    expect(same).toBeLessThan(3);
  });

  it('still works from a seed of zero', () => {
    const r = new Rng(0);
    const seen = new Set<number>();
    for (let i = 0; i < 50; i++) seen.add(r.next());
    expect(seen.size).toBeGreaterThan(45);
  });

  it('stays in [0, 1) and is roughly even', () => {
    const r = new Rng(99);
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / n).toBeGreaterThan(0.48);
    expect(sum / n).toBeLessThan(0.52);
  });

  it('draws integers from both ends of an inclusive range', () => {
    const r = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const v = r.int(3, 6);
      expect(Number.isInteger(v)).toBe(true);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
    expect(r.int(5, 5)).toBe(5);
  });

  it('keeps ranges and spreads inside their bounds', () => {
    const r = new Rng(42);
    for (let i = 0; i < 500; i++) {
      const a = r.range(-2, 9);
      expect(a).toBeGreaterThanOrEqual(-2);
      expect(a).toBeLessThan(9);
      const s = r.spread(1.5);
      expect(Math.abs(s)).toBeLessThanOrEqual(1.5);
    }
  });

  it('weighs a chance', () => {
    const r = new Rng(5);
    for (let i = 0; i < 50; i++) {
      expect(r.chance(0)).toBe(false);
      expect(r.chance(1)).toBe(true);
    }
    let yes = 0;
    for (let i = 0; i < 4000; i++) if (r.chance(0.25)) yes++;
    expect(yes / 4000).toBeGreaterThan(0.21);
    expect(yes / 4000).toBeLessThan(0.29);
  });

  it('picks from a list and refuses an empty one', () => {
    const r = new Rng(11);
    const items = ['sword', 'spear', 'archer'] as const;
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(r.pick(items));
    expect(seen.size).toBe(3);
    expect(() => r.pick([])).toThrow(/empty/);
  });
});
