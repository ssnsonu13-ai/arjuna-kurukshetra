/**
 * Procedural bodies. `buildFigure` turns a description (`Look`) into one
 * geometry per body part, laid out for the skeleton in skeleton.ts.
 *
 * The looks of the named heroes follow the texts; see docs/SOURCES.md for the
 * passage behind each choice.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three';
import { chestFront, type BodyPaint, type HeadStyle } from './body';
import { ball, band, box, cone, cyl, lathe, limb, merge, moved, torus } from './geo';
import { PAL } from './palette';
import { Sculpture } from './sculpt';
import { BODY, BODY_PART_COUNT, P } from './skeleton';
import type { Xf } from './geo';

/*
 * The named heroes are few and seen close, so they are turned with about twice
 * the facets of the rank and file: rounder limbs, a smoother head.
 */
const FINE = 1.8;

function cylF(rTop: number, rBottom: number, h: number, color: number, xf?: Xf, segments = 7): BufferGeometry {
  return cyl(rTop, rBottom, h, color, xf, Math.round(segments * FINE));
}
function coneF(r: number, h: number, color: number, xf?: Xf, segments = 7): BufferGeometry {
  return cone(r, h, color, xf, Math.round(segments * FINE));
}
function ballF(r: number, color: number, xf?: Xf): BufferGeometry {
  return ball(r, color, xf, 2);
}


export type Headgear = 'none' | 'kirita' | 'crown' | 'peacock' | 'helmet' | 'turban' | 'topknot';

export interface Look {
  skin: number;
  hair: number;
  /** Lower garment. */
  dhoti: number;
  /** Waist-cloth and its hanging end. */
  sash?: number;
  /** Cuirass colour; omit for a bare chest. */
  armor?: number;
  /** Edging of the armour, belts, ornaments. */
  trim: number;
  headgear: Headgear;
  headgearColor?: number;
  /** Colour of a full beard, if any. */
  beard?: number;
  /** Long hair falling to the shoulders. */
  longHair?: boolean;
  /** The two quivers on the back. */
  quivers?: boolean;
  /** A garland of forest flowers down the chest. */
  garland?: number;
  /** Earrings, armlets, necklace and anklets. */
  jewels?: boolean;
  /** Leather guards on both forearms. */
  bracers?: number;
  /** Upper cloth across the chest. */
  uttariya?: number;
}

/** Arjuna: dark, diademed, in Indra's mail, with Varuna's two quivers. */
export const LOOK_ARJUNA: Look = {
  skin: PAL.skinDark,
  hair: PAL.hair,
  dhoti: PAL.white,
  sash: PAL.saffron,
  armor: PAL.gold,
  trim: PAL.goldDeep,
  headgear: 'kirita',
  headgearColor: PAL.gold,
  longHair: true,
  quivers: true,
  jewels: true,
  bracers: PAL.leather,
};

/** Krishna as Parthasarathi: dark as a rain-cloud, in yellow silk, unarmed. */
export const LOOK_KRISHNA: Look = {
  skin: PAL.skinKrishna,
  hair: PAL.hair,
  dhoti: PAL.yellowSilk,
  sash: PAL.saffronDeep,
  trim: PAL.gold,
  headgear: 'peacock',
  headgearColor: PAL.gold,
  longHair: true,
  garland: 0xf4f0d8,
  jewels: true,
  uttariya: PAL.yellowSilk,
};

/** Bhishma: the grandsire, white-haired, in white with silver mail. */
export const LOOK_BHISHMA: Look = {
  skin: PAL.skinC,
  hair: PAL.hairGrey,
  dhoti: PAL.white,
  sash: PAL.silver,
  armor: PAL.silver,
  trim: 0x9aa3b0,
  headgear: 'turban',
  headgearColor: PAL.white,
  beard: PAL.hairGrey,
  longHair: true,
  jewels: true,
  bracers: 0xb8b8b8,
};

