/**
 * The war chariot (ratha): a two-wheeled car with a breastwork, a pole and
 * yoke for the team, and a tall standard carrying the warrior's emblem.
 *
 * Local frame: origin on the ground under the axle, +Z forward.
 */
import { DoubleSide, Group, Mesh, MeshLambertMaterial, PlaneGeometry, type BufferGeometry } from 'three';
import { emblemTexture, type EmblemId } from './emblems';
import { ball, box, cone, cyl, merge, torus } from './geo';
import { PAL } from './palette';
import { PAINT } from './rig';

export const WHEEL_RADIUS = 0.62;
/** Height of the car floor above the ground. */
export const FLOOR_Y = 0.83;
/** Where the charioteer's skeleton root goes (he sits on the bench). */
export const DRIVER_SEAT = { x: 0, y: 0.8, z: 0.42 } as const;
/** Where the warrior stands. */
export const WARRIOR_STAND = { x: 0, y: FLOOR_Y, z: -0.38 } as const;
/**
 * Where the standard is stepped: at the front of the car, ahead of the charioteer, so that the staff
 * never stands between the warrior and the eye that follows him.
 */
const STANDARD_Z = 1.02;
/** Distance from the axle to the horses' body centres. */
export const TEAM_Z = 3.15;

export interface ChariotStyle {
  body: number;
  trim: number;
  rail: number;
  wheel: number;
  emblem: EmblemId;
  /** Number of horses abreast: 2 or 4. */
  team: 2 | 4;
  /** A white royal parasol over the car. */
  parasol?: boolean;
}

export const CHARIOT_ARJUNA: ChariotStyle = {
  body: 0xe9e2cf,
  trim: PAL.gold,
  rail: PAL.goldDeep,
  wheel: 0x8a5a2e,
  emblem: 'kapi',
  team: 4,
};

export const CHARIOT_KAURAVA: ChariotStyle = {
  body: 0x4a2b22,
  trim: PAL.bronze,
  rail: PAL.crimson,
  wheel: 0x3a2a20,
  emblem: 'kaurava',
  team: 2,
};

export const CHARIOT_PANDAVA: ChariotStyle = {
  body: 0x8a6238,
  trim: PAL.gold,
  rail: PAL.saffron,
  wheel: 0x6b4a2c,
  emblem: 'pandava',
  team: 2,
};

function wheelGeometry(color: number, trim: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  parts.push(torus(WHEEL_RADIUS - 0.045, 0.05, color, { r: [0, Math.PI / 2, 0] }, 5, 16));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    parts.push(box(0.05, (WHEEL_RADIUS - 0.05) * 2, 0.05, color, { r: [a, 0, 0] }));
  }
  parts.push(cyl(0.1, 0.1, 0.2, trim, { r: [0, 0, Math.PI / 2] }, 8));
  parts.push(ball(0.07, trim, { t: [0.12, 0, 0] }, 0));
  return merge(parts);
}

function bodyGeometry(style: ChariotStyle): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const { body, trim, rail } = style;
  // axle and floor
  parts.push(cyl(0.05, 0.05, 2.1, PAL.woodDark, { t: [0, WHEEL_RADIUS, 0], r: [0, 0, Math.PI / 2] }, 6));
  parts.push(box(1.5, 0.1, 2.0, body, { t: [0, FLOOR_Y - 0.05, 0.1] }));
  parts.push(box(1.54, 0.05, 2.04, trim, { t: [0, FLOOR_Y - 0.11, 0.1] }));
  // curved breastwork at the front
  const arc = 7;
  for (let i = 0; i < arc; i++) {
    const a = -1.15 + (2.3 * i) / (arc - 1);
    const x = Math.sin(a) * 0.74;
    const z = 0.36 + Math.cos(a) * 0.76;
    parts.push(box(0.3, 0.78, 0.05, body, { t: [x, FLOOR_Y + 0.39, z], r: [0, a, 0] }));
    parts.push(box(0.31, 0.06, 0.07, trim, { t: [x, FLOOR_Y + 0.8, z], r: [0, a, 0] }));
    parts.push(ball(0.045, trim, { t: [x * 1.02, FLOOR_Y + 0.45, z + Math.cos(a) * 0.03] }, 0));
  }
  // side rails
  for (const sx of [1, -1]) {
    parts.push(box(0.05, 0.46, 1.25, body, { t: [0.73 * sx, FLOOR_Y + 0.23, -0.25] }));
    parts.push(box(0.07, 0.05, 1.3, rail, { t: [0.73 * sx, FLOOR_Y + 0.48, -0.25] }));
    parts.push(box(0.07, 0.6, 0.07, trim, { t: [0.73 * sx, FLOOR_Y + 0.3, -0.87] }));
    // a case of spare arrows lashed to each side
    parts.push(box(0.14, 0.5, 0.3, PAL.leather, { t: [0.84 * sx, FLOOR_Y + 0.28, -0.35] }));
    for (let i = 0; i < 4; i++) {
      parts.push(box(0.012, 0.16, 0.012, PAL.bone, { t: [(0.8 + i * 0.026) * sx, FLOOR_Y + 0.6, -0.4 + i * 0.03] }));
    }
  }
  // the charioteer's bench
  parts.push(box(0.72, 0.42, 0.34, rail, { t: [0, FLOOR_Y + 0.21, 0.36] }));
  parts.push(box(0.76, 0.05, 0.38, trim, { t: [0, FLOOR_Y + 0.44, 0.36] }));
  // pole and yoke
  const span = style.team === 4 ? 3.9 : 1.9;
  parts.push(cyl(0.05, 0.06, 3.2, PAL.wood, { t: [0, 1.0, 1.75], r: [1.39, 0, 0] }, 6));
  parts.push(cyl(0.045, 0.045, span, PAL.wood, { t: [0, 1.5, TEAM_Z + 0.4], r: [0, 0, Math.PI / 2] }, 6));
  parts.push(ball(0.07, trim, { t: [span / 2, 1.5, TEAM_Z + 0.4] }, 0));
  parts.push(ball(0.07, trim, { t: [-span / 2, 1.5, TEAM_Z + 0.4] }, 0));
  parts.push(cyl(0.04, 0.04, 0.34, PAL.wood, { t: [0, 1.4, TEAM_Z + 0.34], r: [0.5, 0, 0] }, 5));
  // the standard
  parts.push(cyl(0.035, 0.05, 3.9, PAL.woodDark, { t: [0, FLOOR_Y + 1.95, STANDARD_Z] }, 6));
  parts.push(ball(0.08, trim, { t: [0, FLOOR_Y + 3.95, STANDARD_Z] }, 0));
  parts.push(cone(0.05, 0.2, trim, { t: [0, FLOOR_Y + 4.1, STANDARD_Z] }, 5));
  if (style.parasol) {
    parts.push(cyl(0.02, 0.02, 2.3, PAL.gold, { t: [0, FLOOR_Y + 1.15, -0.1] }, 5));
    parts.push(cone(0.95, 0.32, PAL.white, { t: [0, FLOOR_Y + 2.4, -0.1] }, 10));
    parts.push(cyl(0.96, 0.96, 0.05, PAL.gold, { t: [0, FLOOR_Y + 2.24, -0.1] }, 10));
  }
  return merge(parts);
}

