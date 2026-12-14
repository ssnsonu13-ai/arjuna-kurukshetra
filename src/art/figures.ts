/**
 * Procedural bodies. `buildFigure` turns a description (`Look`) into one
 * geometry per body part, laid out for the skeleton in skeleton.ts.
 *
 * The looks of the named heroes follow the texts; see docs/SOURCES.md for the
 * passage behind each choice.
 */
import type { BufferGeometry } from 'three';
import { ball, box, cone, cyl, limb, merge, moved, torus } from './geo';
import { PAL } from './palette';
import { BODY, BODY_PART_COUNT, P } from './skeleton';
import type { Xf } from './geo';

/*
 * The named heroes are few and seen close, so they are turned with about twice
 * the facets of the rank and file: rounder limbs, a smoother head.
 */
const FINE = 1.8;

/** A colour made lighter (k > 1) or darker (k < 1). */
function shade(hex: number, k: number): number {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * k));
  const b = Math.min(255, Math.round((hex & 255) * k));
  return (r << 16) | (g << 8) | b;
}
function cylF(rTop: number, rBottom: number, h: number, color: number, xf?: Xf, segments = 7): BufferGeometry {
  return cyl(rTop, rBottom, h, color, xf, Math.round(segments * FINE));
}
function coneF(r: number, h: number, color: number, xf?: Xf, segments = 7): BufferGeometry {
  return cone(r, h, color, xf, Math.round(segments * FINE));
}
function ballF(r: number, color: number, xf?: Xf): BufferGeometry {
  return ball(r, color, xf, 2);
}
function limbF(length: number, rTop: number, rBottom: number, color: number): BufferGeometry {
  return cyl(rTop, rBottom, length, color, { t: [0, -length / 2, 0] }, 12);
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

function emptyParts(): BufferGeometry[][] {
  const parts: BufferGeometry[][] = [];
  for (let i = 0; i < BODY_PART_COUNT; i++) parts.push([]);
  return parts;
}

/** One merged geometry per body part, indexed by skeleton.P. */
export function buildFigure(look: Look): BufferGeometry[] {
  const parts = emptyParts();
  const trim = look.trim;

  // --- pelvis: hips, the skirt of the dhoti, sash ---
  const pelvis = parts[P.Pelvis]!;
  pelvis.push(box(0.33, 0.2, 0.2, look.dhoti, { t: [0, -0.02, 0] }));
  pelvis.push(cylF(0.185, 0.235, 0.36, look.dhoti, { t: [0, -0.2, 0], s: [1, 1, 0.78] }, 8));
  if (look.sash !== undefined) {
    pelvis.push(cylF(0.2, 0.2, 0.075, look.sash, { t: [0, 0.07, 0], s: [1, 1, 0.8] }, 8));
    pelvis.push(box(0.11, 0.42, 0.025, look.sash, { t: [0.02, -0.16, 0.165], r: [0.06, 0, 0] }));
    pelvis.push(box(0.11, 0.035, 0.03, trim, { t: [0.02, -0.37, 0.178] }));
  }
  pelvis.push(cylF(0.205, 0.205, 0.03, trim, { t: [0, 0.03, 0], s: [1, 1, 0.8] }, 8));

  // --- torso ---
  const torso = parts[P.Torso]!;
  const chest = look.armor ?? look.skin;
  torso.push(cylF(0.225, 0.165, 0.48, chest, { t: [0, 0.28, 0], s: [1, 1, 0.62] }, 8));
  torso.push(ballF(0.085, look.armor ?? look.skin, { t: [0.2, 0.455, 0] }));
  torso.push(ballF(0.085, look.armor ?? look.skin, { t: [-0.2, 0.455, 0] }));
  torso.push(cylF(0.052, 0.062, 0.1, look.skin, { t: [0, 0.545, 0] }, 6));
  if (look.armor !== undefined) {
    // breastplate bosses, shoulder guards and edging
    torso.push(ballF(0.075, trim, { t: [0.085, 0.37, 0.115], s: [1, 1, 0.5] }));
    torso.push(ballF(0.075, trim, { t: [-0.085, 0.37, 0.115], s: [1, 1, 0.5] }));
    torso.push(box(0.13, 0.05, 0.2, trim, { t: [0.225, 0.5, 0], r: [0, 0, -0.35] }));
    torso.push(box(0.13, 0.05, 0.2, trim, { t: [-0.225, 0.5, 0], r: [0, 0, 0.35] }));
    torso.push(cylF(0.172, 0.172, 0.035, trim, { t: [0, 0.07, 0], s: [1, 1, 0.64] }, 8));
  }
  if (look.jewels) {
    torso.push(torus(0.085, 0.014, PAL.gold, { t: [0, 0.475, 0.03], r: [1.15, 0, 0] }, 4, 10));
    torso.push(ballF(0.026, 0xd03a4a, { t: [0, 0.4, 0.14] }));
  }
  if (look.garland !== undefined) {
    torso.push(torus(0.17, 0.022, look.garland, { t: [0, 0.3, 0.07], r: [1.25, 0, 0], s: [1, 1.5, 1] }, 4, 12));
  }
  if (look.uttariya !== undefined) {
    torso.push(box(0.09, 0.62, 0.03, look.uttariya, { t: [0.02, 0.29, 0.125], r: [0, 0, 0.62] }));
    torso.push(box(0.09, 0.62, 0.03, look.uttariya, { t: [0.02, 0.29, -0.125], r: [0, 0, -0.62] }));
  }
  if (look.quivers) {
    // two quivers slung across the back, fletchings showing over the shoulders
    for (const side of [1, -1]) {
      torso.push(
        cylF(0.05, 0.042, 0.5, PAL.leather, { t: [0.085 * side, 0.34, -0.17], r: [-0.12, 0, -0.3 * side] }, 6),
      );
      torso.push(cylF(0.054, 0.054, 0.03, PAL.gold, { t: [0.15 * side, 0.565, -0.2], r: [-0.12, 0, -0.3 * side] }, 6));
      for (let i = 0; i < 3; i++) {
        torso.push(
          box(0.012, 0.11, 0.012, PAL.bone, {
            t: [(0.16 + (i - 1) * 0.02) * side, 0.63, -0.205 + (i - 1) * 0.018],
            r: [-0.12, 0, -0.3 * side],
          }),
        );
      }
    }
  }

  // --- head ---
  const head = parts[P.Head]!;
  head.push(ballF(0.112, look.skin, { t: [0, 0.125, 0.008], s: [0.9, 1.08, 0.98] }));
  head.push(box(0.03, 0.045, 0.035, look.skin, { t: [0, 0.115, 0.115] }));
  head.push(ballF(0.118, look.hair, { t: [0, 0.152, -0.022], s: [0.94, 0.92, 1] }));
  // eyes: two dark flecks give the face a direction at any distance
  head.push(box(0.026, 0.012, 0.01, 0x120c0a, { t: [0.042, 0.14, 0.104] }));
  head.push(box(0.026, 0.012, 0.01, 0x120c0a, { t: [-0.042, 0.14, 0.104] }));
  if (look.longHair) {
    // locks falling from under the crown to the nape, fanned behind the ears
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.3;
      const x = Math.sin(a) * 0.1;
      const z = -Math.cos(a) * 0.085 - 0.02;
      const tone = i % 2 === 0 ? look.hair : shade(look.hair, 1.35);
      head.push(ballF(0.048, tone, { t: [x, 0.05, z], r: [0.25, a * 0.4, -a * 0.18], s: [0.82, 2.4, 0.66] }));
    }
  }
  if (look.beard !== undefined) {
    head.push(coneF(0.085, 0.2, look.beard, { t: [0, -0.005, 0.07], r: [Math.PI - 0.25, 0, 0], s: [1, 1, 0.6] }, 6));
    head.push(box(0.15, 0.035, 0.03, look.beard, { t: [0, 0.075, 0.1] }));
  }
  if (look.jewels) {
    head.push(ballF(0.024, PAL.gold, { t: [0.108, 0.1, 0.005] }));
    head.push(ballF(0.024, PAL.gold, { t: [-0.108, 0.1, 0.005] }));
  }
  const hg = look.headgearColor ?? PAL.gold;
  switch (look.headgear) {
    case 'kirita':
      // the diadem Indra set on Arjuna's head: a tall, sun-bright crown
      head.push(cylF(0.118, 0.122, 0.05, hg, { t: [0, 0.215, 0] }, 8));
      head.push(cylF(0.085, 0.115, 0.13, hg, { t: [0, 0.3, 0] }, 8));
      head.push(coneF(0.062, 0.13, hg, { t: [0, 0.425, 0] }, 8));
      head.push(ballF(0.03, 0xfff2b0, { t: [0, 0.5, 0] }));
      head.push(ballF(0.028, 0xd03a4a, { t: [0, 0.26, 0.112] }));
      head.push(ballF(0.02, 0x3a7ad0, { t: [0.075, 0.25, 0.085] }));
      head.push(ballF(0.02, 0x3a7ad0, { t: [-0.075, 0.25, 0.085] }));
      break;
    case 'crown':
      head.push(cylF(0.118, 0.122, 0.05, hg, { t: [0, 0.215, 0] }, 8));
      head.push(cylF(0.1, 0.116, 0.09, hg, { t: [0, 0.28, 0] }, 8));
      head.push(coneF(0.05, 0.08, hg, { t: [0, 0.36, 0] }, 6));
      head.push(ballF(0.024, 0xd03a4a, { t: [0, 0.25, 0.112] }));
      break;
    case 'peacock':
      head.push(cylF(0.118, 0.122, 0.045, hg, { t: [0, 0.213, 0] }, 8));
      head.push(cylF(0.09, 0.114, 0.08, hg, { t: [0, 0.27, 0] }, 8));
      // the peacock feather
      head.push(box(0.012, 0.2, 0.012, PAL.peacock, { t: [0.02, 0.4, -0.02], r: [-0.18, 0, -0.12] }));
      head.push(ballF(0.06, PAL.peacock, { t: [0.035, 0.5, -0.04], s: [0.75, 1.15, 0.22] }));
      head.push(ballF(0.032, PAL.peacockEye, { t: [0.035, 0.505, -0.03], s: [0.8, 1.1, 0.3] }));
      head.push(ballF(0.016, PAL.gold, { t: [0.035, 0.505, -0.022], s: [1, 1, 0.4] }));
      break;
    case 'helmet':
      head.push(ballF(0.128, hg, { t: [0, 0.165, -0.005], s: [1, 0.95, 1.02] }));
      head.push(cylF(0.132, 0.132, 0.03, look.trim, { t: [0, 0.165, 0] }, 8));
      head.push(coneF(0.03, 0.09, look.trim, { t: [0, 0.32, 0] }, 6));
      break;
    case 'turban':
      head.push(torus(0.095, 0.05, hg, { t: [0, 0.215, 0], r: [Math.PI / 2, 0, 0] }, 5, 10));
      head.push(ballF(0.085, hg, { t: [0, 0.25, 0], s: [1, 0.7, 1] }));
      head.push(ballF(0.025, look.trim, { t: [0, 0.235, 0.125] }));
      break;
    case 'topknot':
      head.push(ballF(0.05, look.hair, { t: [0, 0.27, -0.01] }));
      break;
    case 'none':
      break;
  }

  // --- arms ---
  for (const [upper, lower] of [
    [P.UArmL, P.LArmL],
    [P.UArmR, P.LArmR],
  ] as const) {
    const u = parts[upper]!;
    u.push(limbF(BODY.upperArm, 0.06, 0.05, look.skin));
    if (look.jewels || look.armor !== undefined) {
      u.push(cylF(0.062, 0.058, 0.04, trim, { t: [0, -0.11, 0] }, 6));
    }
    const l = parts[lower]!;
    l.push(limbF(BODY.lowerArm - 0.02, 0.05, 0.04, look.skin));
    l.push(ballF(0.047, look.skin, { t: [0, -BODY.lowerArm, 0], s: [0.85, 1.1, 1] }));
    if (look.bracers !== undefined) {
      l.push(cylF(0.056, 0.048, 0.15, look.bracers, { t: [0, -0.15, 0] }, 6));
    } else if (look.jewels) {
      l.push(cylF(0.048, 0.046, 0.03, trim, { t: [0, -0.23, 0] }, 6));
    }
  }

  // --- legs ---
  for (const [thigh, shin] of [
    [P.ThighL, P.ShinL],
    [P.ThighR, P.ShinR],
  ] as const) {
    const t = parts[thigh]!;
    t.push(limbF(BODY.thigh, 0.092, 0.07, look.dhoti));
    const s = parts[shin]!;
    s.push(limbF(BODY.shin - 0.03, 0.066, 0.05, look.skin));
    s.push(box(0.095, 0.07, 0.235, look.skin, { t: [0, -BODY.shin + 0.035, 0.06] }));
    if (look.jewels) s.push(cylF(0.056, 0.056, 0.03, trim, { t: [0, -BODY.shin + 0.1, 0] }, 6));
  }

  return parts.map((list) => merge(list));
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
