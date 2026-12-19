/**
 * Hero figures. Soldiers are drawn by instancing (soldiers.ts); the handful of
 * named heroes each get their own meshes, driven by the same skeleton, plus a
 * bow whose string and nocked arrow follow the draw.
 */
import { type ClipPose, applyClip, mask } from './clips';
import {
  Bone,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { clamp, lerp } from '../core/math';
import { bodyGeometry, cuirassGeometry, eyeGeometry, handGeometry, headGeometry, restInverses } from './body';
import { BodyHull, Strand, type StrandSpec } from './cloth';
import { buildFigure, headStyleOf, paintOf, type Look } from './figures';
import { PAL } from './palette';
import { BODY, BODY_PART_COUNT, P, Pose, makeMatrices, solveSkeleton } from './skeleton';
import { arrowGeometry, bowGeometry, type BowStyle } from './weapons';

/** One material for every painted (vertex-coloured) model in the game. */
export const PAINT = new MeshLambertMaterial({ vertexColors: true });

/**
 * The material of the named figures. On top of the painted colour it reads a
 * `shine` from each vertex (skin has a little, cloth none, gold and gems a
 * lot), and it lifts the edges of a figure with the light of the sky, so that
 * a hero stands clear of the ground behind him.
 */
export const HERO = new MeshPhongMaterial({ vertexColors: true, shininess: 36, specular: 0xfff1cf });
type Shader = Parameters<MeshPhongMaterial['onBeforeCompile']>[0];

function heroLight(shader: Shader): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vShine;')
    .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength = vShine;')
    .replace(
      '#include <opaque_fragment>',
      [
        'float heroRim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);',
        'outgoingLight += (reflectedLight.indirectDiffuse * 0.55 + reflectedLight.directDiffuse * 0.1) * heroRim;',
        '#include <opaque_fragment>',
      ].join('\n'),
    );
}
HERO.onBeforeCompile = heroLight;
HERO.customProgramCacheKey = () => 'hero-1';

/**
 * The material of the common soldiers near the eye: the heroes' light, on instanced parts. A part
 * takes its colour from its instance (a host's cloth, its armour, a man's skin) only as far as its
 * `tint` says, so that his hair and his eyes keep their own.
 */
export const TROOP = new MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0xfff1cf });
TROOP.onBeforeCompile = (shader) => {
  heroLight(shader);
  shader.vertexShader = shader.vertexShader
    .replace('attribute float shine;', 'attribute float shine;\nattribute float tint;')
    .replace(
      '#include <color_vertex>',
      [
        'vColor = vec4( 1.0 );',
        'vColor.rgb *= color;',
        '#ifdef USE_INSTANCING_COLOR',
        'vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, tint );',
        '#endif',
      ].join('\n'),
    );
};
TROOP.customProgramCacheKey = () => 'troop-1';
const STRING_MAT = new MeshBasicMaterial({ color: 0xf4ecd8 });

interface Attachment {
  obj: Object3D;
  part: number;
  local: Matrix4;
}

export class HeroRig {
  readonly group = new Group();
  /** The pose that is drawn. Animation code blends into it. */
  readonly pose = new Pose();
  /** Scratch pose for animation code to build a target in. */
  readonly scratch = new Pose();
  readonly m = makeMatrices();
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  readonly scale: number;
  /** Motion capture to play over the coded pose, if any, and how much of it each part takes. */
  clipPose: ClipPose | null = null;
  readonly clipMask = mask(0);
  /** The clip pose is movement to lay over the coded pose (sampleMovement), not a pose to take. */
  clipAdditive = false;
  /** What he wears, one mesh per body part. */
  private readonly meshes: Mesh[] = [];
  /** Head, hands and cuirass: rigid pieces that ride on one bone each. */
  private readonly rigid: { mesh: Mesh; part: number }[] = [];
  private readonly body: SkinnedMesh;
  private readonly bones: Bone[] = [];
  private readonly bounds = new Sphere();
  private readonly attachments: Attachment[] = [];
  private readonly strands: Strand[] = [];
  private readonly hull = new BodyHull();