const flagMaterials = new Map<EmblemId, MeshLambertMaterial>();

export function flagMaterial(id: EmblemId): MeshLambertMaterial {
  let mat = flagMaterials.get(id);
  if (!mat) {
    mat = new MeshLambertMaterial({ map: emblemTexture(id), side: DoubleSide });
    flagMaterials.set(id, mat);
  }
  return mat;
}

/** A flag that streams toward -Z from a staff standing on the Y axis. */
export function flagMesh(id: EmblemId, width: number, height: number): Mesh {
  const geo = new PlaneGeometry(width, height, 6, 1);
  geo.rotateY(Math.PI / 2);
  geo.translate(0, 0, -width / 2);
  const mesh = new Mesh(geo, flagMaterial(id));
  mesh.castShadow = true;
  return mesh;
}

/** Ripple a flag made by `flagMesh` (cheap CPU wave on a handful of vertices). */
export function waveFlag(flag: Mesh, t: number, strength: number): void {
  const pos = flag.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const k = -z; // distance from the staff
    pos.setX(i, Math.sin(t * 5.2 + k * 4.2) * 0.07 * k * strength + Math.sin(t * 2.3 + k * 2.1) * 0.05 * k);
  }
  pos.needsUpdate = true;
}

export interface ChariotModel {
  group: Group;
  wheelL: Mesh;
  wheelR: Mesh;
  flag: Mesh;
  style: ChariotStyle;
  /** Lateral offsets of the horses, in car space. */
  teamX: readonly number[];
}

export function buildChariot(style: ChariotStyle, shadows: boolean): ChariotModel {
  const group = new Group();
  const body = new Mesh(bodyGeometry(style), PAINT);
  body.castShadow = shadows;
  body.receiveShadow = shadows;
  group.add(body);
  const wheelGeo = wheelGeometry(style.wheel, style.trim);
  const wheelL = new Mesh(wheelGeo, PAINT);
  wheelL.position.set(1.0, WHEEL_RADIUS, 0);
  wheelL.castShadow = shadows;
  const wheelR = new Mesh(wheelGeo, PAINT);
  wheelR.position.set(-1.0, WHEEL_RADIUS, 0);
  wheelR.rotation.y = Math.PI;
  wheelR.castShadow = shadows;
  group.add(wheelL, wheelR);
  const flag = flagMesh(style.emblem, 1.05, 1.44);
  flag.position.set(0, FLOOR_Y + 3.1, STANDARD_Z);
  flag.castShadow = shadows;
  group.add(flag);
  const teamX = style.team === 4 ? [-1.5, -0.5, 0.5, 1.5] : [-0.5, 0.5];
  return { group, wheelL, wheelR, flag, style, teamX };
}

/** A wrecked car for the litter of the field: body only, no team, tipped by the caller. */
export function wreckGeometry(style: ChariotStyle): BufferGeometry {
  return bodyGeometry(style);
}

export function looseWheelGeometry(): BufferGeometry {
  return wheelGeometry(0x4a3524, PAL.bronze);
}
