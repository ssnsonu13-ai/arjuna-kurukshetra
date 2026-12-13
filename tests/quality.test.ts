import { describe, expect, it } from 'vitest';
import { pixelRatioFor, resolveQuality } from '../src/core/quality';

const phone = { coarsePointer: true, cores: 8, memory: 4 };
const tablet = { coarsePointer: true, cores: 8, memory: 8 };
const laptop = { coarsePointer: false, cores: 4, memory: 8 };
const desktop = { coarsePointer: false, cores: 12, memory: 16 };

describe('resolveQuality', () => {
  it('obeys an explicit setting on any device', () => {
    for (const hints of [phone, tablet, laptop, desktop]) {
      expect(resolveQuality('low', hints).level).toBe('low');
      expect(resolveQuality('medium', hints).level).toBe('medium');
      expect(resolveQuality('high', hints).level).toBe('high');
    }
  });

  it('guesses from the device when left on auto', () => {
    expect(resolveQuality('auto', phone).level).toBe('low');
    expect(resolveQuality('auto', tablet).level).toBe('medium');
    expect(resolveQuality('auto', laptop).level).toBe('medium');
    expect(resolveQuality('auto', desktop).level).toBe('high');
    expect(resolveQuality('auto', { coarsePointer: false, cores: 8, memory: 4 }).level).toBe('medium');
    // browsers that do not report memory say 0: do not punish them for it
    expect(resolveQuality('auto', { coarsePointer: false, cores: 8, memory: 0 }).level).toBe('high');
  });

  it('asks more of the machine at every step up', () => {
    const lo = resolveQuality('low', desktop);
    const mid = resolveQuality('medium', desktop);
    const hi = resolveQuality('high', desktop);
    for (const key of ['pixelBudget', 'groundSegments', 'hostSize', 'unitCap', 'particleCap'] as const) {
      expect(lo[key]).toBeLessThan(mid[key]);
      expect(mid[key]).toBeLessThan(hi[key]);
    }
    expect(lo.shadows).toBe(false);
    expect(lo.shadowSize).toBe(0);
    expect(hi.shadows).toBe(true);
  });
});

describe('pixelRatioFor', () => {
  it('never renders more pixels than the budget allows', () => {
    for (const [w, h, dpr] of [
      [1920, 1080, 1],
      [2560, 1440, 2],
      [390, 844, 3],
      [3840, 2160, 2],
    ] as const) {
      for (const budget of [1_150_000, 2_100_000, 3_200_000]) {
        const r = pixelRatioFor(w, h, dpr, budget);
        expect(r).toBeLessThanOrEqual(dpr);
        expect(r).toBeGreaterThanOrEqual(0.5);
        if (r > 0.5) expect(w * h * r * r).toBeLessThanOrEqual(budget * 1.000001);
      }
    }
  });

  it('uses the full device ratio when there is room', () => {
    expect(pixelRatioFor(390, 844, 2, 3_200_000)).toBe(2);
    expect(pixelRatioFor(800, 600, 1, 1_150_000)).toBe(1);
  });

  it('does not fall below half resolution, and survives a zero-sized canvas', () => {
    expect(pixelRatioFor(7680, 4320, 2, 1_150_000)).toBe(0.5);
    expect(pixelRatioFor(0, 0, 2, 1_150_000)).toBe(2);
  });
});