  /** Every hero figure made, so their cloth can be stepped once a frame. */
  private static readonly all = new Set<HeroRig>();

  /** Swing every visible figure's hair and cloth after the frame's poses are solved. */
  static stepAll(dt: number, time: number): void {
    for (const rig of HeroRig.all) {
      if (rig.strands.length === 0 || !rig.group.parent || !rig.group.visible) continue;
      rig.hull.update(rig.m, rig.scale);
      for (const s of rig.strands) s.step(rig.m, dt, time, rig.hull.capsules);
    }
  }

  constructor(look: Look, scale = 1, shadows = true) {
    this.scale = scale;
    const paint = paintOf(look);

    // the body: one skin over the skeleton's bones
    for (let i = 0; i < BODY_PART_COUNT; i++) this.bones.push(new Bone());
    this.body = new SkinnedMesh(bodyGeometry(paint), HERO);
    this.body.bind(new Skeleton(this.bones, restInverses().slice(0, BODY_PART_COUNT)), new Matrix4());
    this.body.matrixAutoUpdate = false;
    this.body.castShadow = shadows;
    // the skin moves with the bones, so the mesh's own bounds are kept by hand (see solve)
    this.body.boundingSphere = this.bounds;
    this.group.add(this.body);

    const piece = (geometry: BufferGeometry, part: number): void => {
      const mesh = new Mesh(geometry, HERO);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = shadows;
      this.rigid.push({ mesh, part });
      this.group.add(mesh);
    };
    piece(headGeometry(paint, headStyleOf(look)), P.Head);
    piece(eyeGeometry(), P.Head);
    piece(handGeometry(paint, true), P.LArmL);
    piece(handGeometry(paint, false), P.LArmR);
    if (look.armor !== undefined) piece(cuirassGeometry(paint), P.Torso);

    const geos = buildFigure(look);
    for (let i = 0; i < BODY_PART_COUNT; i++) {
      const mesh = new Mesh(geos[i], HERO);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = shadows;
      mesh.visible = worn(mesh.geometry);
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    for (const spec of strandsFor(look)) {
      const strand = new Strand(spec, scale, shadows);
      this.strands.push(strand);
      this.group.add(strand.mesh);
    }
    HeroRig.all.add(this);
  }

  /** Lay hair and cloth along their resting lines (after the figure is placed somewhere new). */
  settleCloth(): void {
    for (const s of this.strands) s.reset();
  }

  /** Replace for good what one body part wears. */
  setPart(index: number, geometry: BufferGeometry): void {
    const mesh = this.meshes[index];
    if (!mesh) return;
    mesh.geometry.dispose();
    mesh.geometry = geometry;
    mesh.visible = worn(geometry);
  }

  /**
   * Put something else on a body part and hand back what it wore, which the
   * caller keeps (the diadem falls on the seventeenth day, and is worn again
   * when an earlier day is replayed).
   */
  swapPart(index: number, geometry: BufferGeometry): BufferGeometry | null {
    const mesh = this.meshes[index];
    if (!mesh) return null;
    const old = mesh.geometry;
    mesh.geometry = geometry;
    mesh.visible = worn(geometry);
    return old;
  }

  /** Rigidly attach an object to a body part (or to a hand). */
  attach(obj: Object3D, part: number, local: Matrix4 = new Matrix4()): void {
    obj.matrixAutoUpdate = false;
    this.attachments.push({ obj, part, local });
    this.group.add(obj);
  }

  setPosition(x: number, y: number, z: number, yaw: number): void {
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
  }

  /** Turn the current pose into matrices and move the body and all it wears. */
  solve(): void {
    solveSkeleton(this.pose, this.x, this.y, this.z, this.yaw, this.scale, this.m);
    if (this.clipPose && this.clipMask.some((k) => k > 0)) {
      applyClip(this.m, this.clipPose, this.clipMask, this.x, this.y, this.z, this.yaw, this.scale, this.clipAdditive);
    }
    for (let i = 0; i < BODY_PART_COUNT; i++) {
      this.bones[i]!.matrixWorld.copy(this.m[i]!);
      const mesh = this.meshes[i]!;
      mesh.matrix.copy(this.m[i]!);
      mesh.matrixWorldNeedsUpdate = true;
    }
    for (const r of this.rigid) {
      r.mesh.matrix.copy(this.m[r.part]!);
      r.mesh.matrixWorldNeedsUpdate = true;
    }
    const pe = this.m[P.Pelvis]!.elements;
    this.bounds.center.set(pe[12]!, pe[13]!, pe[14]!);
    this.bounds.radius = 1.5 * this.scale;
    for (const a of this.attachments) {
      a.obj.matrix.multiplyMatrices(this.m[a.part]!, a.local);
      a.obj.matrixWorldNeedsUpdate = true;
    }
  }

  partPosition(part: number, out: Vector3): Vector3 {
    const e = this.m[part]!.elements;
    return out.set(e[12], e[13], e[14]);
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }

  get visible(): boolean {
    return this.group.visible;
  }
}

/** Whether a part's geometry holds anything to draw. */
function worn(geometry: BufferGeometry): boolean {
  return (geometry.getAttribute('position')?.count ?? 0) > 0;
}

/** The hair and cloth that swing on a figure of this look. */
function strandsFor(look: Look): StrandSpec[] {
  const out: StrandSpec[] = [];
  if (look.longHair) {
    out.push({
      part: P.Head,
      at: [0, 0.07, -0.1],
      across: [1, 0, 0],
      hang: [0, -1, -0.3],
      length: 0.42,
      width: 0.17,
      widthTip: 0.05,
      color: look.hair,
      stiffness: 0.22,
      keep: 0.9,
    });
  }
  if (look.headgear === 'kirita' || look.headgear === 'crown') {
    // silk streamers tied behind the crown
    for (const side of [-1, 1]) {
      out.push({
        part: P.Head,
        at: [0.05 * side, 0.22, -0.1],
        across: [1, 0, 0.3 * side],
        hang: [0.25 * side, -0.55, -1],
        length: 0.36,
        width: 0.04,
        widthTip: 0.028,
        color: 0xb3262e,
        tipColor: PAL.gold,
        stiffness: 0.05,
        keep: 0.95,
        segments: 4,
      });
    }
  }
  if (look.sash !== undefined) {
    // the ends of the waist-cloth, knotted at the back
    for (const side of [-1, 1]) {
      out.push({
        part: P.Pelvis,
        at: [0.06 * side, 0.04, -0.17],
        across: [1, 0, 0],
        hang: [0.15 * side, -1, -0.18],
        length: side > 0 ? 0.52 : 0.42,
        width: 0.085,
        widthTip: 0.07,
        color: look.sash,
        tipColor: look.trim,
        stiffness: 0.08,
      });
    }
  }
  // the front pleats of the dhoti
  out.push({
    part: P.Pelvis,
    at: [0, -0.06, 0.19],
    across: [1, 0, 0],
    hang: [0, -1, 0.1],
    length: 0.46,
    width: 0.12,
    widthTip: 0.16,
    color: look.dhoti,
    stiffness: 0.18,
    segments: 4,
  });
  if (look.uttariya !== undefined) {
    for (const side of [-1, 1]) {
      out.push({
        part: P.Torso,
        at: [0.15 * side, 0.46, 0.06],
        across: [1, 0, 0],
        hang: [0.1 * side, -1, 0.25],
        length: 0.6,
        width: 0.1,
        widthTip: 0.09,
        color: look.uttariya,
        stiffness: 0.1,
      });
    }
  }
  return out;
}

/** How far the string travels from brace to full draw, metres. */
export const PULL_MAX = 0.52;

const _a = new Vector3();
const _b = new Vector3();
const _d = new Vector3();
const _yAxis = new Vector3(0, 1, 0);
const _side = new Vector3();

/** Stretch a unit cylinder (height 1 along Y) between two points given in its parent's space. */
function stretch(mesh: Mesh, ax: number, ay: number, az: number, bx: number, by: number, bz: number, thick: number): void {
  _a.set(ax, ay, az);
  _b.set(bx, by, bz);
  _d.subVectors(_b, _a);
  const len = Math.max(1e-5, _d.length());
  _d.multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(_yAxis, _d);
  mesh.position.addVectors(_a, _b).multiplyScalar(0.5);
  mesh.scale.set(thick, len, thick);
}

export class Bow {
  readonly group = new Group();
  readonly style: BowStyle;
  private readonly limbs: Mesh;
  private readonly sTop: Mesh;
  private readonly sBot: Mesh;
  private readonly arrow: Mesh;

