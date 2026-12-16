/**
 * The living ground: grass that bends in the wind and parts around Arjuna,
 * kusha clumps, shrubs, wild flowers and stones, plus dust hanging in the
 * light.
 *
 * Nothing here is gameplay. Every layer is one draw call: a single tile of
 * instances that the vertex shader wraps around the camera, so the plain is
 * covered wherever the hero goes for a fixed cost. Ground height and the
 * meadow pattern are computed in the shader by the same formulas as
 * `heightAt` and `meadow` in terrain.ts, so the plants sit on the ground and
 * grow where the ground is drawn green.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertMaterial,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type IUniform,
  type Scene,
} from 'three';
import type { QualitySpec } from '../core/quality';
import { Rng } from '../core/rng';
import { FIELD } from './terrain';

/** GLSL twins of `heightAt` and `meadow` (terrain.ts). Keep them in step. */
export const GROUND_GLSL = /* glsl */ `
float groundHeight(vec2 w) {
  float swell = 1.25 * sin(w.x * 0.011 + 1.3) * cos(w.y * 0.013 - 0.4)
    + 0.6 * sin(w.x * 0.031 - w.y * 0.027 + 0.7)
    + 0.22 * sin(w.x * 0.083 + w.y * 0.071);
  float dz = abs(w.y - (${FIELD.riverZ.toFixed(1)}));
  float bed = 1.0 - smoothstep(${(FIELD.riverHalfWidth - 6).toFixed(1)}, ${(FIELD.riverHalfWidth + 26).toFixed(1)}, dz);
  return swell * (1.0 - bed) - 3.2 * bed;
}
float riverBed(vec2 w) {
  return 1.0 - smoothstep(${(FIELD.riverHalfWidth - 6).toFixed(1)}, ${(FIELD.riverHalfWidth + 26).toFixed(1)}, abs(w.y - (${FIELD.riverZ.toFixed(1)})));
}
float meadowRaw(vec2 w) {
  float p = 0.5 + 0.5 * sin(w.x * 0.043 + 1.7 * cos(w.y * 0.031)) * cos(w.y * 0.052 - 1.3 * sin(w.x * 0.027));
  float q = 0.5 + 0.5 * sin(w.x * 0.11 + w.y * 0.093 + 2.0 * sin(w.y * 0.07));
  return 0.7 * p + 0.3 * q;
}
float campK(vec2 w) {
  return 1.0 - smoothstep(-250.0, -170.0, w.x);
}
float dryK(vec2 w) {
  float mid = 1.0 - smoothstep(190.0, 300.0, abs(w.x));
  return mid * (1.0 - campK(w));
}
float meadow(vec2 w) {
  return smoothstep(0.3, 0.68, meadowRaw(w) + 0.32 * campK(w) - 0.1 * dryK(w));
}
`;

interface LayerOptions {
  geometry: BufferGeometry;
  count: number;
  /** Side of the square tile that wraps around the camera, metres. */
  tile: number;
  /** Distance over which the layer fades out. */
  fadeFrom: number;
  fadeTo: number;
  /** 0 keeps nothing, 1 keeps every instance where the meadow is full. */
  density: number;
  /** How much of the layer grows where the meadow is bare (0..1). */
  bare: number;
  scaleMin: number;
  scaleMax: number;
  /** Sway at the tip, metres. */
  wind: number;
  /** How far the plants part around the hero, metres (0: they do not). */
  push: number;
  /** Tint by the meadow colours (grass) or keep the painted colours. */
  tint: boolean;
  seed: number;
  shadows: boolean;
  /** Light the plant by its own shape (bushes, stones) rather than as blades standing in the light. */
  solid?: boolean;
}

/** Uniforms every layer shares and Flora moves each frame. */
interface Shared {
  uTime: IUniform<number>;
  uCenter: IUniform<Vector2>;
  uPush: IUniform<Vector3>;
  uWind: IUniform<Vector2>;
  uLush: IUniform<Color>;
  uDry: IUniform<Color>;
}

