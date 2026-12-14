/**
 * The plain of Kurukshetra.
 *
 * Layout (metres): +X is east, +Z is south. The Pandava host is drawn up in
 * the west facing east and the Kaurava host in the east facing west, as the
 * Bhishma Parva has it; the river runs along the northern edge.
 */
import {
  BufferAttribute,
  CanvasTexture,
  Color,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { clamp, smoothstep } from '../core/math';
import { PAL } from '../art/palette';

export const FIELD = {
  /** Half-size of the rendered ground. */
  half: 700,
  /** Playable bounds. */
  minX: -330,
  maxX: 330,
  minZ: -235,
  maxZ: 235,
  /** Centre line of the river. */
  riverZ: -305,
  riverHalfWidth: 34,
  /** Where the camps and standing hosts are. */
  pandavaX: -285,
  kauravaX: 300,
} as const;

/** Ground height at a point. Gentle swells only: this is a plain. */
export function heightAt(x: number, z: number): number {
  const swell =
    1.25 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013 - 0.4) +
    0.6 * Math.sin(x * 0.031 - z * 0.027 + 0.7) +
    0.22 * Math.sin(x * 0.083 + z * 0.071);
  // The river bed: a smooth trough along the northern edge.
  const dz = Math.abs(z - FIELD.riverZ);
  const bed = smoothstep(FIELD.riverHalfWidth + 26, FIELD.riverHalfWidth - 6, dz);
  return swell * (1 - bed) - 3.2 * bed;
}

export function clampToField(x: number, z: number, out: { x: number; z: number }, margin = 0): void {
  out.x = clamp(x, FIELD.minX + margin, FIELD.maxX - margin);
  out.z = clamp(z, FIELD.minZ + margin, FIELD.maxZ - margin);
}

export function insideField(x: number, z: number, margin = 0): boolean {
  return (
    x >= FIELD.minX + margin && x <= FIELD.maxX - margin && z >= FIELD.minZ + margin && z <= FIELD.maxZ - margin
  );
}

/** 1 in the Pandava camp in the west, fading out toward the field. */
function campK(x: number): number {
  return 1 - smoothstep(-250, -170, x);
}

/** 1 in the trampled middle of the field, 0 in the camps. */
function dryK(x: number): number {
  return (1 - smoothstep(190, 300, Math.abs(x))) * (1 - campK(x));
}

/**
 * Where grass grows, 0..1: green patches that wander over the plain, thick in
 * the camp and thinner where the hosts trample the middle. Its GLSL twin in
 * Flora.ts places the grass, so the two must stay the same formula.
 */
export function meadow(x: number, z: number): number {
  const p = 0.5 + 0.5 * Math.sin(x * 0.043 + 1.7 * Math.cos(z * 0.031)) * Math.cos(z * 0.052 - 1.3 * Math.sin(x * 0.027));
  const q = 0.5 + 0.5 * Math.sin(x * 0.11 + z * 0.093 + 2.0 * Math.sin(z * 0.07));
  return smoothstep(0.3, 0.68, 0.7 * p + 0.3 * q + 0.32 * campK(x) - 0.1 * dryK(x));
}

/** Cheap value noise for colouring the ground (not used for gameplay). */
function hash(ix: number, iz: number): number {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function grainTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e9e4da';
    ctx.fillRect(0, 0, size, size);
    // Speckle: pebbles, hoof-marks, dry stubble.
    let seed = 1234567;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 5200; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 0.4 + rnd() * 1.6;
      const v = Math.floor(170 + rnd() * 85);
      ctx.fillStyle = `rgba(${v},${v - 8},${v - 22},${0.25 + rnd() * 0.5})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 500; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      ctx.strokeStyle = `rgba(120,104,70,${0.15 + rnd() * 0.25})`;
      ctx.lineWidth = 0.6 + rnd();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 9, y + (rnd() - 0.5) * 9);
      ctx.stroke();
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(170, 170);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Build the ground mesh with baked vertex colours. */
export function buildGround(segments: number): Mesh {
  const size = FIELD.half * 2;
  const geo = new PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const base = new Color(PAL.dust);
  const dark = new Color(PAL.dustDark);
  const light = new Color(PAL.dustLight);
  const grass = new Color(PAL.grassDry);
  const mud = new Color(0x5d5a42);
  const meadowLush = new Color(0x6b843a);
  const meadowDry = new Color(0x9c8a4c);
  const dry = new Color();
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    const n1 = valueNoise(x * 0.018 + 11, z * 0.018 - 7);
    const n2 = valueNoise(x * 0.07 - 3, z * 0.07 + 19);
    c.copy(base).lerp(light, smoothstep(0.45, 0.9, n1) * 0.7);
    c.lerp(dark, smoothstep(0.55, 0.15, n1) * 0.55 + n2 * 0.18);
    // Dry grass survives at the edges; the middle is trampled bare.
    const edge = smoothstep(150, 330, Math.max(Math.abs(z), Math.abs(x) * 0.62));
    c.lerp(grass, edge * 0.55 * smoothstep(0.3, 0.8, n2));
    // Under the grass the earth is darker and greener, so the meadow reads from afar.
    const m = meadow(x, z);
    c.lerp(dry.copy(meadowDry).lerp(meadowLush, 1 - dryK(x) * 0.75), m * 0.85);
    // Wet ground by the river.
    const dz = Math.abs(z - FIELD.riverZ);
    c.lerp(mud, smoothstep(FIELD.riverHalfWidth + 30, FIELD.riverHalfWidth, dz) * 0.85);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new MeshLambertMaterial({ vertexColors: true, map: grainTexture() });
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}
