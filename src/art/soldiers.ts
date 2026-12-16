/**
 * The rank and file, drawn by instancing: every soldier on the field shares a
 * dozen meshes, one per kind of body part. Each frame the game solves each
 * soldier's skeleton and writes the part matrices straight into the instance
 * buffers.
 */
import {
  BufferAttribute,
  BufferGeometry as Geometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Scene,
} from 'three';
import { sculptCoarseness, troopKit } from './body';
import { buildSoldierKit, troopHelmGeometry } from './figures';
import { ball, box, cyl, merge } from './geo';
import { FACTION_TINT, PAL } from './palette';
import { PAINT, TROOP } from './rig';
import { poseIdle } from './anim';
import { makeMatrices, P, Pose, solveSkeleton } from './skeleton';

export interface Tint {
  armor: Color;
  cloth: Color;
  crest: Color;
}

function tintOf(t: { armor: number; cloth: number; crest: number }): Tint {
  return { armor: new Color(t.armor), cloth: new Color(t.cloth), crest: new Color(t.crest) };
}

export const TINTS = {
  pandava: tintOf(FACTION_TINT.pandava),
  kaurava: tintOf(FACTION_TINT.kaurava),
  trigarta: tintOf(FACTION_TINT.trigarta),
} as const;

export type TintId = keyof typeof TINTS;

export const SKINS: readonly Color[] = [new Color(PAL.skinA), new Color(PAL.skinB), new Color(PAL.skinC)];

/** What a soldier carries (bit flags). */
export const GEAR = {
  Helm: 1,
  Sword: 2,
  Spear: 4,
  Bow: 8,
  Shield: 16,
  /** The bow is raised to shoot. */
  Aiming: 32,
  /** The spear is levelled along the forearm rather than carried upright. */
  Levelled: 64,
} as const;

const WHITE = new Color(0xffffff);

/** How many times coarser than the nearest soldiers the rest are carved. */
const FAR_COARSER = 3;

interface SoldierParts {
  trunk: Batch;
  cuirass: Batch;
  pelvis: Batch;
  head: Batch;
  helm: Batch;
  upperArm: Batch;
  lowerArm: Batch;
  thigh: Batch;
  shin: Batch;
}

/** Give a plain painted shape the `shine` and `tint` that the troop material reads. */
function troopAttrs(geo: BufferGeometry, shine: number): BufferGeometry {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('shine', new BufferAttribute(new Float32Array(n).fill(shine), 1));
  geo.setAttribute('tint', new BufferAttribute(new Float32Array(n).fill(1), 1));
  return geo;
}

/** One instanced mesh that is refilled from scratch every frame. */
export class Batch {
  readonly mesh: InstancedMesh;
  private readonly mat: Float32Array;
  private readonly col: Float32Array;
  n = 0;

