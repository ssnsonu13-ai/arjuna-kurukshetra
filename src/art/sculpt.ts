/**
 * Sculpting in code.
 *
 * A shape is described as a list of soft lumps of clay (ellipsoids, tapered
 * capsules, rounded boxes), each given in the frame of one bone of a skeleton
 * at rest, and each melting into what is already there. `carve` walks a grid
 * over that field and returns one continuous surface with smooth normals; every
 * vertex remembers which region it belongs to (skin, cloth, hair…) and which
 * bone its clay hung from, which is what skinning and painting need.
 *
 * There are no model files in the game: this is how the named figures get
 * bodies that are whole rather than assembled.
 */
import { Euler, Matrix4, Vector3 } from 'three';

export type V3 = readonly [number, number, number];

const ADD = 0;
const CUT = 1;
const PAINT = 2;

const BALL = 0;
const CONE = 1;
const BOX = 2;

interface Clay {
  kind: number;
  mode: number;
  bone: number;
  region: number;
  /** How far it melts into its neighbours, metres. */
  k: number;
  /** Rest-space point to local: q = M p - o. */
  m: Float64Array;
  ox: number;
  oy: number;
  oz: number;
  /** Ball radii, or the half-size of a box. */
  rx: number;
  ry: number;
  rz: number;
  round: number;
  /** Cone, in rest space. */
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  l2: number;
  rr: number;
  a2: number;
  il2: number;
  r1: number;
  r2: number;
  /** A sphere that holds it. */
  cx: number;
  cy: number;
  cz: number;
  R: number;
}

/** Fine relief added to the field near the surface (folds, scales, strands); positive sinks the surface. */
export type Detail = (region: number, bone: number, x: number, y: number, z: number) => number;

const _m = new Matrix4();
const _n = new Matrix4();
const _e = new Euler();
const _v = new Vector3();

/** A list of clay, written in bone frames and compiled against the skeleton's rest matrices. */
export class Sculpture {
  private readonly clay: Clay[] = [];
  private readonly inv: Matrix4[];

  /** @param rest world matrix of every bone in the pose the figure is sculpted in */
  constructor(private readonly rest: readonly Matrix4[]) {
    this.inv = rest.map((m) => m.clone().invert());
  }

  private blank(kind: number, mode: number, bone: number, region: number, k: number): Clay {
    return {
      kind,
      mode,
      bone,
      region,
      k: Math.max(1e-4, k),
      m: new Float64Array(9),
      ox: 0,
      oy: 0,
      oz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      round: 0,
      ax: 0,
      ay: 0,
      az: 0,
      bx: 0,
      by: 0,
      bz: 0,
      l2: 1,
      rr: 0,
      a2: 1,
      il2: 1,
      r1: 0,
      r2: 0,
      cx: 0,
      cy: 0,
      cz: 0,
      R: 0,
    };
  }

