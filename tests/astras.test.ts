import { describe, expect, it } from 'vitest';
import {
  ASTRAS,
  ASTRA_BY_ID,
  TEJAS_MAX,
  TEJAS_PER_KILL,
  TEJAS_REGEN_PER_SECOND,
  astrasForChapter,
  canAfford,
} from '../src/combat/astras';
import { CHAPTER_COUNT } from '../src/core/save';

const DEVANAGARI = /[ऀ-ॿ]/;

describe('the astras', () => {
  it('are five, each named once', () => {
    expect(ASTRAS).toHaveLength(5);
    expect(new Set(ASTRAS.map((a) => a.id)).size).toBe(5);
    for (const a of ASTRAS) expect(ASTRA_BY_ID[a.id]).toBe(a);
  });

  it('carry a Sanskrit name, an effect and a source in the epic', () => {
    for (const a of ASTRAS) {
      expect(a.deva).toMatch(DEVANAGARI);
      expect(a.name.endsWith('āstra')).toBe(true);
      expect(a.effect.length).toBeGreaterThan(20);
      expect(a.source).toMatch(/Parva/);
      expect(a.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('can always be afforded from a full store of tejas, and never for nothing', () => {
    for (const a of ASTRAS) {
      expect(a.cost).toBeGreaterThan(0);
      expect(a.cost).toBeLessThanOrEqual(TEJAS_MAX);
      expect(a.radius).toBeGreaterThan(0);
    }
  });

  it('open up chapter by chapter and never close again', () => {
    expect(astrasForChapter(0).map((a) => a.id)).toEqual(['agneya']);
    let last = 0;
    for (let c = 0; c < CHAPTER_COUNT; c++) {
      const n = astrasForChapter(c).length;
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
    expect(astrasForChapter(CHAPTER_COUNT - 1)).toHaveLength(ASTRAS.length);
    for (const a of ASTRAS) expect(a.unlock).toBeLessThan(CHAPTER_COUNT);
  });

  it('are paid for in tejas', () => {
    expect(canAfford(30, 'agneya')).toBe(true);
    expect(canAfford(29.9, 'agneya')).toBe(false);
    expect(canAfford(TEJAS_MAX, 'aindra')).toBe(true);
    expect(canAfford(0, 'vayavya')).toBe(false);
  });

  it('come back at a pace that makes them a choice', () => {
    // the dearest astra takes well over ten seconds of waiting, but not minutes
    const dearest = Math.max(...ASTRAS.map((a) => a.cost));
    const wait = dearest / TEJAS_REGEN_PER_SECOND;
    expect(wait).toBeGreaterThan(10);
    expect(wait).toBeLessThan(60);
    expect(TEJAS_PER_KILL).toBeGreaterThan(0);
  });
});