  constructor(scene: Scene, geometry: BufferGeometry, readonly capacity: number, name: string, material: Material = PAINT) {
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceColor.setUsage(DynamicDrawUsage);
    this.mat = this.mesh.instanceMatrix.array as Float32Array;
    this.col = this.mesh.instanceColor.array as Float32Array;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  push(m: Matrix4, c: Color): void {
    if (this.n >= this.capacity) return;
    this.mat.set(m.elements, this.n * 16);
    const o = this.n * 3;
    this.col[o] = c.r;
    this.col[o + 1] = c.g;
    this.col[o + 2] = c.b;
    this.n++;
  }

  flush(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

const _m = new Matrix4();
const _scale = new Vector3();
const _shield = new Matrix4().makeRotationY(0.45).setPosition(0.27, 0.2, 0.25);
/** Carried bow: limbs along the forearm's up axis, belly forward. */
const _bowRest = new Matrix4().set(0, 0, -1, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1);
/** Levelled spear: the shaft follows the forearm. */
const _spearLevel = new Matrix4().makeRotationX(Math.PI);

export class SoldierRenderer {
  private readonly sword: Batch;
  private readonly spear: Batch;
  private readonly bow: Batch;
  private readonly shield: Batch;
  private readonly all: Batch[];
  /** The same parts carved coarser, for everyone further off. */
  private readonly far: SoldierParts;
  /** The sculpted parts, for the soldiers nearest the eye. */
  private readonly near: {
    trunk: Batch;
    cuirass: Batch;
    pelvis: Batch;
    head: Batch;
    helm: Batch;
    upperArm: Batch;
    lowerArm: Batch;
    thigh: Batch;
    shin: Batch;
  };
  private readonly nearCap: number;
  /** The furthest a sculpted soldier is ever drawn, squared. */
  private readonly nearR2: number;
  /** Within this, squared, a soldier is drawn sculpted: set each frame from the one before. */
  private reach2: number;
  /** How far from the eye, squared, each soldier in view within `nearR2` stood this frame. */
  private readonly seen: Float32Array;
  private seenN = 0;
  private nearN = 0;
  private eyeX = 0;
  private eyeZ = 0;
  private lookX = 0;
  private lookZ = 0;

  constructor(scene: Scene, capacity: number) {
    const kit = buildSoldierKit();
    // Sculpted soldiers cost some twenty times the triangles of the simple ones: only the few
    // nearest in front of the eye are drawn so, and fewer where the sculpting itself is coarser.
    const coarse = sculptCoarseness() > 1;
    this.nearCap = Math.min(capacity, coarse ? 6 : 16);
    this.nearR2 = (coarse ? 24 : 34) ** 2;
    this.reach2 = this.nearR2;
    this.seen = new Float32Array(capacity);
    const fine = troopKit();
    const nb = (geometry: BufferGeometry, per: number, name: string): Batch =>
      new Batch(scene, geometry, this.nearCap * per, name, TROOP);
    this.near = {
      trunk: nb(fine.trunk, 1, 'soldier-trunk-near'),
      cuirass: nb(fine.cuirass, 1, 'soldier-cuirass-near'),
      pelvis: nb(fine.pelvis, 1, 'soldier-pelvis-near'),
      head: nb(fine.head, 1, 'soldier-head-near'),
      helm: nb(troopHelmGeometry(), 1, 'soldier-helm-near'),
      upperArm: nb(fine.upperArm, 2, 'soldier-upper-arm-near'),
      lowerArm: nb(fine.lowerArm, 2, 'soldier-lower-arm-near'),
      thigh: nb(fine.thigh, 2, 'soldier-thigh-near'),
      shin: nb(fine.shin, 2, 'soldier-shin-near'),
    };
    // Everyone else is the same sculpted man, carved several times coarser.
    const far = troopKit(FAR_COARSER);
    const fb = (geometry: BufferGeometry, per: number, name: string): Batch =>
      new Batch(scene, geometry, capacity * per, name, TROOP);
    this.far = {
      trunk: fb(far.trunk, 1, 'soldier-trunk'),
      cuirass: fb(far.cuirass, 1, 'soldier-cuirass'),
      pelvis: fb(far.pelvis, 1, 'soldier-pelvis'),
      head: fb(far.head, 1, 'soldier-head'),
      helm: fb(troopAttrs(kit.helm, 0.55), 1, 'soldier-helm'),
      upperArm: fb(far.upperArm, 2, 'soldier-upper-arm'),
      lowerArm: fb(far.lowerArm, 2, 'soldier-lower-arm'),
      thigh: fb(far.thigh, 2, 'soldier-thigh'),
      shin: fb(far.shin, 2, 'soldier-shin'),
    };
    this.sword = new Batch(scene, kit.sword, capacity, 'soldier-sword');
    this.spear = new Batch(scene, kit.spear, capacity, 'soldier-spear');
    this.bow = new Batch(scene, kit.bow, capacity, 'soldier-bow');
    this.shield = new Batch(scene, kit.shield, capacity, 'soldier-shield');
    this.all = [
      this.sword,
      this.spear,
      this.bow,
      this.shield,
      ...Object.values(this.far),
      ...Object.values(this.near),
    ];
  }

  /**
   * @param eyeX where the camera stands: the soldiers nearest it are drawn sculpted
   * @param lookX the way it looks, over the ground: those behind it are not
   */
  begin(eyeX = 0, eyeZ = 0, lookX = 0, lookZ = 0): void {
    for (const b of this.all) b.n = 0;
    this.nearN = 0;
    this.seenN = 0;
    this.eyeX = eyeX;
    this.eyeZ = eyeZ;
    const len = Math.hypot(lookX, lookZ);
    this.lookX = len > 1e-6 ? lookX / len : 0;
    this.lookZ = len > 1e-6 ? lookZ / len : 0;
  }

  /**
   * Draw one soldier.
   * @param m part matrices from solveSkeleton
   * @param gear GEAR flags
   * @param yaw facing, used to stand a carried spear upright
   */
  add(m: Matrix4[], tint: Tint, skin: Color, gear: number, yaw: number, scale: number): void {
    const at = m[P.Pelvis]!.elements;
    const dx = at[12]! - this.eyeX;
    const dz = at[14]! - this.eyeZ;
    const d2 = dx * dx + dz * dz;
    // a man more than a couple of paces behind the eye is out of the picture
    const inView = d2 < this.nearR2 && dx * this.lookX + dz * this.lookZ > -2;
    if (inView && this.seenN < this.seen.length) this.seen[this.seenN++] = d2;
    if (inView && this.nearN < this.nearCap && d2 <= this.reach2) {
      this.nearN++;
      const n = this.near;
      n.pelvis.push(m[P.Pelvis]!, tint.cloth);
      n.trunk.push(m[P.Torso]!, skin);
      n.cuirass.push(m[P.Torso]!, tint.armor);
      n.head.push(m[P.Head]!, skin);
      if (gear & GEAR.Helm) n.helm.push(m[P.Head]!, tint.crest);
      n.upperArm.push(m[P.UArmL]!, skin);
      n.upperArm.push(m[P.UArmR]!, skin);
      n.lowerArm.push(m[P.LArmL]!, skin);
      n.lowerArm.push(m[P.LArmR]!, skin);
      n.thigh.push(m[P.ThighL]!, tint.cloth);
      n.thigh.push(m[P.ThighR]!, tint.cloth);
      n.shin.push(m[P.ShinL]!, skin);
      n.shin.push(m[P.ShinR]!, skin);
    } else {
      const n = this.far;
      n.pelvis.push(m[P.Pelvis]!, tint.cloth);
      n.trunk.push(m[P.Torso]!, skin);
      n.cuirass.push(m[P.Torso]!, tint.armor);
      n.head.push(m[P.Head]!, skin);
      if (gear & GEAR.Helm) n.helm.push(m[P.Head]!, tint.crest);
      n.upperArm.push(m[P.UArmL]!, skin);
      n.upperArm.push(m[P.UArmR]!, skin);
      n.lowerArm.push(m[P.LArmL]!, skin);
      n.lowerArm.push(m[P.LArmR]!, skin);
      n.thigh.push(m[P.ThighL]!, tint.cloth);
      n.thigh.push(m[P.ThighR]!, tint.cloth);
      n.shin.push(m[P.ShinL]!, skin);
      n.shin.push(m[P.ShinR]!, skin);
    }
    if (gear & GEAR.Sword) this.sword.push(m[P.HandR]!, WHITE);
    if (gear & GEAR.Spear) {
      if (gear & GEAR.Levelled) {
        _m.multiplyMatrices(m[P.HandR]!, _spearLevel);
      } else {
        const e = m[P.HandR]!.elements;
        _m.makeRotationY(yaw);
        _m.scale(_scale.set(scale, scale, scale));
        _m.setPosition(e[12], e[13], e[14]);
      }
      this.spear.push(_m, WHITE);
    }
    if (gear & GEAR.Bow) {
      if (gear & GEAR.Aiming) {
        this.bow.push(m[P.HandL]!, WHITE);
      } else {
        _m.multiplyMatrices(m[P.HandL]!, _bowRest);
        this.bow.push(_m, WHITE);
      }
    }
    if (gear & GEAR.Shield) {
      _m.multiplyMatrices(m[P.Torso]!, _shield);
      this.shield.push(_m, tint.armor);
    }
  }

  end(): void {
    for (const b of this.all) b.flush();
    // The next frame sculpts those within the distance of the furthest that there is room for:
    // the soldiers come in no order, so without this the room would go to whoever came first.
    if (this.seenN > this.nearCap) {
      const d = this.seen.subarray(0, this.seenN).sort();
      this.reach2 = d[this.nearCap - 1]!;
    } else {
      this.reach2 = this.nearR2;
    }
  }
}

// ---------------------------------------------------------------------------
// Blob shadows: a soft dark disc under every soldier and horse. Cheap, and it
// works at any distance, unlike the shadow map that only covers the heroes.
// ---------------------------------------------------------------------------

function blobTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

export class BlobShadows {
  private readonly mesh: InstancedMesh;
  private readonly mat: Float32Array;
  private n = 0;

  constructor(scene: Scene, private readonly capacity: number) {
    const geo = new CircleGeometry(1, 10);
    geo.rotateX(-Math.PI / 2);
    const material = new MeshBasicMaterial({
      map: blobTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new InstancedMesh(geo, material, capacity);
    this.mesh.name = 'blob-shadows';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.renderOrder = 1;
    this.mat = this.mesh.instanceMatrix.array as Float32Array;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  begin(): void {
    this.n = 0;
  }

  add(x: number, y: number, z: number, radius: number, stretch = 1, yaw = 0): void {
    if (this.n >= this.capacity) return;
    const o = this.n * 16;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const m = this.mat;
    m[o] = c * radius;
    m[o + 1] = 0;
    m[o + 2] = -s * radius;
    m[o + 3] = 0;
    m[o + 4] = 0;
    m[o + 5] = 1;
    m[o + 6] = 0;
    m[o + 7] = 0;
    m[o + 8] = s * radius * stretch;
    m[o + 9] = 0;
    m[o + 10] = c * radius * stretch;
    m[o + 11] = 0;
    m[o + 12] = x;
    m[o + 13] = y + 0.04;
    m[o + 14] = z;
    m[o + 15] = 1;
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// The standing hosts on the horizon: one very cheap static figure, instanced
// in the thousands.
// ---------------------------------------------------------------------------

/** A spearman at attention in a host's colours, about 60 triangles. */
export function rankSoldierGeometry(tint: { armor: number; cloth: number; crest: number }): BufferGeometry {
  return merge([
    box(0.3, 0.86, 0.2, tint.cloth, { t: [0, 0.43, 0] }),
    box(0.42, 0.56, 0.24, tint.armor, { t: [0, 1.14, 0] }),
    ball(0.13, PAL.skinB, { t: [0, 1.56, 0] }, 0),
    ball(0.14, tint.crest, { t: [0, 1.62, -0.01], s: [1, 0.7, 1] }, 0),
    box(0.03, 2.5, 0.03, PAL.wood, { t: [-0.27, 1.25, 0.08] }),
    box(0.05, 0.2, 0.05, PAL.silver, { t: [-0.27, 2.58, 0.08] }),
    cyl(0.27, 0.27, 0.04, tint.armor, { t: [0.22, 1.12, 0.14], r: [Math.PI / 2, 0, 0] }, 6),
  ]);
}

/**
 * A spearman at attention for the front ranks of the standing hosts: the sculpted soldier, carved
 * coarse, posed once and baked into one painted shape in his host's colours.
 */
export function hostSoldierGeometry(tint: { armor: number; cloth: number; crest: number }, coarser = 5): BufferGeometry {
  // the same carving on every device: carved any coarser, the forearms are lost
  const kit = troopKit(coarser / sculptCoarseness());
  const simple = buildSoldierKit();
  const pose = new Pose();
  poseIdle(pose, 0.4, 'spear');
  const m = makeMatrices();
  solveSkeleton(pose, 0, 0, 0, 0, 1, m);
  const armor = new Color(tint.armor);
  const cloth = new Color(tint.cloth);
  const crest = new Color(tint.crest);
  const skin = new Color(PAL.skinB);
  const parts: BufferGeometry[] = [];
  const put = (src: BufferGeometry, at: Matrix4, c: Color): void => {
    const g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(at);
    const col = g.getAttribute('color');
    const t = g.getAttribute('tint');
    for (let i = 0; i < col.count; i++) {
      const k = t ? t.getX(i) : 1;
      col.setXYZ(i, col.getX(i) * (1 + (c.r - 1) * k), col.getY(i) * (1 + (c.g - 1) * k), col.getZ(i) * (1 + (c.b - 1) * k));
    }
    const out = new Geometry();
    out.setAttribute('position', g.getAttribute('position'));
    out.setAttribute('normal', g.getAttribute('normal'));
    out.setAttribute('color', col);
    parts.push(out);
  };
  put(kit.pelvis, m[P.Pelvis]!, cloth);
  put(kit.trunk, m[P.Torso]!, skin);
  put(kit.cuirass, m[P.Torso]!, armor);
  put(kit.head, m[P.Head]!, skin);
  put(simple.helm, m[P.Head]!, crest);
  put(kit.upperArm, m[P.UArmL]!, skin);
  put(kit.upperArm, m[P.UArmR]!, skin);
  put(kit.lowerArm, m[P.LArmL]!, skin);
  put(kit.lowerArm, m[P.LArmR]!, skin);
  put(kit.thigh, m[P.ThighL]!, cloth);
  put(kit.thigh, m[P.ThighR]!, cloth);
  put(kit.shin, m[P.ShinL]!, skin);
  put(kit.shin, m[P.ShinR]!, skin);
  const e = m[P.HandR]!.elements;
  put(simple.spear, new Matrix4().makeTranslation(e[12]!, e[13]!, e[14]!), WHITE);
  put(simple.shield, new Matrix4().multiplyMatrices(m[P.Torso]!, _shield), armor);
  const geo = merge(parts);
  for (const g of parts) g.dispose();
  return geo;
}

/** A tall standard for the standing hosts: pole and a plain flag in the host's colour. */
export function rankBannerGeometry(color: number, accent: number): BufferGeometry {
  return merge([
    box(0.09, 7.4, 0.09, PAL.woodDark, { t: [0, 3.7, 0] }),
    box(0.05, 2.1, 1.7, color, { t: [0, 6.1, -0.92] }),
    box(0.056, 0.26, 1.7, accent, { t: [0, 5.18, -0.92] }),
    box(0.056, 0.2, 1.7, accent, { t: [0, 7.05, -0.92] }),
    ball(0.16, PAL.gold, { t: [0, 7.5, 0] }, 0),
  ]);
}
