import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/campaign/chapters';
import { CHAPTER_META } from '../src/campaign/meta';
import { CHAPTER_COUNT } from '../src/core/save';

describe('the campaign scripts', () => {
  it('provide a script for every chapter the menus list', () => {
    expect(CHAPTERS).toHaveLength(CHAPTER_COUNT);
    expect(CHAPTERS).toHaveLength(CHAPTER_META.length);
  });

  it('break each chapter into named stages, each a checkpoint', () => {
    const names: string[] = [];
    for (const c of CHAPTERS) {
      expect(c.stages.length).toBeGreaterThanOrEqual(2);
      // the save file keeps a stage index of at most 16
      expect(c.stages.length).toBeLessThanOrEqual(16);
      for (const st of c.stages) {
        expect(st.name.length).toBeGreaterThan(4);
        expect(typeof st.run).toBe('function');
        names.push(st.name);
      }
    }
    expect(new Set(names).size).toBe(names.length);
    expect(names).toHaveLength(11);
  });
});
