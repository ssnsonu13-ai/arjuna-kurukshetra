/**
 * The list of paintings (paintings/paintings.json) and the files made from it. scripts/build_paintings.py
 * makes the files and, with --check, reads their sizes; these tests keep the list itself honest and
 * make sure every file it promises is in the repository, and nothing else.
 */
import { describe, expect, it } from 'vitest';
import list from '../paintings/paintings.json?raw';

interface Painting {
  id: string;
  title: string;
  kind: 'portrait' | 'opening' | 'chapter';
  master: string;
  sha256: string;
  source: number[];
  crop: { x: number; y: number; w: number; h: number };
  widths: number[];
  quality: number;
  alt: string;
  face?: { x: number; y: number; size: number; widths: number[]; quality: number };
}

const paintings = (JSON.parse(list) as { paintings: Painting[] }).paintings;
const files = new Set(
  Object.keys(import.meta.glob('../paintings/web/*', { query: '?url', import: 'default' })).map((p) => p.split('/').pop()),
);

/** The shape each kind of painting is cropped to, as width over height. */
const SHAPE: Record<string, number[]> = {
  portrait: [3, 4],
  chapter: [16, 9],
  opening: [16, 9, 9, 16],
};

describe('the paintings', () => {
  it('are the fourteen of the brief: seven portraits, two openings, five chapters in order', () => {
    expect(paintings.map((p) => p.id)).toEqual([
      'arjuna',
      'krishna',
      'bhishma',
      'bhagadatta',
      'jayadratha',
      'karna',
      'drona',
      'hero-wide',
      'hero-tall',
      'ch1',
      'ch2',
      'ch3',
      'ch4',
      'ch5',
    ]);
    expect(paintings.filter((p) => p.kind === 'portrait')).toHaveLength(7);
    expect(paintings.filter((p) => p.kind === 'opening')).toHaveLength(2);
    expect(paintings.filter((p) => p.kind === 'chapter')).toHaveLength(5);
  });

  for (const p of paintings) {
    describe(p.id, () => {
      it('names its original by a checksum, and is cut from inside it', () => {
        expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(p.master).toBe(`${p.id}.png`);
        const [sw, sh] = p.source as [number, number];
        expect(p.crop.x).toBeGreaterThanOrEqual(0);
        expect(p.crop.y).toBeGreaterThanOrEqual(0);
        expect(p.crop.x + p.crop.w).toBeLessThanOrEqual(sw);
        expect(p.crop.y + p.crop.h).toBeLessThanOrEqual(sh);
      });

      it('is cut to the shape its use needs', () => {
        const shape = SHAPE[p.kind]!;
        const fits = [];
        for (let i = 0; i < shape.length; i += 2) fits.push(p.crop.w * shape[i + 1]! === p.crop.h * shape[i]!);
        expect(fits.some(Boolean)).toBe(true);
      });

      it('comes in widths that rise, none wider than the cut picture', () => {
        // three for a painting shown large, and a fourth and smallest for a chapter's thumbnail in the game
        expect(p.widths).toHaveLength(p.kind === 'chapter' ? 4 : 3);
        expect([...p.widths].sort((a, b) => a - b)).toEqual(p.widths);
        expect(p.widths[p.widths.length - 1]).toBeLessThanOrEqual(p.crop.w);
        for (const w of p.widths) expect(files.has(`${p.id}-${w}.webp`)).toBe(true);
      });

      it('says in a short sentence what it shows', () => {
        expect(p.alt.length).toBeGreaterThan(20);
        expect(p.alt.length).toBeLessThanOrEqual(125);
        expect(p.alt).toMatch(/\.$/);
      });

      if (p.kind === 'portrait') {
        it('has a face: a square inside the cut picture, in two sizes', () => {
          const f = p.face!;
          expect(f).toBeDefined();
          expect(f.x).toBeGreaterThanOrEqual(0);
          expect(f.y).toBeGreaterThanOrEqual(0);
          expect(f.x + f.size).toBeLessThanOrEqual(p.crop.w);
          expect(f.y + f.size).toBeLessThanOrEqual(p.crop.h);
          for (const w of f.widths) {
            expect(w).toBeLessThanOrEqual(f.size);
            expect(files.has(`${p.id}-face-${w}.webp`)).toBe(true);
          }
        });
      } else {
        it('has no face', () => expect(p.face).toBeUndefined());
      }
    });
  }

  it('leave nothing else in paintings/web', () => {
    const named = new Set(
      paintings.flatMap((p) => [
        ...p.widths.map((w) => `${p.id}-${w}.webp`),
        ...(p.face?.widths ?? []).map((w) => `${p.id}-face-${w}.webp`),
      ]),
    );
    expect([...files].filter((f) => !named.has(f!))).toEqual([]);
  });
});
