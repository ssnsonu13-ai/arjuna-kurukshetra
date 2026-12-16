/**
 * Sky dome, sun and the scene's lighting. A handful of named moods (dawn,
 * noon, sunset ...) can be blended, which is how the fourteenth day runs from
 * afternoon to sunset while Arjuna races to reach Jayadratha.
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  Object3D,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { DEG, lerp } from '../core/math';

export interface SkyMood {
  /** Compass bearing of the sun measured from east (+X) toward south (+Z), radians. */
  azimuth: number;
  /** Height of the sun above the horizon, radians. */
  elevation: number;
  top: number;
  horizon: number;
  sun: number;
  fog: number;
  fogDensity: number;
  sunIntensity: number;
  ambient: number;
  /** How much of the sky is cloud, 0..1. */
  cloud: number;
  ground: number;
}

export const MOODS = {
  dawn: {
    azimuth: 12 * DEG,
    elevation: 9 * DEG,
    top: 0x3f6fb8,
    horizon: 0xf7bd84,
    sun: 0xffd9a0,
    fog: 0xe9bb8c,
    fogDensity: 0.0030,
    sunIntensity: 2.5,
    ambient: 1.55,
    cloud: 0.5,
    ground: 0x8a6f52,
  },
  morning: {
    azimuth: 35 * DEG,
    elevation: 32 * DEG,
    top: 0x2f78d2,
    horizon: 0xd9dcc8,
    sun: 0xfff0cf,
    fog: 0xd6d8c2,
    fogDensity: 0.0021,
    sunIntensity: 3.3,
    ambient: 1.0,
    cloud: 0.42,
    ground: 0x9a8058,
  },
  noon: {
    azimuth: 90 * DEG,
    elevation: 62 * DEG,
    top: 0x2a74d6,
    horizon: 0xdfe0cc,
    sun: 0xfff6e0,
    fog: 0xdadbc6,
    fogDensity: 0.0022,
    sunIntensity: 3.6,
    ambient: 1.02,
    cloud: 0.36,
    ground: 0xa0875e,
  },
  afternoon: {
    azimuth: 150 * DEG,
    elevation: 34 * DEG,
    top: 0x3a78c4,
    horizon: 0xecc88e,
    sun: 0xffe8be,
    fog: 0xe4c48e,
    fogDensity: 0.0026,
    sunIntensity: 3.0,
    ambient: 1.0,
    cloud: 0.45,
    ground: 0x94764e,
  },
  sunset: {
    azimuth: 178 * DEG,
    elevation: 3.5 * DEG,
    top: 0x35397e,
    horizon: 0xf47a36,
    sun: 0xff8a3a,
    fog: 0xd67848,
    fogDensity: 0.0036,
    sunIntensity: 2.3,
    ambient: 1.15,
    cloud: 0.6,
    ground: 0x6e4a3a,
  },
  veil: {
    // Krishna's darkness on the fourteenth day: the sun seems to have set. Blending into
    // this mood sinks the disc under the horizon, and blending out of it brings it back.
    azimuth: 178 * DEG,
    elevation: -8 * DEG,
    top: 0x161a3a,
    horizon: 0x4a3552,
    sun: 0x8a7ab0,
    fog: 0x30283f,
    fogDensity: 0.005,
    sunIntensity: 0.9,
    ambient: 2.5,
    cloud: 0.7,
    ground: 0x4a4058,
  },
  dusk: {
    azimuth: 182 * DEG,
    elevation: 1.5 * DEG,
    top: 0x262b6a,
    horizon: 0xde6236,
    sun: 0xff7038,
    fog: 0xae5a46,
    fogDensity: 0.0042,
    sunIntensity: 1.7,
    ambient: 1.1,
    cloud: 0.62,
    ground: 0x5c3f38,
  },
} as const satisfies Record<string, SkyMood>;