/** Karna on the seventeenth day: without the armour and earrings he was born with. */
export const LOOK_KARNA: Look = {
  skin: PAL.skinC,
  hair: PAL.hair,
  dhoti: PAL.crimson,
  sash: PAL.gold,
  armor: PAL.bronze,
  trim: PAL.gold,
  headgear: 'crown',
  headgearColor: PAL.gold,
  longHair: true,
  quivers: true,
  bracers: PAL.leather,
};

/** Jayadratha, king of the Sindhus. */
export const LOOK_JAYADRATHA: Look = {
  skin: PAL.skinA,
  hair: PAL.hair,
  dhoti: 0x4a2a6a,
  sash: PAL.silver,
  armor: PAL.iron,
  trim: PAL.silver,
  headgear: 'crown',
  headgearColor: PAL.silver,
  beard: PAL.hair,
  quivers: true,
  bracers: PAL.ironDark,
};

/**
 * Bhagadatta, king of Pragjyotisha, who fights from his elephant. He is drawn
 * grey because the epic calls him the old friend of Arjuna's father.
 */
export const LOOK_BHAGADATTA: Look = {
  skin: PAL.skinB,
  hair: PAL.hairGrey,
  dhoti: 0x2f6a4a,
  sash: PAL.gold,
  armor: PAL.goldDeep,
  trim: PAL.gold,
  headgear: 'turban',
  headgearColor: 0xd9c9a0,
  beard: PAL.hairGrey,
  jewels: true,
};

/** Shikhandi of the Panchalas, who rides before Arjuna on the tenth day. */
export const LOOK_SHIKHANDI: Look = {
  skin: PAL.skinA,
  hair: PAL.hair,
  dhoti: PAL.saffron,
  sash: PAL.white,
  armor: PAL.bronze,
  trim: PAL.gold,
  headgear: 'helmet',
  headgearColor: PAL.bronze,
  longHair: true,
  quivers: true,
};

/** Shalya, king of the Madras, who takes Karna's reins on the seventeenth day: a king, not a hired driver. */
export const LOOK_SHALYA: Look = {
  skin: PAL.skinA,
  hair: PAL.hair,
  dhoti: PAL.indigo,
  sash: PAL.gold,
  armor: PAL.iron,
  trim: PAL.gold,
  headgear: 'crown',
  headgearColor: PAL.gold,
  beard: PAL.hair,
  jewels: true,
};

/** A royal charioteer (suta): plain cloth, no armour, a turban against the dust. */
export const LOOK_SUTA: Look = {
  skin: PAL.skinB,
  hair: PAL.hair,
  dhoti: 0x6a5a48,
  sash: PAL.crimsonDeep,
  trim: PAL.bronze,
  headgear: 'turban',
  headgearColor: PAL.crimson,
  uttariya: 0x8a7a66,
};

/** The colours the sculpted body of a figure is painted with. */
export function paintOf(look: Look): BodyPaint {
  return {
    skin: look.skin,
    dhoti: look.dhoti,
    sash: look.sash ?? look.dhoti,
    hair: look.hair,
    beard: look.beard ?? look.hair,
    armor: look.armor ?? look.trim,
    trim: look.trim,
  };
}

/** How the hair of a figure is dressed under whatever he wears on his head. */
export function headStyleOf(look: Look): HeadStyle {
  return { beard: look.beard !== undefined, long: look.longHair === true, knot: look.headgear === 'topknot' };
}

function emptyParts(): BufferGeometry[][] {
  const parts: BufferGeometry[][] = [];
  for (let i = 0; i < BODY_PART_COUNT; i++) parts.push([]);
  return parts;
}

/** Colours that are metal or stone, and so shine. */
const BRIGHT = new Set<number>([
  PAL.gold,
  PAL.goldDeep,
  PAL.bronze,
  PAL.silver,
  PAL.iron,
  PAL.ironDark,
  0x9aa3b0,
  0xb8b8b8,
  0xfff2b0,
  0xd03a4a,
  0x3a7ad0,
  0x2fa36b,
  PAL.peacock,
  PAL.peacockEye,
]);
const _col = new Color();
const BRIGHT_KEYS = new Set<string>();
for (const hex of BRIGHT) {
  _col.set(hex);
  BRIGHT_KEYS.add(`${_col.r.toFixed(3)},${_col.g.toFixed(3)},${_col.b.toFixed(3)}`);
}

