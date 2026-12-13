/** Scenery: tents, trees, practice targets and the litter of a battlefield. */
import { Euler, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../core/rng';
import { ball, box, cone, cyl, merge, shadeByHeight } from './geo';
import { PAL } from './palette';
import { PAINT } from './rig';
import { arrowGeometry } from './weapons';

/** A soldier's tent: a low drum wall under a conical roof. */
export function tentGeometry(canvas: number, trim: number, radius = 2.5, height = 3.3): BufferGeometry {
  const wall = height * 0.36;
  return shadeByHeight(
    merge([
      cyl(radius, radius * 1.04, wall, canvas, { t: [0, wall / 2, 0] }, 9, true),
      cone(radius * 1.12, height - wall, canvas, { t: [0, wall + (height - wall) / 2, 0] }, 9),
      cyl(radius * 1.05, radius * 1.05, 0.09, trim, { t: [0, wall, 0] }, 9),
      cyl(0.05, 0.05, 0.7, PAL.woodDark, { t: [0, height + 0.3, 0] }, 5),
      box(0.03, 0.28, 0.6, trim, { t: [0, height + 0.5, -0.3] }),
      // door flap
      box(0.9, wall * 0.92, 0.05, 0x3a2a22, { t: [0, wall * 0.46, radius * 1.01] }),
    ]),
    0.78,
    1,
  );
}

/** A commander's pavilion: square, with a stepped roof and gilded finial. */
export function pavilionGeometry(canvas: number, trim: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  parts.push(box(7.2, 2.3, 6.2, canvas, { t: [0, 1.15, 0] }));
  parts.push(box(7.5, 0.14, 6.5, trim, { t: [0, 2.3, 0] }));
  parts.push(cone(5.4, 2.1, canvas, { t: [0, 3.4, 0], r: [0, Math.PI / 4, 0], s: [1, 1, 0.86] }, 4));
  parts.push(cone(2.2, 1.3, trim, { t: [0, 4.6, 0], r: [0, Math.PI / 4, 0] }, 4));
  parts.push(ball(0.22, PAL.gold, { t: [0, 5.4, 0] }, 1));
  parts.push(box(1.7, 1.9, 0.08, 0x3a2a22, { t: [0, 0.95, 3.12] }));
  for (const [x, z] of [
    [3.7, 3.2],
    [-3.7, 3.2],
    [3.7, -3.2],
    [-3.7, -3.2],
  ] as const) {
    parts.push(cyl(0.09, 0.09, 2.5, PAL.woodDark, { t: [x, 1.25, z] }, 5));
    parts.push(ball(0.13, PAL.gold, { t: [x, 2.56, z] }, 0));
  }
  return shadeByHeight(merge(parts), 0.8, 1);
}

/** A broad shade tree of the plains. */
export function treeGeometry(rng: Rng): BufferGeometry {
  const h = rng.range(3.2, 5.2);
  const parts: BufferGeometry[] = [cyl(0.24, 0.42, h, 0x5a4330, { t: [0, h / 2, 0] }, 6)];
  const greens = [0x5f6b3a, 0x6f7a44, 0x556236, 0x7a8048];
  const blobs = rng.int(3, 5);
  for (let i = 0; i < blobs; i++) {
    const r = rng.range(1.5, 2.6);
    parts.push(
      ball(r, rng.pick(greens), {
        t: [rng.spread(1.6), h + rng.range(-0.2, 1.4), rng.spread(1.6)],
        s: [1, rng.range(0.6, 0.85), 1],
      }),
    );
  }
  return shadeByHeight(merge(parts), 0.62, 1.05);
}

/** A palmyra palm: the tree on Bhishma's banner. */
export function palmGeometry(rng: Rng): BufferGeometry {
  const h = rng.range(7, 11);
  const lean = rng.spread(0.07);
  const parts: BufferGeometry[] = [cyl(0.16, 0.26, h, 0x4f4032, { t: [lean * h * 0.5, h / 2, 0], r: [0, 0, -lean] }, 6)];
  const top: [number, number, number] = [lean * h, h, 0];
  const fronds = 9;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rng.spread(0.2);
    const droop = rng.range(0.25, 0.75);
    // a flat blade that leaves the crown at bearing `a` and droops toward its tip
    const frond = cone(0.75, 2.2, i % 2 ? 0x566a34 : 0x65783c, { t: [0, 1.1, 0] });
    frond.scale(1, 1, 0.16);
    frond.rotateX(Math.PI / 2 + droop);
    frond.rotateY(a);
    frond.translate(top[0], top[1] + 0.2, top[2]);
    parts.push(frond);
  }
  parts.push(ball(0.42, 0x4a5a30, { t: top }, 0));
  return merge(parts);
}

/** A straw man on a stake, with a painted roundel on the chest. */
export function strawTargetGeometry(): BufferGeometry {
  return merge([
    cyl(0.06, 0.07, 1.9, PAL.woodDark, { t: [0, 0.95, 0] }, 5),
    cyl(0.3, 0.26, 0.85, PAL.straw, { t: [0, 1.2, 0] }, 8),
    ball(0.2, PAL.straw, { t: [0, 1.82, 0] }, 1),
    box(1.1, 0.09, 0.09, PAL.woodDark, { t: [0, 1.5, 0] }),
    cyl(0.2, 0.2, 0.03, 0xf2ede0, { t: [0, 1.25, 0.29], r: [Math.PI / 2, 0, 0] }, 10),
    cyl(0.1, 0.1, 0.035, PAL.crimson, { t: [0, 1.25, 0.3], r: [Math.PI / 2, 0, 0] }, 10),
  ]);
}