export type MoodId = keyof typeof MOODS;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // always at the far plane
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uSunPower;
uniform float uCloud;
uniform float uTime;
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < CLOUD_OCTAVES; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.0);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 sunDir = normalize(uSunDir);
  float h = clamp(d.y, -0.15, 1.0);
  float t = pow(smoothstep(-0.02, 0.75, h), 0.5);
  vec3 col = mix(uHorizon, uTop, t);
  // the air is thicker, and paler, close to the horizon
  float haze = exp(-abs(h) * 8.0);
  col = mix(col, uHorizon * 1.04, haze * 0.6);
  float c = max(dot(d, sunDir), 0.0);
  float disc = smoothstep(0.9993, 0.9997, c);
  float glow = pow(c, 220.0) * 0.9 + pow(c, 24.0) * 0.38 + pow(c, 5.0) * 0.16;
  // clouds: a drifting layer high overhead, lit on the side that faces the sun
  float veil = 0.0;
  if (d.y > 0.01 && uCloud > 0.01) {
    vec2 uv = d.xz / (d.y + 0.34) * 1.05 + uTime * vec2(0.0045, 0.0016);
    float n = fbm(uv);
    float edge = mix(0.66, 0.34, uCloud);
    float dens = smoothstep(edge, edge + 0.12, n);
    #ifdef CLOUD_SHADING
    float toward = fbm(uv + sunDir.xz * 0.16);
    float lit = clamp(0.62 + (n - toward) * 3.2, 0.0, 1.0);
    #else
    float lit = 0.75;
    #endif
    vec3 bright = mix(vec3(1.0), uSun, 0.45) * (0.82 + 0.3 * uSunPower) + uSun * pow(c, 6.0) * 0.22;
    vec3 dark = mix(uTop, uHorizon, 0.55) * 0.74;
    vec3 cloud = mix(dark, bright, lit);
    veil = dens * smoothstep(0.01, 0.2, d.y) * 0.92;
    col = mix(col, cloud, veil);
  }
  col += uSun * (disc * 2.2 * (1.0 - veil * 0.7) + glow * (1.0 - veil * 0.35)) * uSunPower;
  // Left alone, the brightest sky would clip one channel at a time and turn from gold to a
  // greenish yellow. Scale it back by its strongest channel so the hue holds, then let the
  // disc itself burn part of the way out to white.
  float peak = max(col.r, max(col.g, col.b));
  col /= max(peak, 1.0);
  col = mix(col, vec3(1.0), disc * 0.5 * uSunPower * (1.0 - veil * 0.7));
  // below the horizon: fade to the fog colour so the ground edge never shows
  col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.12, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

// --- the far country: low hills and a line of trees, a long way off, that the haze turns blue ---