function layer(opts: LayerOptions, shared: Shared): Mesh {
  const rng = new Rng(opts.seed);
  const geo = new InstancedBufferGeometry();
  geo.index = opts.geometry.index;
  geo.setAttribute('position', opts.geometry.getAttribute('position'));
  geo.setAttribute('normal', opts.geometry.getAttribute('normal'));
  geo.setAttribute('color', opts.geometry.getAttribute('color'));
  const inst = new Float32Array(opts.count * 4);
  for (let i = 0; i < opts.count; i++) {
    inst[i * 4] = rng.range(0, opts.tile);
    inst[i * 4 + 1] = rng.range(0, opts.tile);
    inst[i * 4 + 2] = rng.range(0, Math.PI * 2);
    inst[i * 4 + 3] = rng.next();
  }
  geo.setAttribute('aInst', new InstancedBufferAttribute(inst, 4));
  geo.instanceCount = opts.count;

  const mat = new MeshLambertMaterial({ vertexColors: true, side: opts.solid ? FrontSide : DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, {
      uTile: { value: opts.tile },
      uFade: { value: new Vector2(opts.fadeFrom, opts.fadeTo) },
      uDensity: { value: new Vector2(opts.density, opts.bare) },
      uScale: { value: new Vector2(opts.scaleMin, opts.scaleMax) },
      uSway: { value: new Vector2(opts.wind, opts.push) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aInst;
uniform float uTime;
uniform vec2 uCenter;
uniform vec3 uPush;
uniform vec2 uWind;
uniform vec3 uLush;
uniform vec3 uDry;
uniform float uTile;
uniform vec2 uFade;
uniform vec2 uDensity;
uniform vec2 uScale;
uniform vec2 uSway;
${GROUND_GLSL}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        opts.solid
          ? 'vec3 objectNormal = normalize(vec3(cos(aInst.z) * normal.x + sin(aInst.z) * normal.z, normal.y + 0.25, -sin(aInst.z) * normal.x + cos(aInst.z) * normal.z));'
          : 'vec3 objectNormal = normalize(vec3(0.0, 1.0, 0.0) + 0.25 * normal);',
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed;
{
  vec2 o = aInst.xy;
  vec2 w = o + uTile * floor((uCenter - o) / uTile + 0.5);
  float d = length(w - uCenter);
  float fade = 1.0 - smoothstep(uFade.x, uFade.y, d);
  float lush = meadow(w);
  float h = groundHeight(w);
  float keep = step(aInst.w, mix(uDensity.y, 1.0, lush) * uDensity.x) * step(riverBed(w), 0.35);
  float s = mix(uScale.x, uScale.y, fract(aInst.w * 7.31 + aInst.z)) * mix(0.7, 1.0, lush) * fade * keep;
  float cr = cos(aInst.z);
  float sr = sin(aInst.z);
  vec3 p = vec3(cr * position.x + sr * position.z, position.y, -sr * position.x + cr * position.z) * s;
  float k = clamp(position.y, 0.0, 1.5);
  k *= k;
  float gust = 0.55 + 0.45 * sin(uTime * 0.43 + w.x * 0.045 + w.y * 0.031);
  float wave = sin(uTime * 1.9 + w.x * 0.33 + w.y * 0.21) + 0.45 * sin(uTime * 3.1 + w.x * 0.87 - w.y * 0.61);
  p.xz += uWind * (uSway.x * (0.55 + gust) * (0.6 + 0.4 * wave)) * k;
  vec2 away = w - uPush.xy;
  float ad = length(away) + 1e-4;
  float bend = (1.0 - smoothstep(0.15, uPush.z, ad)) * k * uSway.y;
  p.xz += (away / ad) * bend;
  p.y -= bend * 0.45;
  transformed = vec3(w.x, h, w.y) + p;
  #ifdef USE_COLOR
  ${opts.tint ? 'vColor.rgb *= mix(uLush, uDry, clamp(dryK(w) * 0.75 + (1.0 - lush) * 0.45 + 0.25 * (aInst.w - 0.5), 0.0, 1.0));' : 'vColor.rgb *= 0.85 + 0.3 * aInst.w;'}
  #endif
}`,
      );
  };
  // the instances are placed by the shader, so the cache key must tell layers apart
  mat.customProgramCacheKey = () => `flora-${opts.tint ? 't' : 'p'}${opts.solid ? 's' : ''}`;
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = opts.shadows;
  mesh.name = 'flora';
  return mesh;
}

// --- geometry ----------------------------------------------------------------

class Builder {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color): number {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(c.r, c.g, c.b);
    return this.pos.length / 3 - 1;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** A tuft of tapering, curving blades about 1 m tall before scaling (y runs 0..1). */
function tuftGeometry(blades: number, seed: number): BufferGeometry {
  const rng = new Rng(seed);
  const b = new Builder();
  const c = new Color();
  const SEG = 2;
  for (let i = 0; i < blades; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(0, 0.11);
    const ox = Math.cos(a) * r;
    const oz = Math.sin(a) * r;
    const face = rng.range(0, Math.PI * 2);
    const fx = Math.cos(face);
    const fz = Math.sin(face);
    const lean = rng.range(0.15, 0.45);
    const tall = rng.range(0.62, 1.0);
    const width = rng.range(0.026, 0.042);
    const start = b.pos.length / 3;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      const y = t * tall;
      const off = lean * t * t * tall;
      const half = width * (1 - t * 0.92);
      const cx = ox + Math.cos(a) * off;
      const cz = oz + Math.sin(a) * off;
      c.setScalar(0.5 + 0.62 * t);
      b.vert(cx - fz * half, y, cz + fx * half, Math.cos(a), 0.6, Math.sin(a), c);
      b.vert(cx + fz * half, y, cz - fx * half, Math.cos(a), 0.6, Math.sin(a), c);
    }
    for (let s = 0; s < SEG; s++) {
      const q = start + s * 2;
      b.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  }
  return b.build();
}

/** Kusha grass: a stiff fountain of long, pale blades (y up to about 1.4). */
function kushaGeometry(seed: number): BufferGeometry {
  const g = tuftGeometry(11, seed);
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setXYZ(i, p.getX(i) * 1.9, y * 1.35, p.getZ(i) * 1.9);
  }
  return g;
}

/** A low shrub: overlapping leaf clusters, darker inside (about 1 m across). */
function shrubGeometry(seed: number, leaf: number, flower?: number): BufferGeometry {
  const rng = new Rng(seed);
  const b = new Builder();
  const c = new Color();
  const base = new Color(leaf);
  const sunlit = new Color(0xa3b24e);
  const blooms = flower !== undefined ? new Color(flower) : null;
  const lumps = 12;
  for (let i = 0; i < lumps; i++) {
    const a = rng.range(0, Math.PI * 2);
    // a few big masses in the middle, small sprays round the edge
    const outer = i >= 5;
    const r = outer ? rng.range(0.26, 0.46) : rng.range(0.0, 0.2);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const cy = outer ? rng.range(0.1, 0.34) : rng.range(0.26, 0.52);
    const rad = outer ? rng.range(0.1, 0.19) : rng.range(0.2, 0.3);
    const hue = rng.range(0.82, 1.14);
    const RINGS = 4;
    const AROUND = 7;
    const grid: number[][] = [];
    for (let r = 0; r <= RINGS; r++) {
      const phi = -Math.PI / 2 + (r / RINGS) * Math.PI;
      const row: number[] = [];
      for (let k = 0; k < AROUND; k++) {
        const t = (k / AROUND) * Math.PI * 2;
        const rr = rad * (r === 0 || r === RINGS ? 1 : rng.range(0.72, 1.3));
        const nx = Math.cos(t) * Math.cos(phi);
        const ny = Math.sin(phi);
        const nz = Math.sin(t) * Math.cos(phi);
        const x = cx + nx * rr;
        const y = Math.max(0, cy + ny * rr * 0.85);
        const z = cz + nz * rr;
        // dark at the foot and in the heart of the bush, bright where the leaves face the sky
        const up = Math.min(1, y / 0.75);
        const shade = (0.26 + 0.44 * up + 0.12 * ny) * hue + rng.spread(0.05);
        const isBloom = blooms !== null && r >= 3 && rng.chance(0.16);
        // the light falls on the bush as a whole, not on each ball of it
        const ox = x * 1.1;
        const oy = y - 0.12;
        const ol = Math.hypot(ox, oy, z * 1.1) || 1;
        const mx = nx * 0.45 + (ox / ol) * 0.55;
        const my = ny * 0.45 + (oy / ol) * 0.55;
        const mz = nz * 0.45 + ((z * 1.1) / ol) * 0.55;
        const ml = Math.hypot(mx, my, mz) || 1;
        row.push(
          b.vert(x, y, z, mx / ml, my / ml, mz / ml, isBloom ? blooms : c.copy(base).lerp(sunlit, up * up * 0.12).multiplyScalar(shade)),
        );
      }
      grid.push(row);
    }
    for (let r = 0; r < RINGS; r++) {
      for (let k = 0; k < AROUND; k++) {
        const a0 = grid[r]![k]!;
        const a1 = grid[r]![(k + 1) % AROUND]!;
        const b0 = grid[r + 1]![k]!;
        const b1 = grid[r + 1]![(k + 1) % AROUND]!;
        b.idx.push(a0, b0, a1, a1, b0, b1);
      }
    }
  }
  return b.build();
}

/** A handful of small flowers on stems: marigold, jasmine and tesu colours. */
function flowerGeometry(seed: number): BufferGeometry {
  const rng = new Rng(seed);
  const b = new Builder();
  const stem = new Color(0x4f6b2a);
  const heads = [0xf2a21b, 0xfff4dc, 0xe0582a, 0xf6d23c];
  const c = new Color();
  for (let i = 0; i < 5; i++) {
    const x = rng.spread(0.18);
    const z = rng.spread(0.18);
    const h = rng.range(0.3, 0.55);
    // stem
    const s0 = b.vert(x - 0.006, 0, z, 0, 0, 1, stem);
    const s1 = b.vert(x + 0.006, 0, z, 0, 0, 1, stem);
    const s2 = b.vert(x - 0.004, h, z, 0, 0, 1, stem);
    const s3 = b.vert(x + 0.004, h, z, 0, 0, 1, stem);
    b.idx.push(s0, s1, s2, s1, s3, s2);
    // head: a small star of five petals
    c.setHex(heads[rng.int(0, heads.length - 1)]!);
    const centre = b.vert(x, h + 0.012, z, 0, 1, 0, c.clone().multiplyScalar(0.75));
    const rim: number[] = [];
    for (let k = 0; k < 10; k++) {
      const t = (k / 10) * Math.PI * 2;
      const rr = k % 2 === 0 ? 0.05 : 0.022;
      rim.push(b.vert(x + Math.cos(t) * rr, h, z + Math.sin(t) * rr, 0, 1, 0, c));
    }
    for (let k = 0; k < 10; k++) b.idx.push(centre, rim[(k + 1) % 10]!, rim[k]!);
  }
  return b.build();
}

/** A field stone, flattened and faceted. */
function stoneGeometry(seed: number): BufferGeometry {
  const rng = new Rng(seed);
  const b = new Builder();
  const c = new Color();
  const base = new Color(0x8c7d68);
  const rings = 3;
  const around = 7;
  const verts: number[][] = [];
  for (let r = 0; r <= rings; r++) {
    const phi = (r / rings) * (Math.PI / 2);
    const row: number[] = [];
    for (let k = 0; k < around; k++) {
      const t = (k / around) * Math.PI * 2;
      const rad = (r === rings ? 0 : Math.cos(phi)) * rng.range(0.8, 1.2);
      const y = Math.sin(phi) * 0.55 * rng.range(0.85, 1.1);
      const nx = Math.cos(t) * Math.cos(phi);
      const nz = Math.sin(t) * Math.cos(phi);
      c.copy(base).multiplyScalar(0.72 + 0.4 * Math.sin(phi) + rng.spread(0.06));
      row.push(b.vert(Math.cos(t) * rad * 0.3, y * 0.3 - 0.04, Math.sin(t) * rad * 0.3, nx, Math.sin(phi), nz, c));
    }
    verts.push(row);
  }
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < around; k++) {
      const a = verts[r]![k]!;
      const bb = verts[r]![(k + 1) % around]!;
      const cc = verts[r + 1]![k]!;
      const dd = verts[r + 1]![(k + 1) % around]!;
      b.idx.push(a, cc, bb, bb, cc, dd);
    }
  }
  return b.build();
}

/** Merge geometries that share the same attributes into one. */
function merge(list: BufferGeometry[]): BufferGeometry {
  const b = new Builder();
  for (const g of list) {
    const off = b.pos.length / 3;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      b.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      b.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      b.col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
    const idx = g.index!;
    for (let i = 0; i < idx.count; i++) b.idx.push(idx.getX(i) + off);
    g.dispose();
  }
  return b.build();
}

// --- dust in the light --------------------------------------------------------

const MOTE_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform vec2 uCenter;
uniform float uTile;
uniform float uPx;
varying float vA;
${GROUND_GLSL}
void main() {
  vec2 o = position.xz;
  vec2 drift = vec2(sin(uTime * 0.21 + aSeed.x * 6.28), cos(uTime * 0.17 + aSeed.y * 6.28)) * 1.6 + vec2(uTime * 0.35, uTime * 0.12);
  o += drift;
  vec2 w = o + uTile * floor((uCenter - o) / uTile + 0.5);
  float y = groundHeight(w) + position.y + 0.4 * sin(uTime * 0.6 + aSeed.z * 6.28);
  vec4 mv = modelViewMatrix * vec4(w.x, y, w.y, 1.0);
  float d = -mv.z;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * 25.0 * (0.6 + aSeed.w) / max(d, 0.5);
  float twinkle = 0.55 + 0.45 * sin(uTime * (1.3 + aSeed.x * 2.0) + aSeed.y * 40.0);
  vA = twinkle * smoothstep(1.2, 3.5, d) * (1.0 - smoothstep(uTile * 0.32, uTile * 0.5, length(w - uCenter)));
}
`;

const MOTE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGain;
varying float vA;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = dot(q, q) * 4.0;
  float a = exp(-r * 3.0) * vA * uGain;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export class Flora {
  private readonly shared: Shared = {
    uTime: { value: 0 },
    uCenter: { value: new Vector2() },
    uPush: { value: new Vector3(0, 0, 1.1) },
    uWind: { value: new Vector2(0.8, 0.6).normalize() },
    uLush: { value: new Color(0x78ab40) },
    uDry: { value: new Color(0xc9b06a) },
  };
  private readonly moteMat: ShaderMaterial;
  readonly group: Mesh[] = [];

  constructor(scene: Scene, spec: QualitySpec) {
    const lvl = spec.level;
    const n = (low: number, med: number, high: number): number => (lvl === 'low' ? low : lvl === 'medium' ? med : high);
    const shadows = spec.shadows;

    // near grass: dense, every blade parts around the hero
    const tufts = merge([tuftGeometry(7, 11), tuftGeometry(5, 12)]);
    const near = layer(
      {
        geometry: tufts,
        count: n(2000, 4500, 8000),
        tile: n(26, 30, 32),
        fadeFrom: n(9, 11, 12),
        fadeTo: n(13, 15, 16),
        density: 1,
        bare: 0.18,
        scaleMin: 0.24,
        scaleMax: 0.5,
        wind: 0.09,
        push: 0.32,
        tint: true,
        seed: 501,
        shadows,
      },
      this.shared,
    );
    // far grass: larger tufts thinning into the haze
    const far = layer(
      {
        geometry: tuftGeometry(7, 21),
        count: n(1400, 3000, 5000),
        tile: n(70, 84, 96),
        fadeFrom: n(26, 32, 36),
        fadeTo: n(34, 41, 47),
        density: 1,
        bare: 0.12,
        scaleMin: 0.3,
        scaleMax: 0.6,
        wind: 0.1,
        push: 0,
        tint: true,
        seed: 502,
        shadows,
      },
      this.shared,
    );
    const kusha = layer(
      {
        geometry: kushaGeometry(31),
        count: n(140, 260, 380),
        tile: n(60, 70, 80),
        fadeFrom: 22,
        fadeTo: 34,
        density: 0.85,
        bare: 0.25,
        scaleMin: 0.55,
        scaleMax: 0.9,
        wind: 0.12,
        push: 0.3,
        tint: true,
        seed: 503,
        shadows,
      },
      this.shared,
    );
    const shrubs = layer(
      {
        geometry: merge([shrubGeometry(41, 0x35591f), shrubGeometry(42, 0x426425, 0xf0c03a), shrubGeometry(43, 0x4c5f28)]),
        count: n(90, 170, 240),
        tile: n(90, 100, 110),
        fadeFrom: 34,
        fadeTo: 48,
        density: 0.8,
        bare: 0.15,
        scaleMin: 0.7,
        scaleMax: 1.35,
        wind: 0.03,
        push: 0.12,
        tint: false,
        seed: 504,
        shadows,
        solid: true,
      },
      this.shared,
    );
    const flowers = layer(
      {
        geometry: flowerGeometry(51),
        count: n(220, 420, 620),
        tile: n(36, 40, 44),
        fadeFrom: 14,
        fadeTo: 20,
        density: 0.75,
        bare: 0.05,
        scaleMin: 0.8,
        scaleMax: 1.25,
        wind: 0.07,
        push: 0.25,
        tint: false,
        seed: 505,
        shadows,
      },
      this.shared,
    );
    const stones = layer(
      {
        geometry: merge([stoneGeometry(61), stoneGeometry(62)]),
        count: n(70, 120, 170),
        tile: 90,
        fadeFrom: 32,
        fadeTo: 45,
        density: 1,
        bare: 1,
        scaleMin: 0.5,
        scaleMax: 1.6,
        wind: 0,
        push: 0,
        tint: false,
        seed: 506,
        shadows,
        solid: true,
      },
      this.shared,
    );
    for (const m of [stones, shrubs, far, kusha, flowers, near]) {
      scene.add(m);
      this.group.push(m);
    }

    // dust motes
    const moteCount = n(120, 240, 360);
    const rng = new Rng(507);
    const mp = new Float32Array(moteCount * 3);
    const ms = new Float32Array(moteCount * 4);
    for (let i = 0; i < moteCount; i++) {
      mp[i * 3] = rng.range(0, 28);
      mp[i * 3 + 1] = rng.range(0.3, 4.5);
      mp[i * 3 + 2] = rng.range(0, 28);
      for (let k = 0; k < 4; k++) ms[i * 4 + k] = rng.next();
    }
    const mg = new BufferGeometry();
    mg.setAttribute('position', new BufferAttribute(mp, 3));
    mg.setAttribute('aSeed', new BufferAttribute(ms, 4));
    this.moteMat = new ShaderMaterial({
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: this.shared.uTime,
        uCenter: this.shared.uCenter,
        uTile: { value: 28 },
        uPx: { value: 1 },
        uColor: { value: new Color(0xffe2b0) },
        uGain: { value: 0.55 },
      },
    });
    const motes = new Points(mg, this.moteMat);
    motes.frustumCulled = false;
    motes.name = 'motes';
    motes.renderOrder = 5;
    scene.add(motes);

  }

  /**
   * @param cx,cz where the camera is (the layers wrap around it)
   * @param hx,hz where the hero stands (the grass parts around him)
   * @param pxScale drawing-buffer height / 720, so dust keeps its size on any screen
   */
  update(
    time: number,
    cx: number,
    cz: number,
    hx: number,
    hz: number,
    sunColor: Color,
    elevation: number,
    pxScale: number,
  ): void {
    this.shared.uTime.value = time;
    this.shared.uCenter.value.set(cx, cz);
    this.shared.uPush.value.set(hx, hz, 1.1);
    const mu = this.moteMat.uniforms;
    (mu.uColor!.value as Color).copy(sunColor);
    mu.uPx!.value = pxScale;
    // dust shows best against a low sun
    mu.uGain!.value = 0.35 + 0.35 * (1 - Math.min(1, Math.max(0, (elevation - 0.12) / 0.6)));
  }
}
