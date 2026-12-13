/**
 * Tiny procedural-modelling kit. Every model in the game is assembled from
 * painted primitives that are merged into a handful of meshes; there are no
 * imported model or texture files.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type ColorRepresentation,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _s = new Vector3();
const _c = new Color();

export interface Xf {
  /** Translation. */
  t?: readonly [number, number, number];
  /** Euler rotation in radians (XYZ order). */
  r?: readonly [number, number, number];
  /** Scale. */
  s?: readonly [number, number, number];
}

/** Strip to position + normal, un-index, and give every vertex one colour. */
function finish(geo: BufferGeometry, color: ColorRepresentation, xf?: Xf): BufferGeometry {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  if (xf) {
    _p.set(xf.t?.[0] ?? 0, xf.t?.[1] ?? 0, xf.t?.[2] ?? 0);
    _e.set(xf.r?.[0] ?? 0, xf.r?.[1] ?? 0, xf.r?.[2] ?? 0);
    _q.setFromEuler(_e);
    _s.set(xf.s?.[0] ?? 1, xf.s?.[1] ?? 1, xf.s?.[2] ?? 1);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
  }
  g = paint(g, color);
  return g;
}

/** Give a geometry a flat vertex colour. */
export function paint(geo: BufferGeometry, color: ColorRepresentation): BufferGeometry {
  _c.set(color);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new BufferAttribute(arr, 3));
  return geo;
}

export function box(w: number, h: number, d: number, color: ColorRepresentation, xf?: Xf): BufferGeometry {
  return finish(new BoxGeometry(w, h, d), color, xf);
}

export function cyl(
  rTop: number,
  rBottom: number,
  h: number,
  color: ColorRepresentation,
  xf?: Xf,
  segments = 7,
  open = false,
): BufferGeometry {
  return finish(new CylinderGeometry(rTop, rBottom, h, segments, 1, open), color, xf);
}

export function cone(r: number, h: number, color: ColorRepresentation, xf?: Xf, segments = 7): BufferGeometry {
  return finish(new ConeGeometry(r, h, segments), color, xf);
}

export function ball(r: number, color: ColorRepresentation, xf?: Xf, detail = 1): BufferGeometry {
  return finish(new IcosahedronGeometry(r, detail), color, xf);
}

export function sphere(r: number, color: ColorRepresentation, xf?: Xf, w = 8, h = 6): BufferGeometry {
  return finish(new SphereGeometry(r, w, h), color, xf);
}

export function torus(
  r: number,
  tube: number,
  color: ColorRepresentation,
  xf?: Xf,
  radial = 5,
  tubular = 12,
  arc = Math.PI * 2,
): BufferGeometry {
  return finish(new TorusGeometry(r, tube, radial, tubular, arc), color, xf);
}

/**
 * A limb segment hanging from its joint: the pivot is the origin and the
 * segment runs down the -Y axis, tapering from `rTop` to `rBottom`.
 */
export function limb(
  length: number,
  rTop: number,
  rBottom: number,
  color: ColorRepresentation,
  segments = 6,
): BufferGeometry {
  return cyl(rTop, rBottom, length, color, { t: [0, -length / 2, 0] }, segments);
}

/** Merge painted parts into one geometry (and free the parts). */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  if (parts.length === 0) throw new Error('merge: nothing to merge');
  const out = mergeGeometries(parts, false);
  if (!out) throw new Error('merge: incompatible geometries');
  for (const p of parts) p.dispose();
  out.computeBoundingSphere();
  return out;
}

/** Bake a transform into an already painted geometry. */
export function moved(geo: BufferGeometry, xf: Xf): BufferGeometry {
  _p.set(xf.t?.[0] ?? 0, xf.t?.[1] ?? 0, xf.t?.[2] ?? 0);
  _e.set(xf.r?.[0] ?? 0, xf.r?.[1] ?? 0, xf.r?.[2] ?? 0);
  _q.setFromEuler(_e);
  _s.set(xf.s?.[0] ?? 1, xf.s?.[1] ?? 1, xf.s?.[2] ?? 1);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

/** Multiply the vertex colours of a geometry by a vertical gradient (darker toward the bottom). */
export function shadeByHeight(geo: BufferGeometry, bottom = 0.72, top = 1): BufferGeometry {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  if (!bb || !col) return geo;
  const span = Math.max(1e-6, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    const k = bottom + (top - bottom) * ((pos.getY(i) - bb.min.y) / span);
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  return geo;
}