/** Give a painted geometry the `shine` the hero material reads: metal and gems bright, the rest matt. */
function withShine(geo: BufferGeometry): BufferGeometry {
  const col = geo.getAttribute('color');
  const shine = new Float32Array(col.count);
  for (let i = 0; i < col.count; i++) {
    const key = `${col.getX(i).toFixed(3)},${col.getY(i).toFixed(3)},${col.getZ(i).toFixed(3)}`;
    shine[i] = BRIGHT_KEYS.has(key) ? 1 : 0.06;
  }
  geo.setAttribute('shine', new BufferAttribute(shine, 1));
  return geo;
}

/** Beads strung round a loop: a necklace, a garland. `at(a)` gives the point for an angle 0..2π. */
function beads(
  out: BufferGeometry[],
  at: (a: number) => readonly [number, number, number],
  count: number,
  r: number,
  color: number,
  alt = color,
): void {
  for (let i = 0; i < count; i++) {
    const p = at((i / count) * Math.PI * 2);
    out.push(ball(r, i % 2 === 0 ? color : alt, { t: [p[0], p[1], p[2]] }, 1));
  }
}

/** A cloth wound round the head, sculpted so that its turns show. In the frame of the head. */
function turban(color: number): BufferGeometry {
  const rest = [new Matrix4()];
  const s = new Sculpture(rest);
  s.ball(0, 0, [0, 0.212, -0.018], [0.103, 0.05, 0.122]);
  s.ball(0, 0, [0, 0.242, -0.02], [0.098, 0.044, 0.114], 0.012, [0.1, 0, 0.26]);
  s.ball(0, 0, [0, 0.262, -0.022], [0.084, 0.04, 0.096], 0.012, [-0.08, 0, -0.3]);
  s.ball(0, 0, [0, 0.282, -0.024], [0.058, 0.03, 0.066], 0.012, [0, 0, 0.2]);
  const m = s.carve(0.0075, (_r, _b, x, y, z) => 0.0026 * Math.sin((y + x * 0.42 + z * 0.12) * 150));
  const col = new Float32Array(m.count * 3);
  _col.set(color);
  for (let v = 0; v < m.count; v++) {
    const k = Math.max(0.76, Math.min(1.1, 1 - m.relief[v]! * 46));
    col[v * 3] = _col.r * k;
    col[v * 3 + 1] = _col.g * k;
    col[v * 3 + 2] = _col.b * k;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setAttribute('normal', new BufferAttribute(m.normal, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setIndex(new BufferAttribute(m.index, 1));
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
}

/** A crown turned on the lathe, fitted to the oval of the head. */
function crown(profile: readonly (readonly [number, number])[], color: number): BufferGeometry {
  return lathe(profile, color, { t: [0, 0, -0.02], s: [0.9, 1, 1.09] }, 28);
}

/** How far a crown is worn above where its numbers put it: on the hair, clear of the brow. */
const CROWN_LIFT = 0.013;

const KIRITA: readonly (readonly [number, number])[] = [
  [0.097, 0.176],
  [0.105, 0.183],
  [0.106, 0.206],
  [0.099, 0.212],
  [0.096, 0.222],
  [0.103, 0.23],
  [0.1, 0.246],
  [0.092, 0.275],
  [0.08, 0.305],
  [0.085, 0.313],
  [0.074, 0.325],
  [0.06, 0.36],
  [0.046, 0.392],
  [0.051, 0.4],
  [0.038, 0.412],
  [0.022, 0.445],
  [0.027, 0.452],
  [0.014, 0.462],
  [0, 0.486],
];
const CROWN: readonly (readonly [number, number])[] = [
  [0.097, 0.178],
  [0.105, 0.185],
  [0.106, 0.208],
  [0.099, 0.214],
  [0.102, 0.228],
  [0.111, 0.262],
  [0.102, 0.27],
  [0.086, 0.284],
  [0.06, 0.301],
  [0.03, 0.318],
  [0, 0.326],
];
const MUKUT: readonly (readonly [number, number])[] = [
  [0.097, 0.178],
  [0.105, 0.185],
  [0.105, 0.204],
  [0.098, 0.21],
  [0.09, 0.24],
  [0.07, 0.276],
  [0.046, 0.3],
  [0.051, 0.308],
  [0.03, 0.326],
  [0, 0.342],
];
const HELM: readonly (readonly [number, number])[] = [
  [0.108, 0.158],
  [0.114, 0.166],
  [0.113, 0.178],
  [0.106, 0.184],
  [0.104, 0.222],
  [0.086, 0.266],
  [0.052, 0.292],
  [0.02, 0.302],
  [0.012, 0.332],
  [0.018, 0.342],
  [0, 0.362],
];

/**
 * What a figure wears over his sculpted body (body.ts): one geometry per body
 * part, indexed by skeleton.P and laid out in that part's frame. A part that
 * wears nothing gets an empty geometry.
 */
export function buildFigure(look: Look): BufferGeometry[] {
  const parts = emptyParts();
  const trim = look.trim;
  const sculpted: (BufferGeometry | undefined)[] = [];
  const armored = look.armor !== undefined;
  /** How far the chest stands out: a cuirass is a finger thicker than skin. */
  const chest = armored ? 0.015 : 0;

  // --- waist: a belt over the waist-cloth, with a clasp ---
  const pelvis = parts[P.Pelvis]!;
  pelvis.push(torus(0.158, 0.009, trim, { t: [0, 0.052, 0.002], r: [Math.PI / 2, 0, 0], s: [1, 0.715, 1] }, 6, 28));
  pelvis.push(ballF(0.021, trim, { t: [0, 0.052, 0.114], s: [1.15, 1, 0.6] }));
  pelvis.push(ballF(0.011, 0xd03a4a, { t: [0, 0.052, 0.124] }));

  // --- torso ---
  const torso = parts[P.Torso]!;
  /** A loop round the neck that hangs down the chest to `low`, lying on the body all the way. */
  const hung = (half: number, low: number, r: number) => (a: number): readonly [number, number, number] => {
    const c = Math.cos(a);
    const x = half * Math.sin(a);
    if (c < 0) return [x * 0.72, 0.556 - 0.006 * c, -0.012 + c * 0.062];
    const y = 0.556 - (0.556 - low) * c ** 1.4;
    const z = chestFront(x, y) + chest + r * 0.45;
    // over the top of the shoulder the loop comes round from the back
    return [x, y, Math.max(z, -0.012 + c * 0.05)];
  };
  if (look.jewels) {
    // a necklace lying on the collar-bones, and a pendant
    beads(torso, hung(0.086, 0.45, 0.0098), 30, 0.0098, PAL.gold);
    torso.push(ballF(0.02, PAL.gold, { t: [0, 0.426, chestFront(0, 0.426) + chest + 0.004], s: [1, 1.2, 0.5] }));
    torso.push(ballF(0.012, 0xd03a4a, { t: [0, 0.426, chestFront(0, 0.426) + chest + 0.012] }));
  }
  if (look.garland !== undefined) {
    // forest flowers down to the waist
    beads(torso, hung(0.118, 0.2, 0.015), 58, 0.015, look.garland, 0xf0b24a);
  }
  if (look.uttariya !== undefined) {
    // the upper cloth, over the left shoulder and round under the right arm
    const pts: Vector3[] = [];
    const nors: Vector3[] = [];
    const u = new Vector3(0.27, 0.4, 0).normalize();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      // the trunk is deeper at the chest than at the waist
      const depth = 0.118 + 0.022 * c + chest;
      pts.push(new Vector3(0.004 + u.x * c * 0.25, 0.318 + u.y * c * 0.25, sn * depth));
      nors.push(new Vector3(u.x * c * 0.55, u.y * c * 0.55, sn).normalize());
    }
    torso.push(band(pts, nors, 0.082, 0.012, look.uttariya));
  }
  if (look.quivers) {
    // two quivers slung across the back, fletchings showing over the shoulders, and their straps
    for (const side of [1, -1]) {
      const tilt: [number, number, number] = [-0.14, 0, -0.3 * side];
      torso.push(cylF(0.05, 0.04, 0.52, PAL.leather, { t: [0.08 * side, 0.34, -0.172 - chest], r: tilt }, 9));
      torso.push(cylF(0.054, 0.054, 0.03, PAL.gold, { t: [0.152 * side, 0.572, -0.208 - chest], r: tilt }, 9));
      torso.push(cylF(0.047, 0.045, 0.028, PAL.gold, { t: [0.05 * side, 0.24, -0.158 - chest], r: tilt }, 9));
      torso.push(ballF(0.042, PAL.leather, { t: [0.004 * side, 0.09, -0.137 - chest], s: [1, 0.8, 1] }));
      for (let i = 0; i < 5; i++) {
        const dx = ((i % 3) - 1) * 0.02;
        const dz = (Math.floor(i / 3) - 0.5) * 0.024;
        torso.push(
          box(0.007, 0.16, 0.007, PAL.wood, { t: [(0.164 + dx) * side, 0.64, -0.218 + dz - chest], r: tilt }),
        );
        torso.push(
          box(0.03, 0.07, 0.004, PAL.bone, { t: [(0.172 + dx) * side, 0.69, -0.224 + dz - chest], r: tilt }),
        );
      }
      // strap: over the shoulder and down across the chest to the opposite side
      const pts: Vector3[] = [];
      const nors: Vector3[] = [];
      const u = new Vector3(0.25 * side, 0.4, 0).normalize();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        const depth = 0.121 + 0.02 * c + chest;
        pts.push(new Vector3(0.002 * side + u.x * c * 0.238, 0.322 + u.y * c * 0.238, sn * depth));
        nors.push(new Vector3(u.x * c * 0.55, u.y * c * 0.55, sn).normalize());
      }
      torso.push(band(pts, nors, 0.03, 0.008, PAL.leather));
    }
  }

  // --- head ---
  const head = parts[P.Head]!;
  if (look.jewels) {
    for (const x of [1, -1]) {
      head.push(torus(0.014, 0.0045, PAL.gold, { t: [0.088 * x, 0.086, -0.002], r: [0, Math.PI / 2, 0] }, 5, 12));
      head.push(ballF(0.0085, 0xd03a4a, { t: [0.088 * x, 0.07, -0.002] }));
    }
  }
  const hg = look.headgearColor ?? PAL.gold;
  const worn: BufferGeometry[] = [];
  let lift = CROWN_LIFT;
  switch (look.headgear) {
    case 'kirita':
      // the diadem Indra set on Arjuna's head: a tall, sun-bright crown
      worn.push(crown(KIRITA, hg));
      worn.push(ballF(0.019, 0xfff2b0, { t: [0, 0.492, -0.02] }));
      worn.push(ballF(0.05, hg, { t: [0, 0.262, 0.094], s: [0.72, 1.15, 0.2], r: [-0.12, 0, 0] }));
      worn.push(ballF(0.0155, 0xd03a4a, { t: [0, 0.258, 0.106] }));
      for (const x of [1, -1]) {
        worn.push(ballF(0.011, 0x3a7ad0, { t: [0.058 * x, 0.196, 0.072] }));
        worn.push(ballF(0.011, 0x3a7ad0, { t: [0.092 * x, 0.196, -0.012] }));
        worn.push(ballF(0.036, hg, { t: [0.094 * x, 0.214, -0.022], s: [0.2, 1.15, 0.8] }));
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        worn.push(ballF(0.0062, 0xfff2b0, { t: [Math.sin(a) * 0.093, 0.238, -0.02 + Math.cos(a) * 0.113] }));
      }
      break;
    case 'crown':
      worn.push(crown(CROWN, hg));
      worn.push(ballF(0.014, hg, { t: [0, 0.336, -0.02] }));
      worn.push(ballF(0.014, 0xd03a4a, { t: [0, 0.2, 0.097] }));
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        worn.push(coneF(0.014, 0.05, hg, { t: [Math.sin(a) * 0.097, 0.283, -0.02 + Math.cos(a) * 0.118] }, 5));
      }
      break;
    case 'peacock':
      worn.push(crown(MUKUT, hg));
      worn.push(ballF(0.013, 0xd03a4a, { t: [0, 0.196, 0.097] }));
      // the peacock feather
      worn.push(box(0.008, 0.19, 0.008, PAL.peacock, { t: [0.022, 0.42, -0.028], r: [-0.18, 0, -0.12] }));
      worn.push(ballF(0.062, PAL.peacock, { t: [0.036, 0.52, -0.048], s: [0.75, 1.15, 0.16] }));
      worn.push(ballF(0.034, PAL.peacockEye, { t: [0.036, 0.524, -0.04], s: [0.8, 1.1, 0.2] }));
      worn.push(ballF(0.017, PAL.gold, { t: [0.036, 0.524, -0.034], s: [1, 1, 0.3] }));
      break;
    case 'helmet':
      lift = 0;
      worn.push(crown(HELM, hg));
      worn.push(torus(0.111, 0.006, look.trim, { t: [0, 0.172, -0.02], r: [Math.PI / 2, 0, 0], s: [0.9, 1.09, 1] }, 5, 24));
      for (const x of [1, -1]) {
        worn.push(ballF(0.045, hg, { t: [0.088 * x, 0.118, -0.006], s: [0.18, 1.2, 0.9] }));
      }
      worn.push(ballF(0.05, hg, { t: [0, 0.1, -0.112], s: [1.5, 1.3, 0.2] }));
      break;
    case 'turban':
      lift = 0;
      sculpted[P.Head] = withShine(turban(hg));
      worn.push(ballF(0.02, look.trim, { t: [0, 0.236, 0.103], s: [1, 1.25, 0.6] }));
      worn.push(ballF(0.01, 0xd03a4a, { t: [0, 0.236, 0.114] }));
      break;
    case 'topknot':
      lift = 0;
      // the knot itself is hair, and is sculpted with the head; a cord binds it
      worn.push(torus(0.03, 0.006, look.trim, { t: [0, 0.252, -0.03], r: [Math.PI / 2, 0, 0] }, 5, 14));
      break;
    case 'none':
      break;
  }
  for (const g of worn) head.push(lift ? moved(g, { t: [0, lift, 0] }) : g);

  // --- arms ---
  for (const [upper, lower, x] of [
    [P.UArmL, P.LArmL, 1],
    [P.UArmR, P.LArmR, -1],
  ] as const) {
    const u = parts[upper]!;
    if (armored) {
      // a plate over the point of the shoulder
      u.push(ballF(0.08, look.armor!, { t: [0.012 * x, -0.02, 0], s: [0.98, 0.82, 1.02] }));
      u.push(torus(0.07, 0.006, trim, { t: [0.012 * x, -0.058, 0], r: [Math.PI / 2, 0, 0], s: [1, 1.04, 1] }, 5, 20));
    }
    if (look.jewels || armored) {
      // an armlet with a crest
      u.push(torus(0.047, 0.0075, trim, { t: [0, -0.135, 0], r: [Math.PI / 2, 0, 0] }, 6, 18));
      u.push(ballF(0.02, trim, { t: [0.048 * x, -0.128, 0], s: [0.4, 1.5, 1] }));
      u.push(ballF(0.009, 0xd03a4a, { t: [0.055 * x, -0.128, 0] }));
    }
    const l = parts[lower]!;
    if (look.bracers !== undefined) {
      l.push(cylF(0.047, 0.035, 0.135, look.bracers, { t: [0, -0.165, 0] }, 9));
      l.push(torus(0.046, 0.0055, trim, { t: [0, -0.1, 0], r: [Math.PI / 2, 0, 0] }, 5, 16));
      l.push(torus(0.035, 0.005, trim, { t: [0, -0.232, 0], r: [Math.PI / 2, 0, 0] }, 5, 16));
    } else {
      // a bangle at the wrist
      l.push(torus(0.0325, 0.0062, trim, { t: [0, -0.236, 0], r: [Math.PI / 2, 0, 0] }, 5, 16));
    }
  }

  // --- legs ---
  for (const shin of [P.ShinL, P.ShinR]) {
    if (look.jewels) {
      parts[shin]!.push(torus(0.042, 0.007, trim, { t: [0, -0.392, -0.002], r: [Math.PI / 2, 0, 0] }, 5, 16));
    }
  }

  return parts.map((list, i) => {
    const extra = sculpted[i];
    if (list.length === 0) return extra ?? new BufferGeometry();
    const plain = withShine(merge(list));
    return extra ? merge([plain, extra]) : plain;
  });
}

