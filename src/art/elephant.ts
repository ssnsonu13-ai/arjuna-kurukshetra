/**
 * War elephants. Unlike soldiers and horses there are only ever a few on the
 * field at once, so each is an ordinary scene-graph hierarchy: a body, a head
 * with ears and a trunk of several joints, four legs that bend at the knee,
 * and a tail.
 *
 * Every part is sculpted (sculpt.ts) in the frame of its own joint: the domed
 * head and arched back of the Indian elephant, creased hide, tusks banded in
 * gold, a caparison over the back and a railed howdah on top of it.
 *
 * Local frame: origin on the ground under the middle of the body, +Z forward.
 */
import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, Object3D } from 'three';
import { sculptCoarseness } from './body';
import { ball as gBall, box, cyl, merge } from './geo';
import { PAL } from './palette';
import { HERO } from './rig';
import { Sculpture, mirrored, type Detail, type Sculpted } from './sculpt';

const LEG_UPPER = 0.92;
const LEG_LOWER = 0.83;
const LEG = LEG_UPPER + LEG_LOWER;
const TRUNK_JOINTS = 6;
const TRUNK_STEP = 0.36;

/** Skeleton root for whoever rides in the howdah. */
export const ELEPHANT_RIDER = { x: 0, y: 3.32, z: -0.25 } as const;
/** Centre and radius of the head, the weak point (the frontal globes). */
export const ELEPHANT_HEAD = { y: 2.95, z: 2.15, r: 0.85 } as const;
export const ELEPHANT_RADIUS = 1.55;
export const ELEPHANT_HEIGHT = 3.3;

export interface ElephantModel {
  group: Group;
  body: Object3D;
  head: Object3D;
  trunk: Object3D[];
  ears: Object3D[];
  /** The four legs, from the shoulder or the hip. */
  legs: Object3D[];
  /** The lower half of each leg, hung from the knee. */
  knees: Object3D[];
  tail: Object3D;
}

// --- regions of the clay, and what each is painted with ---

const HIDE = 0;
const CLOTH = 1;
const TRIM = 2;
const IVORY = 3;
const EYE = 4;
const NAIL = 5;
const HAIR = 6;
const PINK = 7;
const GEM = 8;
const ROPE = 9;

const HIDE_COLOR = 0x6d6661;
const SHINE = [0.05, 0.03, 1, 0.5, 0.5, 0.25, 0, 0.1, 1, 0.02];

const _c = new Color();
const _d = new Color();

/** A soft blotch pattern, 0..1, so that a hide is not one flat grey. */
function mottle(x: number, y: number, z: number): number {
  return 0.5 + 0.25 * Math.sin(x * 5.1 + 1.7 * Math.sin(z * 3.3)) * Math.cos(y * 4.3 - z * 2.1) + 0.25 * Math.sin(z * 7.9 + y * 6.1 + x * 3.7);
}

interface Tone {
  /** 0..1 of road dust on the hide at a height, in the part's own frame. */
  dust?: (y: number) => number;
  /** The hem of the caparison, so that the cloth can carry a pattern. */
  pattern?: boolean;
}