  constructor(style: BowStyle, shadows = true) {
    this.style = style;
    this.group.matrixAutoUpdate = false;
    this.limbs = new Mesh(bowGeometry(style), PAINT);
    this.limbs.castShadow = shadows;
    const strand = new CylinderGeometry(1, 1, 1, 4, 1);
    this.sTop = new Mesh(strand, STRING_MAT);
    this.sBot = new Mesh(strand, STRING_MAT);
    this.arrow = new Mesh(arrowGeometry(), PAINT);
    this.arrow.visible = false;
    this.group.add(this.limbs, this.sTop, this.sBot, this.arrow);
    this.setDraw(0, false);
  }

  /**
   * Put the bow in the world.
   * @param pos the grip
   * @param forward unit vector the belly faces (the way the arrow flies)
   * @param up unit vector along the upper limb, perpendicular to `forward`
   */
  place(pos: Vector3, forward: Vector3, up: Vector3, scale: number): void {
    _side.crossVectors(up, forward);
    const e = this.group.matrix.elements;
    e[0] = _side.x * scale;
    e[1] = _side.y * scale;
    e[2] = _side.z * scale;
    e[3] = 0;
    e[4] = up.x * scale;
    e[5] = up.y * scale;
    e[6] = up.z * scale;
    e[7] = 0;
    e[8] = forward.x * scale;
    e[9] = forward.y * scale;
    e[10] = forward.z * scale;
    e[11] = 0;
    e[12] = pos.x;
    e[13] = pos.y;
    e[14] = pos.z;
    e[15] = 1;
    this.group.matrixWorldNeedsUpdate = true;
  }