// ---------------------------------------------------------------------------
// The rank and file: white-painted parts that instancing tints per soldier.
// ---------------------------------------------------------------------------

export interface SoldierKit {
  pelvis: BufferGeometry;
  torso: BufferGeometry;
  head: BufferGeometry;
  helm: BufferGeometry;
  upperArm: BufferGeometry;
  lowerArm: BufferGeometry;
  thigh: BufferGeometry;
  shin: BufferGeometry;
  sword: BufferGeometry;
  spear: BufferGeometry;
  bow: BufferGeometry;
  shield: BufferGeometry;
}

/**
 * The helmet of a common soldier near the eye: the heroes' own, in white, to be tinted with his
 * host's crest colour. It carries the `shine` and `tint` that the troop material reads.
 */
export function troopHelmGeometry(): BufferGeometry {
  const W = 0xffffff;
  const rim = 0x9a9a9a;
  const parts: BufferGeometry[] = [
    crown(HELM, W),
    torus(0.111, 0.006, rim, { t: [0, 0.172, -0.02], r: [Math.PI / 2, 0, 0], s: [0.9, 1.09, 1] }, 5, 18),
    ballF(0.05, W, { t: [0, 0.1, -0.112], s: [1.5, 1.3, 0.2] }),
  ];
  for (const x of [1, -1]) parts.push(ballF(0.045, W, { t: [0.088 * x, 0.118, -0.006], s: [0.18, 1.2, 0.9] }));
  const geo = merge(parts);
  const n = geo.getAttribute('position').count;
  geo.setAttribute('shine', new BufferAttribute(new Float32Array(n).fill(0.55), 1));
  geo.setAttribute('tint', new BufferAttribute(new Float32Array(n).fill(1), 1));
  return geo;
}

