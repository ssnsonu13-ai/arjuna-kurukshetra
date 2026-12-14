/**
 * Secondary motion for the named heroes: hair, the ends of a sash, the front
 * pleats of a dhoti, the streamers of a crown. Each is a short chain of
 * points integrated with Verlet steps, held at one end by a body part,
 * pulled toward a resting direction, swung by the body's motion and the wind,
 * and kept out of the body by a few capsules. It is drawn as a ribbon.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  Vector3,
  type Matrix4,
} from 'three';
import { P } from './skeleton';

const CLOTH = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });

export interface StrandSpec {
  /** Body part that holds the root. */
  part: number;
  /** Root position in the part's frame (before the figure's scale). */
  at: readonly [number, number, number];
  /** Which way the ribbon's width lies, in the part's frame. */
  across: readonly [number, number, number];
  /** Which way it hangs when nothing moves, in the part's frame. */
  hang: readonly [number, number, number];
  length: number;
  width: number;
  widthTip: number;
  color: number;
  tipColor?: number;
  /** 0..1: how strongly it keeps to its resting line (hair more, silk less). */
  stiffness: number;
  /** Fraction of velocity kept per step at 60 Hz. */
  keep?: number;
  segments?: number;
}

interface Capsule {
  a: Vector3;
  b: Vector3;
  r: number;
}

const _a = new Vector3();
const _b = new Vector3();
const _d = new Vector3();
const _rest = new Vector3();
const _side = new Vector3();
const _wind = new Vector3();
const GRAVITY = -9.8;

function transformDir(m: Matrix4, x: number, y: number, z: number, out: Vector3): Vector3 {
  const e = m.elements;
  out.set(e[0]! * x + e[4]! * y + e[8]! * z, e[1]! * x + e[5]! * y + e[9]! * z, e[2]! * x + e[6]! * y + e[10]! * z);
  return out;
}

function transformPoint(m: Matrix4, x: number, y: number, z: number, out: Vector3): Vector3 {
  transformDir(m, x, y, z, out);
  const e = m.elements;
  return out.set(out.x + e[12]!, out.y + e[13]!, out.z + e[14]!);
}

/** Push p out of the capsule a-b of radius r. */
function pushOut(p: Vector3, c: Capsule): void {
  _d.subVectors(c.b, c.a);
  const len2 = _d.lengthSq();
  let t = len2 > 1e-8 ? _a.subVectors(p, c.a).dot(_d) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  _b.copy(c.a).addScaledVector(_d, t);
  _a.subVectors(p, _b);
  const dist = _a.length();
  if (dist < c.r) {
    if (dist < 1e-5) _a.set(0, 0, -1);
    else _a.multiplyScalar(1 / dist);
    p.copy(_b).addScaledVector(_a, c.r);
  }
}

export class Strand {
  readonly mesh: Mesh;
  private readonly pts: Vector3[] = [];
  private readonly prev: Vector3[] = [];
  private readonly seg: number;
  private readonly n: number;
  private readonly geo: BufferGeometry;
  private readonly pos: Float32Array;
  private fresh = true;
  private readonly phase = Math.random() * 10;