  /** @param pull metres the nock is drawn back from brace */
  setDraw(pull: number, showArrow: boolean): void {
    const k = pull / PULL_MAX;
    // Fake the bend of the limbs: the tips come in and back as the string is drawn.
    const sy = 1 - 0.09 * k;
    const sz = 1 + 1.1 * k;
    this.limbs.scale.set(1, sy, sz);
    const tipY = this.style.half * sy;
    const tipZ = -this.style.brace * sz;
    const nockZ = -this.style.brace - pull;
    stretch(this.sTop, 0, tipY, tipZ, 0, 0, nockZ, 0.0045);
    stretch(this.sBot, 0, -tipY, tipZ, 0, 0, nockZ, 0.0045);
    this.arrow.visible = showArrow;
    this.arrow.position.set(0, 0, nockZ);
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }
}

const _hl = new Vector3();
const _hr = new Vector3();
const _fwd = new Vector3();
const _up = new Vector3();
const _aimUp = new Vector3();
const _anchor = new Vector3();
const _grip = new Vector3();
const _shoulder = new Vector3();
const _v = new Vector3();
const _nock = new Vector3();

/**
 * Solve a hero's pose and place the bow in the bow hand.
 *
 * With `k` = 0 the bow simply rides in the left fist. As `k` rises to 1 the
 * figure turns side-on, the bow arm reaches along `dir`, and the string hand
 * is carried back to the cheek by `draw` (0..1); both arms are placed by
 * reach-solving so the arrow really does lie along the line of the shot.
 *
 * The rig's `pose` must already hold the base (legs, stance) pose.
 */
export function solveArcher(rig: HeroRig, bow: Bow, dir: Vector3, draw: number, k: number): void {
  const p = rig.pose;
  const s = rig.scale;
  const aiming = k > 0.001;
  if (aiming) {
    const pitch = Math.asin(clamp(dir.y, -1, 1));
    p.torsoYaw = lerp(p.torsoYaw, -1.2, k);
    p.headYaw = lerp(p.headYaw, 1.12, k);
    p.torsoRoll = lerp(p.torsoRoll, pitch * 0.5, k);
    p.torsoPitch = lerp(p.torsoPitch, 0, k);
    p.headPitch = lerp(p.headPitch, -pitch * 0.55, k);
  }
  p.ikL = false;
  p.ikR = false;
  rig.solve();

  const hm = rig.m[P.HandL]!.elements;
  _hl.set(hm[12], hm[13], hm[14]);
  _fwd.set(hm[8], hm[9], hm[10]).normalize();
  _up.set(hm[4], hm[5], hm[6]).normalize();
  // A motion-captured fist grips the bow across the palm: the stave runs where
  // the thumb points and the arrow where the fingers do.
  const mc = rig.clipPose ? rig.clipMask[P.HandL]! : 0;
  if (mc > 0) {
    _v.set(hm[8], hm[9], hm[10]).normalize();
    _up.lerp(_v, mc);
    _v.set(-hm[4], -hm[5], -hm[6]).normalize();
    _fwd.lerp(_v, mc);
    _up.normalize();
    _fwd.addScaledVector(_up, -_fwd.dot(_up)).normalize();
  }

  if (aiming) {
    rig.partPosition(P.HandR, _hr);
    // The nock comes back to the right cheek at full draw.
    _anchor.set(-0.105, 0.085, 0.02).applyMatrix4(rig.m[P.Head]!);
    _grip.copy(_anchor).addScaledVector(dir, (bow.style.brace + PULL_MAX) * s);
    _shoulder.set(BODY.shoulderX, BODY.shoulderY, 0).applyMatrix4(rig.m[P.Torso]!);
    _v.subVectors(_grip, _shoulder);
    const reach = (BODY.upperArm + BODY.lowerArm - 0.006) * s;
    const d = _v.length();
    if (d > reach) _grip.copy(_shoulder).addScaledVector(_v, reach / d);
    _hl.lerp(_grip, k);
    p.ikL = true;
    p.lTarget.copy(_hl);
    p.lPole.set(0, -1, 0);
    _nock.copy(_hl).addScaledVector(dir, -(bow.style.brace + PULL_MAX * draw) * s);
    _hr.lerp(_nock, k);
    p.ikR = true;
    p.rTarget.copy(_hr);
    p.rPole.set(-dir.x, 0.45, -dir.z);
    rig.solve();
    p.ikL = false;
    p.ikR = false;

    _aimUp.set(0, 1, 0).addScaledVector(dir, -dir.y);
    if (_aimUp.lengthSq() < 1e-6) _aimUp.set(-Math.sin(rig.yaw), 0, -Math.cos(rig.yaw));
    _aimUp.normalize();
    _fwd.lerp(dir, k).normalize();
    _up.lerp(_aimUp, k);
    _up.addScaledVector(_fwd, -_up.dot(_fwd));
    if (_up.lengthSq() < 1e-6) _up.copy(_aimUp);
    _up.normalize();
  }
  bow.place(_hl, _fwd, _up, s);
  bow.setDraw(aiming ? PULL_MAX * draw * k : 0, aiming && k > 0.5);
}