export function buildSoldierKit(): SoldierKit {
  const W = 0xffffff;
  const pelvis = merge([
    box(0.32, 0.2, 0.2, W, { t: [0, -0.02, 0] }),
    cyl(0.18, 0.225, 0.3, W, { t: [0, -0.17, 0], s: [1, 1, 0.78] }, 6),
    cyl(0.198, 0.198, 0.05, 0x777777, { t: [0, 0.05, 0], s: [1, 1, 0.8] }, 6),
  ]);
  const torso = merge([
    cyl(0.215, 0.16, 0.48, W, { t: [0, 0.28, 0], s: [1, 1, 0.62] }, 6),
    ball(0.08, W, { t: [0.195, 0.455, 0] }, 0),
    ball(0.08, W, { t: [-0.195, 0.455, 0] }, 0),
    box(0.3, 0.05, 0.03, 0x8a8a8a, { t: [0, 0.42, 0.125] }),
    box(0.24, 0.05, 0.03, 0x8a8a8a, { t: [0, 0.3, 0.115] }),
    box(0.2, 0.05, 0.03, 0x8a8a8a, { t: [0, 0.18, 0.1] }),
  ]);
  const head = merge([
    cyl(0.05, 0.06, 0.1, W, { t: [0, -0.015, 0] }, 5),
    ball(0.11, W, { t: [0, 0.125, 0.008], s: [0.9, 1.08, 0.98] }),
    box(0.028, 0.04, 0.03, W, { t: [0, 0.115, 0.112] }),
    ball(0.115, 0x1c1614, { t: [0, 0.15, -0.024], s: [0.94, 0.9, 1] }),
    box(0.11, 0.012, 0.01, 0x15100e, { t: [0, 0.14, 0.103] }),
  ]);
  const helm = merge([
    ball(0.124, W, { t: [0, 0.168, -0.004], s: [1, 0.92, 1.02] }, 1),
    cyl(0.128, 0.128, 0.028, 0x9a9a9a, { t: [0, 0.165, 0] }, 7),
    cone(0.028, 0.08, 0x9a9a9a, { t: [0, 0.31, 0] }, 5),
  ]);
  const upperArm = limb(BODY.upperArm, 0.058, 0.048, W, 5);
  const lowerArm = merge([
    limb(BODY.lowerArm - 0.02, 0.048, 0.04, W, 5),
    ball(0.046, W, { t: [0, -BODY.lowerArm, 0] }, 0),
    cyl(0.054, 0.048, 0.12, 0x5a4636, { t: [0, -0.15, 0] }, 5),
  ]);
  const thigh = limb(BODY.thigh, 0.09, 0.068, W, 5);
  const shin = merge([
    limb(BODY.shin - 0.03, 0.064, 0.05, W, 5),
    box(0.092, 0.07, 0.23, 0x6a5038, { t: [0, -BODY.shin + 0.035, 0.06] }),
  ]);
  // A sword is modelled in the hand frame: the blade runs out of the fist along +Z.
  const sword = merge([
    box(0.045, 0.014, 0.72, 0xd9dde2, { t: [0, 0, 0.44] }),
    box(0.16, 0.03, 0.035, 0xb9852a, { t: [0, 0, 0.075] }),
    cyl(0.02, 0.02, 0.15, 0x3a2a1c, { t: [0, 0, 0], r: [Math.PI / 2, 0, 0] }, 5),
  ]);
  // A spear is modelled upright: the fist grips it at the origin, the head is at +Y.
  const spear = merge([
    cyl(0.017, 0.017, 2.3, 0x6b4a2c, { t: [0, 0.25, 0] }, 5),
    cone(0.04, 0.26, 0xd9dde2, { t: [0, 1.53, 0] }, 5),
    box(0.012, 0.14, 0.09, 0x9a1f24, { t: [0, 1.3, -0.05] }),
  ]);
  // A bow in the left hand: limbs run along local X, the belly bulges toward -Y.
  const bowParts: BufferGeometry[] = [];
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = -1 + (i / segs) * 2;
    const a1 = -1 + ((i + 1) / segs) * 2;
    const x0 = a0 * 0.62;
    const x1 = a1 * 0.62;
    const y0 = -0.2 * (1 - a0 * a0);
    const y1 = -0.2 * (1 - a1 * a1);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ang = Math.atan2(y1 - y0, x1 - x0);
    bowParts.push(box(len + 0.01, 0.028, 0.03, 0x4a321d, { t: [(x0 + x1) / 2, (y0 + y1) / 2, 0], r: [0, 0, ang] }));
  }
  bowParts.push(box(1.24, 0.006, 0.006, 0xe9e2cf, { t: [0, 0, 0] }));
  const bow = moved(merge(bowParts), { t: [0, 0.2, 0] });
  // Shield: modelled in the torso frame, held out to the front-left.
  const shield = merge([
    cyl(0.31, 0.31, 0.035, W, { t: [0, 0, 0], r: [Math.PI / 2, 0, 0] }, 9),
    ball(0.08, 0xb9852a, { t: [0, 0, 0.03], s: [1, 1, 0.5] }, 0),
    cyl(0.325, 0.325, 0.02, 0x8a8a8a, { t: [0, 0, -0.012], r: [Math.PI / 2, 0, 0] }, 9),
  ]);
  return { pelvis, torso, head, helm, upperArm, lowerArm, thigh, shin, sword, spear, bow, shield };
}
