import { describe, expect, it } from 'vitest';
import { ClipPose, PART_COUNT, applyClip, clip, lowerBody, mask, sampleClip, sampleCycle, useClips } from '../src/art/clips';
import { P, Pose, makeMatrices, solveSkeleton } from '../src/art/skeleton';

import indexText from '../public/models/clips.json?raw';

// the tests run under Node; its file reader is reached by name so the browser-typed build need not know it
const fsName: string = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync(path: string): Uint8Array };
const index = JSON.parse(indexText);
const raw = fs.readFileSync('public/models/clips.bin');
const frames = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));

describe('motion-capture clips', () => {
  it('load the shipped clips, every one the game asks for', () => {
    expect(useClips(index, frames)).toBe(true);
    for (const name of ['bowIdle', 'walk', 'walkLeft', 'walkBack', 'walkRight', 'sprint', 'die', 'kneel']) {
      expect(clip(name), name).not.toBeNull();
    }
  });

  it('refuse data that does not match its index', () => {
    expect(() => useClips(index, frames.subarray(0, frames.length - 55))).toThrow();
    expect(() => useClips({ ...index, parts: [...index.parts].reverse() }, frames)).toThrow();
    useClips(index, frames);
  });

  it('give unit rotations, loop the cycles and hold the end of the fall', () => {
    const out = new ClipPose();
    const walk = clip('walk')!;
    for (const t of [0, 0.37, walk.duration * 0.999, walk.duration * 3.2]) {
      sampleClip(walk, t, out);
      for (const q of out.q) expect(Math.abs(q.length() - 1)).toBeLessThan(1e-3);
    }
    const a = sampleCycle(walk, 0.25, new ClipPose());
    const b = sampleCycle(walk, 1.25, new ClipPose());
    for (let i = 0; i < PART_COUNT; i++) expect(a.q[i]!.angleTo(b.q[i]!)).toBeLessThan(1e-6);
    const die = clip('die')!;
    const end = sampleClip(die, die.duration, new ClipPose());
    const later = sampleClip(die, die.duration + 5, new ClipPose());
    for (let i = 0; i < PART_COUNT; i++) expect(end.q[i]!.angleTo(later.q[i]!)).toBeLessThan(1e-6);
    // the fall ends with the hips near the ground
    expect(end.hips.y).toBeLessThan(-0.6);
  });

  it('leave the parts it is not asked to move exactly as coded', () => {
    const m = makeMatrices();
    const before = makeMatrices();
    const pose = new Pose();
    pose.lFlex = 0.8;
    pose.rElbow = 1.1;
    solveSkeleton(pose, 3, 1, -2, 0.7, 1.06, m);
    solveSkeleton(pose, 3, 1, -2, 0.7, 1.06, before);
    const w = lowerBody(1, 0, mask(0));
    applyClip(m, sampleClip(clip('sprint')!, 0.2, new ClipPose()), w, 3, 1, -2, 0.7, 1.06);
    for (const i of [P.Torso, P.Head, P.UArmL, P.LArmL, P.UArmR, P.LArmR]) {
      const ea = m[i]!.elements;
      const eb = before[i]!.elements;
      // same turn
      for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) expect(ea[k]!).toBeCloseTo(eb[k]!, 5);
    }
    // the legs did move
    const legA = m[P.ThighL]!.elements;
    const legB = before[P.ThighL]!.elements;
    expect(Math.abs(legA[5]! - legB[5]!) + Math.abs(legA[6]! - legB[6]!) + Math.abs(legA[4]! - legB[4]!)).toBeGreaterThan(0.01);
  });

  it('keep the bones their game lengths', () => {
    const m = makeMatrices();
    solveSkeleton(new Pose(), 0, 0, 0, 0, 1, m);
    applyClip(m, sampleClip(clip('walk')!, 0.5, new ClipPose()), mask(1), 0, 0, 0, 0, 1);
    const at = (i: number) => {
      const e = m[i]!.elements;
      return [e[12]!, e[13]!, e[14]!];
    };
    const d = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    expect(d(at(P.ThighL), at(P.ShinL))).toBeCloseTo(0.47, 5);
    expect(d(at(P.UArmR), at(P.LArmR))).toBeCloseTo(0.29, 5);
  });
});