function painted(m: Sculpted, cloth: number, trim: number, tone: Tone = {}): BufferGeometry {
  const col = new Float32Array(m.count * 3);
  const shine = new Float32Array(m.count);
  for (let v = 0; v < m.count; v++) {
    const x = m.position[v * 3]!;
    const y = m.position[v * 3 + 1]!;
    const z = m.position[v * 3 + 2]!;
    const region = m.region[v]!;
    // hollows of the creases darker, ridges lighter
    let k = Math.max(0.66, Math.min(1.16, 1 - m.relief[v]! * 26));
    switch (region) {
      case CLOTH: {
        _c.set(cloth);
        if (tone.pattern) {
          // a darker border inside the trim, and a line of the trim's colour above the hem
          if (y > 2.06 && y < 2.15) _c.lerp(_d.set(trim), 0.9);
          else if (y < 2.06) _c.multiplyScalar(0.7);
          else if (Math.abs(z + 0.15) > 0.72) _c.multiplyScalar(0.78);
        }
        break;
      }
      case TRIM:
        _c.set(trim);
        break;
      case IVORY:
        _c.set(0xefe6cf);
        break;
      case EYE:
        _c.set(0x120d0a);
        k = 1;
        break;
      case NAIL:
        _c.set(0xcfc3a8);
        break;
      case HAIR:
        _c.set(0x231e1b);
        break;
      case PINK:
        _c.set(HIDE_COLOR).lerp(_d.set(0xc59a8c), 0.5 + 0.3 * mottle(x * 4, y * 4, z * 4));
        break;
      case GEM:
        _c.set(0xd32f45);
        k = 1;
        break;
      case ROPE:
        _c.set(PAL.rope);
        break;
      default: {
        _c.set(HIDE_COLOR);
        const n = mottle(x, y, z);
        _c.multiplyScalar(0.9 + 0.16 * n);
        // a little warmth where the skin is thin
        _c.lerp(_d.set(0x8a7466), 0.22 * (1 - n));
        const dust = tone.dust?.(y) ?? 0;
        if (dust > 0) _c.lerp(_d.set(0xa58f68), dust);
      }
    }
    col[v * 3] = _c.r * k;
    col[v * 3 + 1] = _c.g * k;
    col[v * 3 + 2] = _c.b * k;
    shine[v] = SHINE[region] ?? 0.1;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setAttribute('normal', new BufferAttribute(m.normal, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setAttribute('shine', new BufferAttribute(shine, 1));
  g.setIndex(new BufferAttribute(m.count > 65535 ? m.index : new Uint16Array(m.index), 1));
  g.computeBoundingSphere();
  return g;
}

// --- the clay ---

const one = (): Sculpture => new Sculpture([new Matrix4()]);

const hideCreases: Detail = (region, _b, x, y, z) => {
  if (region === CLOTH) return -0.018 + 0.006 * Math.sin(z * 13 + 1.4 * Math.sin(y * 4.2));
  if (region === TRIM) return -0.022;
  if (region === ROPE) return -0.02;
  if (region !== HIDE) return 0;
  return 0.0045 * Math.sin(y * 19 + 2.6 * Math.sin(z * 3.7 + x * 2) + x * 3) + 0.003 * Math.sin(z * 17 + y * 6 + 1.8 * Math.sin(x * 7));
};

function bodyClay(): Sculpture {
  const s = one();
  s.ball(0, HIDE, [0, 2.02, -0.05], [1.0, 0.95, 1.5], 0.1);
  s.ball(0, HIDE, [0, 2.3, 0.95], [0.86, 0.88, 0.72], 0.25);
  s.ball(0, HIDE, [0, 2.12, -1.15], [0.9, 0.92, 0.72], 0.25);
  // the back of the Indian elephant is arched, highest in the middle
  s.cone(0, HIDE, [0, 2.76, 0.75], 0.42, [0, 2.7, -1.0], 0.4, 0.3);
  s.cone(0, HIDE, [0, 2.35, 1.3], 0.72, [0, 2.55, 1.85], 0.6, 0.2);
  s.ball(0, HIDE, [0, 1.75, 1.25], [0.6, 0.55, 0.45], 0.2);
  s.ball(0, HIDE, [0, 1.42, -0.1], [0.8, 0.45, 1.15], 0.2);
  for (const x of [1, -1]) {
    s.ball(0, HIDE, [0.6 * x, 1.75, 1.08], [0.4, 0.62, 0.46], 0.15);
    s.ball(0, HIDE, [0.6 * x, 1.78, -1.05], [0.44, 0.66, 0.52], 0.15);
  }
  // the caparison, its hem and its edges; the neck rope and the girth
  s.paintBox(0, ROPE, [0, 2.2, 1.02], [1.4, 1.6, 0.05]);
  s.paintBox(0, CLOTH, [0, 2.62, -0.15], [1.4, 0.8, 1.0]);
  s.paintBox(0, TRIM, [0, 1.9, -0.15], [1.4, 0.08, 1.0]);
  s.paintBox(0, TRIM, [0, 2.62, 0.8], [1.4, 0.8, 0.06]);
  s.paintBox(0, TRIM, [0, 2.62, -1.1], [1.4, 0.8, 0.06]);
  return s;
}

const headCreases: Detail = (region, _b, x, y, z) => {
  if (region === TRIM) return -0.014;
  if (region !== HIDE && region !== PINK) return 0;
  return 0.004 * Math.sin(y * 24 + 2.4 * Math.sin(x * 5) + z * 4) + 0.002 * Math.sin(x * 19 + z * 14);
};

/** The head is sculpted to this scale of its first drawing. */
const HS = 1.2;
const hp = (x: number, y: number, z: number): [number, number, number] => [x * HS, y * HS, z * HS];
const hr = (x: number, y: number, z: number): [number, number, number] => [x * HS, y * HS, z * HS];

function headClay(): Sculpture {
  const s = one();
  s.ball(0, HIDE, hp(0, 0.12, 0.5), hr(0.58, 0.68, 0.62), 0.12);
  s.ball(0, HIDE, hp(0, 0.06, 0.0), hr(0.56, 0.6, 0.45), 0.2);
  // the long face that runs down into the trunk
  s.cone(0, HIDE, hp(0, 0.22, 0.98), 0.38 * HS, hp(0, -0.3, 1.14), 0.29 * HS, 0.15);
  s.cone(0, HIDE, hp(0, -0.45, 0.55), 0.26 * HS, hp(0, -0.72, 0.9), 0.1 * HS, 0.08);
  for (const x of [1, -1]) {
    // the two domes of the forehead
    s.ball(0, HIDE, hp(0.25 * x, 0.68, 0.36), hr(0.33, 0.3, 0.38), 0.12);
    s.ball(0, HIDE, hp(0.3 * x, -0.25, 0.7), hr(0.3, 0.34, 0.38), 0.12);
    // the brow over the eye
    s.ball(0, HIDE, hp(0.46 * x, 0.2, 0.84), hr(0.14, 0.09, 0.16), 0.06);
    s.cone(0, HIDE, hp(0.3 * x, -0.2, 0.95), 0.17 * HS, hp(0.36 * x, -0.5, 1.3), 0.13 * HS, 0.08);
    s.cutBall(0, hp(0.535 * x, 0.05, 0.89), 0.07 * HS, 0.03);
    s.ball(0, EYE, hp(0.5 * x, 0.05, 0.87), 0.05 * HS, 0.006);
    s.cone(0, IVORY, hp(0.36 * x, -0.48, 1.25), 0.09 * HS, hp(0.44 * x, -0.8, 1.9), 0.07 * HS, 0.012);
    s.cone(0, IVORY, hp(0.44 * x, -0.8, 1.9), 0.07 * HS, hp(0.37 * x, -0.6, 2.45), 0.02, 0.02);
    s.paintBall(0, TRIM, hp(0.4 * x, -0.64, 1.57), hr(0.12, 0.12, 0.07), [0.46, 0, 0]);
    s.paintBall(0, TRIM, hp(0.44 * x, -0.78, 1.86), hr(0.1, 0.1, 0.05), [0.3, 0, 0]);
    // the skin loses its colour round the base of the trunk
    s.paintBall(0, PINK, hp(0.2 * x, -0.24, 1.22), hr(0.17, 0.17, 0.2));
  }
  // the frontal ornament, tapering down the face, and its stone
  s.paintBall(0, TRIM, hp(0, 0.42, 1.3), hr(0.2, 0.34, 0.3));
  s.paintBall(0, TRIM, hp(0, 0.05, 1.36), hr(0.1, 0.3, 0.3));
  s.ball(0, GEM, hp(0, 0.44, 1.335), 0.07 * HS, 0.01);
  return s;
}

function earClay(): Sculpture {
  const s = one();
  s.ball(0, HIDE, [0.08, 0.0, -0.05], [0.14, 0.25, 0.2], 0.08);
  s.ball(0, HIDE, [0.32, -0.14, -0.26], [0.065, 0.58, 0.5], 0.04);
  s.ball(0, HIDE, [0.32, -0.58, -0.14], [0.06, 0.3, 0.28], 0.05);
  s.paintBall(0, PINK, [0.32, -0.76, -0.02], [0.2, 0.24, 0.24]);
  s.paintBall(0, PINK, [0.32, -0.34, 0.24], [0.2, 0.4, 0.12]);
  return s;
}

const TRUNK_RADII = [0.27, 0.235, 0.2, 0.168, 0.138, 0.112, 0.09];

function trunkClay(i: number): Sculpture {
  const s = one();
  s.cone(0, HIDE, [0, 0.03, 0], TRUNK_RADII[i]!, [0, -TRUNK_STEP, 0], TRUNK_RADII[i + 1]!, 0.02);
  if (i === TRUNK_JOINTS - 1) {
    // the finger at the tip, and the nostrils
    s.ball(0, HIDE, [0, -TRUNK_STEP - 0.05, 0.05], [0.05, 0.06, 0.04], 0.03);
    s.cutBall(0, [0, -TRUNK_STEP - 0.1, -0.01], 0.05, 0.02);
    s.paintBall(0, PINK, [0, -TRUNK_STEP - 0.04, 0], 0.13);
  }
  if (i === 0) s.paintBall(0, PINK, [0, 0, 0.2], [0.25, 0.2, 0.16]);
  return s;
}

const ringed: Detail = (region, _b, x, y, z) =>
  region === HIDE || region === PINK ? 0.006 * Math.sin(y * 34 + 0.8 * Math.sin(x * 12 + z * 9)) : region === TRIM ? -0.02 : 0;

function upperLegClay(hind: boolean): Sculpture {
  const s = one();
  s.cone(0, HIDE, [0, 0.15, 0], hind ? 0.44 : 0.4, [0, -LEG_UPPER, 0], 0.3, 0.05);
  if (hind) s.ball(0, HIDE, [0, -0.2, -0.08], [0.4, 0.5, 0.48], 0.12);
  s.ball(0, HIDE, [0, -LEG_UPPER, 0.02], 0.31, 0.06);
  return s;
}

function lowerLegClay(): Sculpture {
  const s = one();
  s.cone(0, HIDE, [0, 0, 0], 0.3, [0, -0.6, 0], 0.27, 0.04);
  s.cone(0, HIDE, [0, -0.6, 0], 0.27, [0, -0.78, 0.03], 0.34, 0.06);
  for (const x of [-0.17, 0, 0.17]) {
    s.ball(0, NAIL, [x, -LEG_LOWER + 0.08, 0.34 - Math.abs(x) * 0.3], [0.075, 0.07, 0.05], 0.012);
  }
  s.cutBox(0, [0, -LEG_LOWER - 0.5, 0], [1, 0.5, 1], 0, 0.004);
  // an anklet
  s.paintBox(0, TRIM, [0, -0.5, 0], [1, 0.045, 1]);
  return s;
}

const legCreases: Detail = (region, _b, x, y, z) =>
  region === TRIM ? -0.02 : region === HIDE ? 0.004 * Math.sin(y * 22 + 2.2 * Math.sin(x * 6 + z * 4)) : 0;

function tailClay(): Sculpture {
  const s = one();
  s.cone(0, HIDE, [0, 0.05, 0], 0.085, [0, -1.02, 0], 0.035, 0.02);
  s.ball(0, HAIR, [0, -1.14, 0], [0.05, 0.15, 0.05], 0.02);
  return s;
}

// --- the carved parts, made once for each fineness ---

interface Kit {
  body: Sculpted;
  head: Sculpted;
  earL: Sculpted;
  earR: Sculpted;
  trunk: Sculpted[];
  legFront: Sculpted;
  legHind: Sculpted;
  shin: Sculpted;
  tail: Sculpted;
}

const kits = new Map<number, Kit>();

function kit(step: number): Kit {
  const key = Math.round(step * 1000);
  let k = kits.get(key);
  if (k) return k;
  const t0 = performance.now();
  const earL = earClay().carve(0.042 * step, (r, _b, _x, y, z) => (r === HIDE ? 0.004 * Math.sin(z * 28 + y * 9) : 0));
  const trunk: Sculpted[] = [];
  for (let i = 0; i < TRUNK_JOINTS; i++) trunk.push(trunkClay(i).carve(0.044 * step, ringed));
  k = {
    body: bodyClay().carve(0.08 * step, hideCreases),
    head: headClay().carve(0.054 * step, headCreases),
    earL,
    earR: mirrored(earL),
    trunk,
    legFront: upperLegClay(false).carve(0.068 * step, legCreases),
    legHind: upperLegClay(true).carve(0.068 * step, legCreases),
    shin: lowerLegClay().carve(0.058 * step, legCreases),
    tail: tailClay().carve(0.03 * step),
  };
  kits.set(key, k);
  if (import.meta.env.DEV) {
    const tris = [k.body, k.head, k.earL, k.earR, ...k.trunk, k.legFront, k.legFront, k.legHind, k.legHind, k.shin, k.shin, k.shin, k.shin, k.tail];
    const n = tris.reduce((a, p) => a + p.index.length / 3, 0);
    const each = `body ${k.body.index.length / 3}, head ${k.head.index.length / 3}, ear ${k.earL.index.length / 3}, trunk ${k.trunk.map((p) => p.index.length / 3).join('+')}, leg ${k.legFront.index.length / 3}/${k.legHind.index.length / 3}, shin ${k.shin.index.length / 3}`;
    console.log(`[sculpt] elephant x${step.toFixed(2)}: ${(performance.now() - t0).toFixed(0)} ms, ${n} triangles (${each})`);
  }
  return k;
}

/** The howdah, its bells and its ropes: joinery, so it is built from boards rather than clay. */
function howdahGeometry(cloth: number, trim: number): BufferGeometry {
  const pad = _d.set(cloth).multiplyScalar(0.55).getHex();
  const parts: BufferGeometry[] = [
    box(1.46, 0.3, 1.66, pad, { t: [0, 3.05, -0.15] }),
    box(1.56, 0.12, 1.76, PAL.wood, { t: [0, 3.25, -0.15] }),
    box(1.6, 0.05, 1.8, trim, { t: [0, 3.19, -0.15] }),
    box(1.5, 0.34, 0.06, PAL.woodDark, { t: [0, 3.5, 0.7] }),
    box(1.5, 0.34, 0.06, PAL.woodDark, { t: [0, 3.5, -1.0] }),
    box(0.06, 0.34, 1.7, PAL.woodDark, { t: [0.75, 3.5, -0.15] }),
    box(0.06, 0.34, 1.7, PAL.woodDark, { t: [-0.75, 3.5, -0.15] }),
    box(1.6, 0.06, 0.1, trim, { t: [0, 3.72, 0.7] }),
    box(1.6, 0.06, 0.1, trim, { t: [0, 3.72, -1.0] }),
    box(0.1, 0.06, 1.8, trim, { t: [0.75, 3.72, -0.15] }),
    box(0.1, 0.06, 1.8, trim, { t: [-0.75, 3.72, -0.15] }),
  ];
  for (const x of [0.75, -0.75]) {
    for (const z of [0.7, -1.0]) {
      parts.push(cyl(0.05, 0.06, 0.62, PAL.wood, { t: [x, 3.56, z] }, 6));
      parts.push(gBall(0.075, trim, { t: [x, 3.9, z] }, 1));
    }
    // a row of bells along the hem of the cloth
    for (const z of [-0.85, -0.5, -0.15, 0.2, 0.55]) parts.push(gBall(0.06, trim, { t: [x * 1.5, 1.78, z] }, 0));
  }
  const g = merge(parts);
  const col = g.getAttribute('color');
  const shine = new Float32Array(col.count);
  _c.set(trim);
  for (let i = 0; i < col.count; i++) {
    const gold = Math.abs(col.getX(i) - _c.r) + Math.abs(col.getY(i) - _c.g) + Math.abs(col.getZ(i) - _c.b) < 0.01;
    shine[i] = gold ? 1 : 0.08;
  }
  g.setAttribute('shine', new BufferAttribute(shine, 1));
  return g;
}

const legDust = (y: number): number => 0.5 * Math.min(1, Math.max(0, (-0.1 - y) / 0.7));

function build(cloth: number, trim: number, shadows: boolean, step: number): ElephantModel {
  const k = kit(step);
  const mesh = (geo: BufferGeometry): Mesh => {
    const m = new Mesh(geo, HERO);
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    return m;
  };
  const part = (s: Sculpted, tone?: Tone): Mesh => mesh(painted(s, cloth, trim, tone));
  const group = new Group();

  const body = new Object3D();
  body.add(part(k.body, { pattern: true }), mesh(howdahGeometry(cloth, trim)));
  group.add(body);

  const head = new Object3D();
  head.position.set(0, 2.55, 1.55);
  head.add(part(k.head));
  group.add(head);

  const ears: Object3D[] = [];
  for (const sx of [1, -1]) {
    const ear = new Object3D();
    ear.position.set(0.6 * sx, 0.4, 0.3);
    ear.add(part(sx > 0 ? k.earL : k.earR));
    head.add(ear);
    ears.push(ear);
  }

  const trunk: Object3D[] = [];
  let parent: Object3D = head;
  for (let i = 0; i < TRUNK_JOINTS; i++) {
    const seg = new Object3D();
    if (i === 0) seg.position.set(0, -0.28 * HS, 1.14 * HS);
    else seg.position.set(0, -TRUNK_STEP, 0);
    seg.add(part(k.trunk[i]!));
    parent.add(seg);
    trunk.push(seg);
    parent = seg;
  }

  const legs: Object3D[] = [];
  const knees: Object3D[] = [];
  const hips: readonly [number, number][] = [
    [0.62, 1.08],
    [-0.62, 1.08],
    [0.62, -1.05],
    [-0.62, -1.05],
  ];
  hips.forEach(([hx, hz], i) => {
    const leg = new Object3D();
    leg.position.set(hx, LEG, hz);
    leg.add(part(i < 2 ? k.legFront : k.legHind));
    const knee = new Object3D();
    knee.position.set(0, -LEG_UPPER, 0);
    knee.add(part(k.shin, { dust: legDust }));
    leg.add(knee);
    group.add(leg);
    legs.push(leg);
    knees.push(knee);
  });

  const tail = new Object3D();
  tail.position.set(0, 2.45, -1.8);
  tail.add(part(k.tail));
  group.add(tail);

  return { group, body, head, trunk, ears, legs, knees, tail };
}

export function buildElephant(cloth: number, trim: number, shadows: boolean): ElephantModel {
  // phones carve the elephant coarser still: it is the heaviest single figure
  const c = sculptCoarseness();
  return build(cloth, trim, shadows, c > 1 ? c * 1.4 : c);
}

// A walking elephant moves the two legs of one side almost together, the hind foot a little before the fore.
const LEG_OFFSETS = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];

/**
 * @param phase stride phase
 * @param stride 0 standing .. 1 charging
 * @param t clock, for idle motion
 * @param rage 0..1: trunk up, head thrown back
 */
export function animateElephant(m: ElephantModel, phase: number, stride: number, t: number, rage: number): void {
  const amp = 0.34 * stride;
  const bend = 0.85 * Math.min(1, stride * 3);
  for (let i = 0; i < 4; i++) {
    const ph = phase + LEG_OFFSETS[i]!;
    m.legs[i]!.rotation.x = -amp * Math.sin(ph);
    // the knee folds as the foot is carried forward, and is straight when it bears the weight
    m.knees[i]!.rotation.x = bend * Math.max(0, Math.cos(ph)) ** 1.5;
  }
  // The weight rolls from one side to the other with each pair of feet, and the
  // great head rises as the body sinks, so that the whole animal heaves along.
  const sway = Math.sin(phase);
  const heave = Math.abs(Math.sin(phase * 2));
  const still = 1 - Math.min(1, stride * 4);
  const breath = Math.sin(t * 0.9);
  m.body.rotation.z = 0.045 * stride * sway + 0.006 * still * Math.sin(t * 0.4);
  m.body.rotation.x = 0.02 * stride * Math.sin(phase * 2 + 0.8) + 0.006 * breath * still;
  m.body.position.y = 0.07 * stride * heave + 0.012 * still * breath;
  m.head.rotation.x = -0.07 * stride * heave + 0.05 * Math.sin(phase * 2) * stride - 0.42 * rage + 0.03 * Math.sin(t * 0.9);
  m.head.rotation.y = 0.08 * Math.sin(t * 0.6) * (1 - rage) - 0.05 * stride * sway;
  m.head.rotation.z = -0.03 * stride * sway;
  const n = m.trunk.length;
  const each = 4 / n;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    // at rest it hangs and its end curls in, now and then lifting to scent the air;
    // walking, it swings like a pendulum a beat behind the stride; in a rage it is flung up over the head
    const scent = Math.max(0, Math.sin(t * 0.37 + 1.3)) ** 6 * still;
    const swing = 0.1 * stride * Math.sin(phase - 0.9 - u * 1.2);
    const idle = 0.1 * Math.sin(t * 1.3 + i * 0.6) - 0.05 + 0.34 * u * u - scent * (0.18 + 0.5 * u * u) + swing;
    m.trunk[i]!.rotation.x = (idle * (1 - rage) - (0.75 - u * 0.2) * rage) * each;
    m.trunk[i]!.rotation.z = (0.06 * Math.sin(t * 0.9 + i * 0.7) + 0.12 * stride * Math.sin(phase * 0.5 - u * 1.4)) * (1 - rage) * each;
  }
  // Ears fan to cool the blood, in bursts, and beat faster on the march.
  const fanning = 0.5 + 0.5 * Math.sin(t * 0.27);
  const beat = Math.sin(t * (2.2 + 1.6 * stride) + 0.4 * Math.sin(t * 0.9));
  const flap = 0.2 + (0.14 + 0.2 * fanning) * beat + 0.12 * stride * heave + 0.5 * rage;
  m.ears[0]!.rotation.y = flap;
  m.ears[1]!.rotation.y = -(0.2 + (0.14 + 0.2 * fanning) * Math.sin(t * (2.2 + 1.6 * stride) + 0.7) + 0.12 * stride * heave + 0.5 * rage);
  m.tail.rotation.x = 0.2 + 0.18 * Math.sin(t * 1.7) + 0.1 * stride * heave + 0.3 * rage;
  m.tail.rotation.z = 0.25 * Math.sin(t * 1.1) * (1 - stride * 0.5) + 0.22 * stride * Math.sin(phase + 1.6);
}

/**
 * A standing elephant baked into one painted geometry, for the hosts on the
 * horizon: the same clay carved on a coarse grid.
 * @param step how many times coarser than an elephant of the field
 */
export function standingElephantGeometry(cloth: number, trim: number, step = 3.8): BufferGeometry {
  const model = build(cloth, trim, false, step);
  animateElephant(model, 0, 0, 0, 0);
  model.group.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  model.group.traverse((o) => {
    if (o instanceof Mesh) {
      const src = o.geometry as BufferGeometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      src.dispose();
      g.deleteAttribute('shine');
      g.applyMatrix4(o.matrixWorld);
      parts.push(g);
    }
  });
  return merge(parts);
}