  private frame(c: Clay, bone: number, at: V3, rot?: V3): void {
    // local = (T(at) R(rot))^-1 * rest^-1
    _e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0);
    _m.makeRotationFromEuler(_e).setPosition(at[0], at[1], at[2]).invert();
    _n.multiplyMatrices(_m, this.inv[bone]!);
    const e = _n.elements;
    c.m[0] = e[0]!;
    c.m[1] = e[4]!;
    c.m[2] = e[8]!;
    c.m[3] = e[1]!;
    c.m[4] = e[5]!;
    c.m[5] = e[9]!;
    c.m[6] = e[2]!;
    c.m[7] = e[6]!;
    c.m[8] = e[10]!;
    c.ox = -e[12]!;
    c.oy = -e[13]!;
    c.oz = -e[14]!;
    _v.set(at[0], at[1], at[2]).applyMatrix4(this.rest[bone]!);
    c.cx = _v.x;
    c.cy = _v.y;
    c.cz = _v.z;
  }

  private push(c: Clay): this {
    this.clay.push(c);
    return this;
  }

  /** An ellipsoid. */
  ball(bone: number, region: number, at: V3, r: V3 | number, k = 0.02, rot?: V3, mode = ADD): this {
    const c = this.blank(BALL, mode, bone, region, k);
    this.frame(c, bone, at, rot);
    if (typeof r === 'number') c.rx = c.ry = c.rz = r;
    else {
      c.rx = r[0];
      c.ry = r[1];
      c.rz = r[2];
    }
    c.R = Math.max(c.rx, c.ry, c.rz);
    return this.push(c);
  }

  /** A capsule that tapers from radius `ra` at `a` to `rb` at `b`. */
  cone(bone: number, region: number, a: V3, ra: number, b: V3, rb: number, k = 0.02, mode = ADD): this {
    const c = this.blank(CONE, mode, bone, region, k);
    const rest = this.rest[bone]!;
    _v.set(a[0], a[1], a[2]).applyMatrix4(rest);
    c.ax = _v.x;
    c.ay = _v.y;
    c.az = _v.z;
    _v.set(b[0], b[1], b[2]).applyMatrix4(rest);
    c.bx = _v.x - c.ax;
    c.by = _v.y - c.ay;
    c.bz = _v.z - c.az;
    c.l2 = Math.max(1e-10, c.bx * c.bx + c.by * c.by + c.bz * c.bz);
    c.rr = ra - rb;
    c.a2 = c.l2 - c.rr * c.rr;
    c.il2 = 1 / c.l2;
    c.r1 = ra;
    c.r2 = rb;
    c.cx = c.ax + c.bx / 2;
    c.cy = c.ay + c.by / 2;
    c.cz = c.az + c.bz / 2;
    c.R = Math.sqrt(c.l2) / 2 + Math.max(ra, rb);
    return this.push(c);
  }

  /** A box with rounded edges. */
  box(bone: number, region: number, at: V3, half: V3, round = 0.01, k = 0.02, rot?: V3, mode = ADD): this {
    const c = this.blank(BOX, mode, bone, region, k);
    this.frame(c, bone, at, rot);
    c.rx = half[0];
    c.ry = half[1];
    c.rz = half[2];
    c.round = round;
    c.R = Math.hypot(half[0], half[1], half[2]) + round;
    return this.push(c);
  }

  cutBall(bone: number, at: V3, r: V3 | number, k = 0.01, rot?: V3): this {
    return this.ball(bone, 0, at, r, k, rot, CUT);
  }

  cutCone(bone: number, a: V3, ra: number, b: V3, rb: number, k = 0.01): this {
    return this.cone(bone, 0, a, ra, b, rb, k, CUT);
  }

  cutBox(bone: number, at: V3, half: V3, round = 0, k = 0.01, rot?: V3): this {
    return this.box(bone, 0, at, half, round, k, rot, CUT);
  }

  /** Recolour whatever surface lies inside an ellipsoid, without changing its shape. */
  paintBall(bone: number, region: number, at: V3, r: V3 | number, rot?: V3): this {
    return this.ball(bone, region, at, r, 0, rot, PAINT);
  }

  paintCone(bone: number, region: number, a: V3, ra: number, b: V3, rb: number): this {
    return this.cone(bone, region, a, ra, b, rb, 0, PAINT);
  }

  paintBox(bone: number, region: number, at: V3, half: V3, round = 0, rot?: V3): this {
    return this.box(bone, region, at, half, round, 0, rot, PAINT);
  }

  /** Turn the clay into a mesh on a grid of step `h` metres. */
  /** A new sculpture of only the clay that `keep` accepts (one bone's, say), in the same rest pose. */
  only(keep: (bone: number, region: number) => boolean): Sculpture {
    const s = new Sculpture(this.rest);
    for (const c of this.clay) if (keep(c.bone, c.region)) s.clay.push(c);
    return s;
  }

  /** Add all the clay of another sculpture made in the same rest pose. */
  and(other: Sculpture): this {
    for (const c of other.clay) this.clay.push(c);
    return this;
  }

  carve(h: number, detail?: Detail): Sculpted {
    return carve(this.clay, h, detail);
  }
}