/** A training post wrapped in rope, for practising blows. */
export function postGeometry(): BufferGeometry {
  return merge([
    cyl(0.16, 0.19, 1.9, PAL.wood, { t: [0, 0.95, 0] }, 7),
    cyl(0.18, 0.18, 0.5, PAL.rope, { t: [0, 1.25, 0] }, 7),
    cyl(0.2, 0.2, 0.06, PAL.woodDark, { t: [0, 1.93, 0] }, 7),
  ]);
}

/** The tall mast for Drona's lesson; the wooden bird is a separate mesh. */
export function mastGeometry(height: number): BufferGeometry {
  return merge([
    cyl(0.07, 0.12, height, PAL.woodDark, { t: [0, height / 2, 0] }, 6),
    box(0.9, 0.06, 0.06, PAL.woodDark, { t: [0, height - 0.05, 0] }),
  ]);
}

/** The wooden bird. Its eye is the mark. Faces +Z; origin at its feet. */
export function birdGeometry(): BufferGeometry {
  return merge([
    ball(0.2, 0x7a5a36, { t: [0, 0.22, 0], s: [0.8, 0.9, 1.5] }, 1),
    ball(0.11, 0x8a6840, { t: [0, 0.42, 0.24] }, 1),
    cone(0.035, 0.12, PAL.gold, { t: [0, 0.41, 0.38], r: [Math.PI / 2, 0, 0] }, 4),
    box(0.02, 0.16, 0.34, 0x5a4026, { t: [0, 0.2, -0.36], r: [0.35, 0, 0] }),
    ball(0.03, 0xfff2b0, { t: [0.085, 0.45, 0.28] }, 0),
    ball(0.03, 0xfff2b0, { t: [-0.085, 0.45, 0.28] }, 0),
  ]);
}

/** A ring of stones and charred logs; the flames are particles. */
export function hearthGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(ball(0.16, 0x6a6460, { t: [Math.sin(a) * 0.55, 0.08, Math.cos(a) * 0.55], s: [1, 0.7, 1] }, 0));
  }
  parts.push(cyl(0.06, 0.06, 0.8, 0x2a2420, { t: [0, 0.1, 0], r: [0, 0.4, Math.PI / 2] }, 5));
  parts.push(cyl(0.06, 0.06, 0.8, 0x2a2420, { t: [0, 0.14, 0], r: [0, -0.9, Math.PI / 2] }, 5));
  return merge(parts);
}

/** Pole of a standard; its flag is a textured mesh added by the caller. */
export function standardPoleGeometry(height: number): BufferGeometry {
  return merge([
    cyl(0.05, 0.075, height, PAL.woodDark, { t: [0, height / 2, 0] }, 6),
    ball(0.11, PAL.gold, { t: [0, height + 0.06, 0] }, 1),
    cone(0.06, 0.24, PAL.gold, { t: [0, height + 0.26, 0] }, 5),
    cyl(0.2, 0.26, 0.24, 0x6a6460, { t: [0, 0.12, 0] }, 7),
  ]);
}

/** A handful of spent arrows standing in the earth. */
export function arrowLitterGeometry(rng: Rng, count: number, scale = 1.6, spread = 1.6): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const base = arrowGeometry();
  for (let i = 0; i < count; i++) {
    const g = base.clone();
    // point the head into the ground at a slant
    g.rotateX(Math.PI / 2 + rng.range(-0.5, 0.5));
    g.rotateY(rng.range(0, Math.PI * 2));
    g.scale(scale, scale, scale);
    g.translate(rng.spread(spread), (1.25 + rng.range(-0.15, 0.1)) * (scale / 1.6), rng.spread(spread));
    parts.push(g);
  }
  base.dispose();
  return merge(parts);
}

/** Dropped shields and broken spears. */
export function debrisGeometry(rng: Rng, armor: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    parts.push(
      cyl(0.31, 0.31, 0.04, armor, {
        t: [rng.spread(1.8), 0.06 + rng.range(0, 0.12), rng.spread(1.8)],
        r: [rng.spread(0.35), 0, rng.spread(0.35)],
      }, 8),
    );
  }
  for (let i = 0; i < 3; i++) {
    parts.push(
      cyl(0.018, 0.018, rng.range(0.8, 1.9), PAL.wood, {
        t: [rng.spread(2), 0.05, rng.spread(2)],
        r: [0, rng.range(0, 3), Math.PI / 2 + rng.spread(0.12)],
      }, 4),
    );
  }
  return merge(parts);
}

const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _s = new Vector3();

/** Collects painted geometries into one mesh so scenery costs one draw call. */
export class SceneryBatch {
  private readonly parts: BufferGeometry[] = [];

  /** Add a copy of `geo` placed in the world. The caller keeps ownership of `geo`. */
  add(geo: BufferGeometry, x: number, y: number, z: number, yaw = 0, scale = 1, tiltX = 0, tiltZ = 0): void {
    const g = geo.clone();
    _p.set(x, y, z);
    _e.set(tiltX, yaw, tiltZ, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(scale, scale, scale);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    this.parts.push(g);
  }

  /** Add a geometry that is used once: it is consumed instead of cloned. */
  take(geo: BufferGeometry, x: number, y: number, z: number, yaw = 0, scale = 1, tiltX = 0, tiltZ = 0): void {
    _p.set(x, y, z);
    _e.set(tiltX, yaw, tiltZ, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(scale, scale, scale);
    _m.compose(_p, _q, _s);
    geo.applyMatrix4(_m);
    this.parts.push(geo);
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  build(name: string, shadows: boolean): Mesh {
    const mesh = new Mesh(merge(this.parts), PAINT);
    this.parts.length = 0;
    mesh.name = name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    return mesh;
  }
}