const FAR_VERT = /* glsl */ `
attribute float aK;
varying float vK;
void main() {
  vK = aK;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

const FAR_FRAG = /* glsl */ `
precision highp float;
varying float vK;
uniform vec3 uNear;
uniform vec3 uFar;
void main() {
  gl_FragColor = vec4(mix(uNear, uFar, vK), 1.0);
  #include <colorspace_fragment>
}
`;

function ridge(a: number, seed: number): number {
  return (
    0.5 +
    0.25 * Math.sin(a * 3 + seed) +
    0.14 * Math.sin(a * 7 + seed * 2.3 + 1.1 * Math.sin(a * 2 + seed)) +
    0.07 * Math.sin(a * 17 + seed * 5.1) +
    0.04 * Math.sin(a * 41 + seed * 0.7)
  );
}

/** A band round the horizon whose top edge is a skyline. `k` is 0 at its foot and 1 along the skyline. */
function skyline(radius: number, low: number, high: number, seed: number, steps: number, lumps: number): BufferGeometry {
  const pos = new Float32Array(steps * 2 * 3);
  const k = new Float32Array(steps * 2);
  const idx: number[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    let top = low + (high - low) * Math.max(0, ridge(a, seed));
    // the crowns of trees, or the breaks of a ridge
    top += lumps * (0.5 + 0.5 * Math.sin(i * 2.399 + seed)) * (0.6 + 0.4 * Math.sin(i * 0.71));
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    pos.set([x, -12, z, x, top, z], i * 6);
    k[i * 2] = 0;
    k[i * 2 + 1] = 1;
    const j = (i + 1) % steps;
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aK', new BufferAttribute(k, 1));
  g.setIndex(idx);
  return g;
}

export class Sky {
  readonly dome: Mesh;
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  readonly bounce: DirectionalLight;
  readonly sunDir = new Vector3(1, 0.3, 0);
  readonly fog: FogExp2;
  /** Hills and a tree line far beyond the field. */
  readonly far: Mesh[] = [];
  /** Where the shadow camera looks; follow the player with this. */
  readonly shadowTarget = new Object3D();

  private readonly material: ShaderMaterial;
  private readonly current: SkyMood = { ...MOODS.dawn };
  private readonly cTop = new Color();
  private readonly cHorizon = new Color();
  private readonly cSun = new Color();
  private readonly cFog = new Color();
  private readonly cGround = new Color();
  private readonly tmpA = new Color();
  private readonly tmpB = new Color();

  /** @param plain leave the clouds unshaded and coarser, for slow devices */
  constructor(scene: Scene, shadows: boolean, shadowSize: number, plain = false) {
    this.material = new ShaderMaterial({
      defines: plain ? { CLOUD_OCTAVES: 3 } : { CLOUD_OCTAVES: 5, CLOUD_SHADING: '' },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      uniforms: {
        uTop: { value: new Color() },
        uHorizon: { value: new Color() },
        uSun: { value: new Color() },
        uSunDir: { value: new Vector3(1, 0.3, 0) },
        uSunPower: { value: 1 },
        uCloud: { value: 0.4 },
        uTime: { value: 0 },
      },
    });
    this.dome = new Mesh(new SphereGeometry(900, 24, 14), this.material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.dome.name = 'sky';
    scene.add(this.dome);

    const band = (geo: BufferGeometry, order: number): Mesh => {
      const mat = new ShaderMaterial({
        vertexShader: FAR_VERT,
        fragmentShader: FAR_FRAG,
        side: DoubleSide,
        fog: false,
        uniforms: { uNear: { value: new Color() }, uFar: { value: new Color() } },
      });
      const m = new Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      m.name = 'far-country';
      scene.add(m);
      this.far.push(m);
      return m;
    };
    band(skyline(1500, 30, 150, 1.7, 240, 10), -9);
    band(skyline(1150, 14, 40, 4.1, 720, 12), -8);

    this.hemi = new HemisphereLight(0xffffff, 0x8a6f52, 1);
    scene.add(this.hemi);

    this.sun = new DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = shadows;
    if (shadows) {
      const s = this.sun.shadow;
      s.mapSize.set(shadowSize, shadowSize);
      s.camera.near = 1;
      s.camera.far = 220;
      s.camera.left = -46;
      s.camera.right = 46;
      s.camera.top = 46;
      s.camera.bottom = -46;
      s.bias = -0.0006;
      s.normalBias = 0.05;
    }
    scene.add(this.sun);
    // Light thrown back off the sunlit dust, from the side away from the sun:
    // keeps a figure with the sun behind it from turning into a silhouette.
    this.bounce = new DirectionalLight(0xffffff, 0.6);
    scene.add(this.bounce);
    scene.add(this.bounce.target);
    scene.add(this.shadowTarget);
    this.sun.target = this.shadowTarget;

    this.fog = new FogExp2(0xffffff, 0.004);
    scene.fog = this.fog;
    this.setMood('dawn');
  }

  setMood(id: MoodId): void {
    Object.assign(this.current, MOODS[id]);
    this.apply();
  }

  /** Blend two moods; t = 0 gives `a`, t = 1 gives `b`. */
  blend(a: MoodId, b: MoodId, t: number): void {
    const A: SkyMood = MOODS[a];
    const B: SkyMood = MOODS[b];
    const c = this.current;
    c.azimuth = lerp(A.azimuth, B.azimuth, t);
    c.elevation = lerp(A.elevation, B.elevation, t);
    c.fogDensity = lerp(A.fogDensity, B.fogDensity, t);
    c.sunIntensity = lerp(A.sunIntensity, B.sunIntensity, t);
    c.ambient = lerp(A.ambient, B.ambient, t);
    c.cloud = lerp(A.cloud, B.cloud, t);
    c.top = this.mix(A.top, B.top, t);
    c.horizon = this.mix(A.horizon, B.horizon, t);
    c.sun = this.mix(A.sun, B.sun, t);
    c.fog = this.mix(A.fog, B.fog, t);
    c.ground = this.mix(A.ground, B.ground, t);
    this.apply();
  }

  private mix(a: number, b: number, t: number): number {
    return this.tmpA.setHex(a).lerp(this.tmpB.setHex(b), t).getHex();
  }

  private apply(): void {
    const c = this.current;
    const ce = Math.cos(c.elevation);
    this.sunDir.set(Math.cos(c.azimuth) * ce, Math.sin(c.elevation), Math.sin(c.azimuth) * ce).normalize();
    this.cTop.setHex(c.top);
    this.cHorizon.setHex(c.horizon);
    this.cSun.setHex(c.sun);
    this.cFog.setHex(c.fog);
    this.cGround.setHex(c.ground);
    const u = this.material.uniforms;
    (u.uTop!.value as Color).copy(this.cTop);
    (u.uHorizon!.value as Color).copy(this.cHorizon);
    (u.uSun!.value as Color).copy(this.cSun);
    (u.uSunDir!.value as Vector3).copy(this.sunDir);
    u.uSunPower!.value = Math.min(1, c.sunIntensity / 2.2);
    u.uCloud!.value = c.cloud;
    // the far hills take the blue of the sky; the tree line before them is darker and greener
    const hills = this.far[0]!.material as ShaderMaterial;
    (hills.uniforms.uNear!.value as Color).copy(this.cHorizon).multiplyScalar(0.96);
    (hills.uniforms.uFar!.value as Color).copy(this.cTop).lerp(this.cHorizon, 0.52).multiplyScalar(0.9);
    const trees = this.far[1]!.material as ShaderMaterial;
    (trees.uniforms.uNear!.value as Color).copy(this.cFog);
    (trees.uniforms.uFar!.value as Color).setHex(0x3f5a34).lerp(this.cFog, 0.56).multiplyScalar(0.3 + 0.7 * Math.min(1, c.sunIntensity / 2.4));
    this.fog.color.copy(this.cFog);
    this.fog.density = c.fogDensity;
    this.sun.color.copy(this.cSun);
    this.sun.intensity = c.sunIntensity;
    this.hemi.color.copy(this.cTop).lerp(this.cHorizon, 0.55);
    this.hemi.groundColor.copy(this.cGround);
    this.hemi.intensity = c.ambient;
    this.bounce.color.copy(this.cSun).lerp(this.cGround, 0.35);
    this.bounce.intensity = c.sunIntensity * 0.4;
  }

  /** Keep the dome and the shadow frustum centred on the action. */
  follow(x: number, y: number, z: number): void {
    this.dome.position.set(x, 0, z);
    for (const m of this.far) m.position.set(x, 0, z);
    this.shadowTarget.position.set(x, y, z);
    this.bounce.target.position.set(x, y, z);
    this.bounce.position.set(x - this.sunDir.x * 50, y + 18, z - this.sunDir.z * 50);
    this.sun.position.set(x + this.sunDir.x * 110, y + Math.max(0.2, this.sunDir.y) * 110 + 8, z + this.sunDir.z * 110);
  }

  /** Move the clouds on. */
  setTime(t: number): void {
    this.material.uniforms.uTime!.value = t;
  }

  /** The colour of the sky a little above the horizon: what still water shows. */
  get skyColor(): Color {
    return this.tmpA.copy(this.cTop).lerp(this.cHorizon, 0.45);
  }

  get fogColor(): Color {
    return this.cFog;
  }

  get elevation(): number {
    return this.current.elevation;
  }
}