  constructor(
    private readonly spec: StrandSpec,
    private readonly scale: number,
    shadows: boolean,
  ) {
    this.n = spec.segments ?? 5;
    this.seg = (spec.length * scale) / this.n;
    for (let i = 0; i <= this.n; i++) {
      this.pts.push(new Vector3());
      this.prev.push(new Vector3());
    }
    const count = (this.n + 1) * 2;
    this.pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c0 = new Color(spec.color);
    const c1 = new Color(spec.tipColor ?? spec.color);
    const c = new Color();
    for (let i = 0; i <= this.n; i++) {
      c.copy(c0).lerp(c1, i / this.n);
      // a touch darker at the root, where it is shaded by the body
      const k = 0.78 + 0.22 * Math.min(1, i / 2);
      for (let s = 0; s < 2; s++) {
        const j = (i * 2 + s) * 3;
        col[j] = c.r * k;
        col[j + 1] = c.g * k;
        col[j + 2] = c.b * k;
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < this.n; i++) {
      const q = i * 2;
      idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
    this.geo = new BufferGeometry();
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(col, 3));
    this.geo.setIndex(idx);
    this.mesh = new Mesh(this.geo, CLOTH);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Lay it along its resting line (after a teleport or a cut). */
  reset(): void {
    this.fresh = true;
  }

  step(m: Matrix4[], dt: number, time: number, capsules: readonly Capsule[]): void {
    const s = this.spec;
    const pm = m[s.part]!;
    const sc = this.scale;
    const root = this.pts[0]!;
    transformPoint(pm, s.at[0], s.at[1], s.at[2], _a);
    transformDir(pm, s.hang[0], s.hang[1], s.hang[2], _rest).normalize();
    // a big jump means the figure was placed, not moved: start again
    if (this.fresh || root.distanceToSquared(_a) > 4) {
      for (let i = 0; i <= this.n; i++) {
        this.pts[i]!.copy(_a).addScaledVector(_rest, this.seg * i);
        this.prev[i]!.copy(this.pts[i]!);
      }
      this.fresh = false;
    }
    root.copy(_a);
    this.prev[0]!.copy(_a);

    const h = Math.min(dt, 1 / 30);
    if (h > 0) {
      const keep = Math.pow(s.keep ?? 0.94, h * 60);
      const g = GRAVITY * h * h;
      // a light breeze across the plain, gusting
      const gust = 0.5 + 0.5 * Math.sin(time * 0.7 + this.phase);
      _wind.set(0.8, 0, 0.6).multiplyScalar((0.6 + 1.6 * gust) * h * h);
      const pull = 1 - Math.pow(1 - s.stiffness, h * 60);
      for (let i = 1; i <= this.n; i++) {
        const p = this.pts[i]!;
        const q = this.prev[i]!;
        const vx = (p.x - q.x) * keep;
        const vy = (p.y - q.y) * keep;
        const vz = (p.z - q.z) * keep;
        q.copy(p);
        p.x += vx + _wind.x;
        p.y += vy + g;
        p.z += vz + _wind.z;
        // toward the resting line, measured from the root
        _b.copy(root).addScaledVector(_rest, this.seg * i);
        p.lerp(_b, pull * (0.35 + 0.65 * (1 - i / this.n)));
      }
      for (let iter = 0; iter < 3; iter++) {
        for (let i = 1; i <= this.n; i++) {
          const a = this.pts[i - 1]!;
          const b = this.pts[i]!;
          _d.subVectors(b, a);
          const len = _d.length() || 1e-6;
          b.copy(a).addScaledVector(_d, this.seg / len);
        }
        for (let i = 1; i <= this.n; i++) for (const c of capsules) pushOut(this.pts[i]!, c);
      }
    }

    // ribbon: width across the holding part's frame, tapering to the tip
    transformDir(pm, s.across[0], s.across[1], s.across[2], _side).normalize();
    for (let i = 0; i <= this.n; i++) {
      const w = (s.width + (s.widthTip - s.width) * (i / this.n)) * 0.5 * sc;
      const p = this.pts[i]!;
      const j = i * 6;
      this.pos[j] = p.x - _side.x * w;
      this.pos[j + 1] = p.y - _side.y * w;
      this.pos[j + 2] = p.z - _side.z * w;
      this.pos[j + 3] = p.x + _side.x * w;
      this.pos[j + 4] = p.y + _side.y * w;
      this.pos[j + 5] = p.z + _side.z * w;
    }
    (this.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/** Capsules a figure's cloth must stay outside of, rebuilt from its matrices each step. */
export class BodyHull {
  readonly capsules: Capsule[] = [
    { a: new Vector3(), b: new Vector3(), r: 0.2 },
    { a: new Vector3(), b: new Vector3(), r: 0.11 },
    { a: new Vector3(), b: new Vector3(), r: 0.11 },
    { a: new Vector3(), b: new Vector3(), r: 0.13 },
  ];

  update(m: Matrix4[], scale: number): void {
    const [torso, thighL, thighR, head] = this.capsules as [Capsule, Capsule, Capsule, Capsule];
    transformPoint(m[P.Torso]!, 0, 0.08, -0.02, torso.a);
    transformPoint(m[P.Torso]!, 0, 0.42, -0.02, torso.b);
    torso.r = 0.17 * scale;
    transformPoint(m[P.ThighL]!, 0, 0, 0, thighL.a);
    transformPoint(m[P.ThighL]!, 0, -0.42, 0, thighL.b);
    transformPoint(m[P.ThighR]!, 0, 0, 0, thighR.a);
    transformPoint(m[P.ThighR]!, 0, -0.42, 0, thighR.b);
    thighL.r = thighR.r = 0.1 * scale;
    transformPoint(m[P.Head]!, 0, 0.08, 0, head.a);
    transformPoint(m[P.Head]!, 0, 0.17, 0, head.b);
    head.r = 0.11 * scale;
  }
}