function distance(c: Clay, x: number, y: number, z: number): number {
  if (c.kind === CONE) {
    const px = x - c.ax;
    const py = y - c.ay;
    const pz = z - c.az;
    const yy = px * c.bx + py * c.by + pz * c.bz;
    const zz = yy - c.l2;
    const qx = px * c.l2 - c.bx * yy;
    const qy = py * c.l2 - c.by * yy;
    const qz = pz * c.l2 - c.bz * yy;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = yy * yy * c.l2;
    const z2 = zz * zz * c.l2;
    const k = Math.sign(c.rr) * c.rr * c.rr * x2;
    if (Math.sign(zz) * c.a2 * z2 > k) return Math.sqrt(x2 + z2) * c.il2 - c.r2;
    if (Math.sign(yy) * c.a2 * y2 < k) return Math.sqrt(x2 + y2) * c.il2 - c.r1;
    return (Math.sqrt(x2 * c.a2 * c.il2) + yy * c.rr) * c.il2 - c.r1;
  }
  const m = c.m;
  const qx = m[0]! * x + m[1]! * y + m[2]! * z - c.ox;
  const qy = m[3]! * x + m[4]! * y + m[5]! * z - c.oy;
  const qz = m[6]! * x + m[7]! * y + m[8]! * z - c.oz;
  if (c.kind === BALL) {
    const ux = qx / c.rx;
    const uy = qy / c.ry;
    const uz = qz / c.rz;
    const k0 = Math.sqrt(ux * ux + uy * uy + uz * uz);
    const vx = ux / c.rx;
    const vy = uy / c.ry;
    const vz = uz / c.rz;
    const k1 = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (k1 < 1e-9) return -Math.min(c.rx, c.ry, c.rz);
    return (k0 * (k0 - 1)) / k1;
  }
  const dx = Math.abs(qx) - c.rx;
  const dy = Math.abs(qy) - c.ry;
  const dz = Math.abs(qz) - c.rz;
  const ex = Math.max(dx, 0);
  const ey = Math.max(dy, 0);
  const ez = Math.max(dz, 0);
  return Math.sqrt(ex * ex + ey * ey + ez * ez) + Math.min(Math.max(dx, dy, dz), 0) - c.round;
}

let hitRegion = 0;
let hitBone = 0;

function field(list: readonly Clay[], x: number, y: number, z: number): number {
  let d = 1e9;
  let region = 0;
  let bone = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i]!;
    const fx = x - c.cx;
    const fy = y - c.cy;
    const fz = z - c.cz;
    const far = Math.sqrt(fx * fx + fy * fy + fz * fz) - c.R;
    if (c.mode === ADD) {
      if (far > d + c.k) continue;
      const di = distance(c, x, y, z);
      if (di < d) {
        region = c.region;
        bone = c.bone;
      }
      const hh = Math.max(c.k - Math.abs(d - di), 0) / c.k;
      d = Math.min(d, di) - hh * hh * c.k * 0.25;
    } else if (c.mode === CUT) {
      if (far > c.k - d) continue;
      const di = -distance(c, x, y, z);
      const hh = Math.max(c.k - Math.abs(d - di), 0) / c.k;
      d = Math.max(d, di) + hh * hh * c.k * 0.25;
    } else {
      if (far > 0) continue;
      if (distance(c, x, y, z) < 0) region = c.region;
    }
  }
  hitRegion = region;
  hitBone = bone;
  return d;
}

export interface Sculpted {
  /** Vertex positions in the rest pose, metres. */
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  /** Region of every vertex. */
  region: Uint8Array;
  /** Bone whose clay each vertex came from. */
  bone: Uint8Array;
  /** The relief at each vertex: positive in a hollow, negative on a ridge. */
  relief: Float32Array;
  count: number;
}

/** Grid nodes along one side of a block; clay is sorted into blocks so that each sample tests only what is near it. */
const BLOCK = 6;

function carve(clay: readonly Clay[], h: number, detail?: Detail): Sculpted {
  let x0 = Infinity;
  let y0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let z1 = -Infinity;
  for (const c of clay) {
    if (c.mode !== ADD) continue;
    x0 = Math.min(x0, c.cx - c.R);
    y0 = Math.min(y0, c.cy - c.R);
    z0 = Math.min(z0, c.cz - c.R);
    x1 = Math.max(x1, c.cx + c.R);
    y1 = Math.max(y1, c.cy + c.R);
    z1 = Math.max(z1, c.cz + c.R);
  }
  const pad = 3 * h;
  x0 -= pad;
  y0 -= pad;
  z0 -= pad;
  const nx = Math.ceil((x1 + pad - x0) / h) + 1;
  const ny = Math.ceil((y1 + pad - y0) / h) + 1;
  const nz = Math.ceil((z1 + pad - z0) / h) + 1;
  const bx = Math.ceil(nx / BLOCK);
  const by = Math.ceil(ny / BLOCK);
  const bz = Math.ceil(nz / BLOCK);
  const lists: (Clay[] | undefined)[] = new Array<Clay[] | undefined>(bx * by * bz);
  const live = new Uint8Array(bx * by * bz);
  const side = BLOCK * h;
  for (const c of clay) {
    const R = c.R + c.k + 3.5 * h;
    const i0 = Math.max(0, Math.floor((c.cx - R - x0) / side));
    const i1 = Math.min(bx - 1, Math.floor((c.cx + R - x0) / side));
    const j0 = Math.max(0, Math.floor((c.cy - R - y0) / side));
    const j1 = Math.min(by - 1, Math.floor((c.cy + R - y0) / side));
    const k0 = Math.max(0, Math.floor((c.cz - R - z0) / side));
    const k1 = Math.min(bz - 1, Math.floor((c.cz + R - z0) / side));
    for (let k = k0; k <= k1; k++) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          // nearest point of the block to the sphere's centre
          const px = Math.max(x0 + i * side, Math.min(c.cx, x0 + (i + 1) * side));
          const py = Math.max(y0 + j * side, Math.min(c.cy, y0 + (j + 1) * side));
          const pz = Math.max(z0 + k * side, Math.min(c.cz, z0 + (k + 1) * side));
          const dx = px - c.cx;
          const dy = py - c.cy;
          const dz = pz - c.cz;
          if (dx * dx + dy * dy + dz * dz > R * R) continue;
          const b = i + bx * (j + by * k);
          (lists[b] ??= []).push(c);
          if (c.mode === ADD) live[b] = 1;
        }
      }
    }
  }

  const sample = (list: readonly Clay[], x: number, y: number, z: number): number => {
    let d = field(list, x, y, z);
    if (detail && d < 0.04 && d > -0.04) d += detail(hitRegion, hitBone, x, y, z);
    return d;
  };

  // --- the field on the grid ---
  const val = new Float32Array(nx * ny * nz).fill(1);
  for (let bk = 0; bk < bz; bk++) {
    for (let bj = 0; bj < by; bj++) {
      for (let bi = 0; bi < bx; bi++) {
        const b = bi + bx * (bj + by * bk);
        if (!live[b]) continue;
        const list = lists[b]!;
        const ke = Math.min(nz, (bk + 1) * BLOCK);
        const je = Math.min(ny, (bj + 1) * BLOCK);
        const ie = Math.min(nx, (bi + 1) * BLOCK);
        for (let k = bk * BLOCK; k < ke; k++) {
          for (let j = bj * BLOCK; j < je; j++) {
            let n = bi * BLOCK + nx * (j + ny * k);
            for (let i = bi * BLOCK; i < ie; i++) val[n++] = sample(list, x0 + i * h, y0 + j * h, z0 + k * h);
          }
        }
      }
    }
  }

  // --- one vertex in every cell the surface passes through ---
  const cx = nx - 1;
  const cy = ny - 1;
  const cz = nz - 1;
  const cellVertex = new Int32Array(cx * cy * cz).fill(-1);
  const pos: number[] = [];
  const cellOf: number[] = [];
  const corner = new Float32Array(8);
  const sx = nx;
  const sy = nx * ny;
  for (let k = 0; k < cz; k++) {
    for (let j = 0; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        const n = i + nx * (j + ny * k);
        const v0 = val[n]!;
        const v1 = val[n + 1]!;
        const v2 = val[n + sx]!;
        const v3 = val[n + sx + 1]!;
        const v4 = val[n + sy]!;
        const v5 = val[n + sy + 1]!;
        const v6 = val[n + sy + sx]!;
        const v7 = val[n + sy + sx + 1]!;
        const inside =
          (v0 < 0 ? 1 : 0) + (v1 < 0 ? 1 : 0) + (v2 < 0 ? 1 : 0) + (v3 < 0 ? 1 : 0) + (v4 < 0 ? 1 : 0) + (v5 < 0 ? 1 : 0) + (v6 < 0 ? 1 : 0) + (v7 < 0 ? 1 : 0);
        if (inside === 0 || inside === 8) continue;
        corner[0] = v0;
        corner[1] = v1;
        corner[2] = v2;
        corner[3] = v3;
        corner[4] = v4;
        corner[5] = v5;
        corner[6] = v6;
        corner[7] = v7;
        let ax = 0;
        let ay = 0;
        let az = 0;
        let count = 0;
        for (let a = 0; a < 8; a++) {
          for (let axis = 0; axis < 3; axis++) {
            const bit = 1 << axis;
            if (a & bit) continue;
            const b = a | bit;
            const va = corner[a]!;
            const vb = corner[b]!;
            if (va < 0 === vb < 0) continue;
            const t = va / (va - vb);
            ax += (a & 1) + (axis === 0 ? t : 0);
            ay += ((a >> 1) & 1) + (axis === 1 ? t : 0);
            az += ((a >> 2) & 1) + (axis === 2 ? t : 0);
            count++;
          }
        }
        cellVertex[i + cx * (j + cy * k)] = pos.length / 3;
        pos.push(x0 + (i + ax / count) * h, y0 + (j + ay / count) * h, z0 + (k + az / count) * h);
        cellOf.push(Math.floor(i / BLOCK) + bx * (Math.floor(j / BLOCK) + by * Math.floor(k / BLOCK)));
      }
    }
  }

  // --- settle every vertex onto the surface and read its normal there ---
  const count = pos.length / 3;
  const position = new Float32Array(pos);
  const normal = new Float32Array(count * 3);
  const region = new Uint8Array(count);
  const bone = new Uint8Array(count);
  const relief = new Float32Array(count);
  const eps = h * 0.4;
  for (let v = 0; v < count; v++) {
    const list = lists[cellOf[v]!] ?? [];
    let px = position[v * 3]!;
    let py = position[v * 3 + 1]!;
    let pz = position[v * 3 + 2]!;
    let gx = 0;
    let gy = 1;
    let gz = 0;
    for (let pass = 0; pass < 2; pass++) {
      // four samples at the corners of a tetrahedron give the value and the slope together
      const a = sample(list, px + eps, py - eps, pz - eps);
      const b = sample(list, px - eps, py - eps, pz + eps);
      const c = sample(list, px - eps, py + eps, pz - eps);
      const d = sample(list, px + eps, py + eps, pz + eps);
      gx = a - b - c + d;
      gy = -a - b + c + d;
      gz = -a + b - c + d;
      const len = Math.hypot(gx, gy, gz) || 1;
      gx /= len;
      gy /= len;
      gz /= len;
      const mean = Math.max(-h, Math.min(h, (a + b + c + d) / 4));
      px -= gx * mean;
      py -= gy * mean;
      pz -= gz * mean;
    }
    position[v * 3] = px;
    position[v * 3 + 1] = py;
    position[v * 3 + 2] = pz;
    normal[v * 3] = gx;
    normal[v * 3 + 1] = gy;
    normal[v * 3 + 2] = gz;
    field(list, px, py, pz);
    region[v] = hitRegion;
    bone[v] = hitBone;
    if (detail) relief[v] = detail(hitRegion, hitBone, px, py, pz);
  }

  // --- a quad across every grid edge the surface cuts ---
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      const t = b;
      b = d;
      d = t;
    }
    // split along the shorter diagonal
    const acx = position[a * 3]! - position[c * 3]!;
    const acy = position[a * 3 + 1]! - position[c * 3 + 1]!;
    const acz = position[a * 3 + 2]! - position[c * 3 + 2]!;
    const bdx = position[b * 3]! - position[d * 3]!;
    const bdy = position[b * 3 + 1]! - position[d * 3 + 1]!;
    const bdz = position[b * 3 + 2]! - position[d * 3 + 2]!;
    if (acx * acx + acy * acy + acz * acz <= bdx * bdx + bdy * bdy + bdz * bdz) idx.push(a, b, c, a, c, d);
    else idx.push(a, b, d, b, c, d);
  };
  const cell = (i: number, j: number, k: number): number => cellVertex[i + cx * (j + cy * k)]!;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const n = i + nx * (j + ny * k);
        const s = val[n]! < 0;
        if (i < cx && j > 0 && j < cy && k > 0 && k < cz && s !== val[n + 1]! < 0) {
          quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !s);
        }
        if (j < cy && i > 0 && i < cx && k > 0 && k < cz && s !== val[n + sx]! < 0) {
          quad(cell(i - 1, j, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i - 1, j, k), s);
        }
        if (k < cz && i > 0 && i < cx && j > 0 && j < cy && s !== val[n + sy]! < 0) {
          quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !s);
        }
      }
    }
  }

  return { position, normal, index: new Uint32Array(idx), region, bone, relief, count };
}

/** The same sculpture seen in a mirror (x to -x), for the other hand. */
export function mirrored(s: Sculpted): Sculpted {
  const position = new Float32Array(s.position);
  const normal = new Float32Array(s.normal);
  for (let i = 0; i < s.count; i++) {
    position[i * 3] = -position[i * 3]!;
    normal[i * 3] = -normal[i * 3]!;
  }
  const index = new Uint32Array(s.index.length);
  for (let i = 0; i < index.length; i += 3) {
    index[i] = s.index[i]!;
    index[i + 1] = s.index[i + 2]!;
    index[i + 2] = s.index[i + 1]!;
  }
  return { ...s, position, normal, index };
}
