/**
 * Sky dome, sun and the scene's lighting. A handful of named moods (dawn,
 * noon, sunset ...) can be blended, which is how the fourteenth day runs from
 * afternoon to sunset while Arjuna races to reach Jayadratha.
 */
import {
  BackSide,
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
  ground: number;
}

export const MOODS = {
  dawn: {
    azimuth: 12 * DEG,
    elevation: 9 * DEG,
    top: 0x4a6fa8,
    horizon: 0xf6c08a,
    sun: 0xffd9a0,
    fog: 0xe6b98e,
    fogDensity: 0.0042,
    sunIntensity: 2.2,
    ambient: 1.05,
    ground: 0x8a6f52,
  },
  morning: {
    azimuth: 35 * DEG,
    elevation: 32 * DEG,
    top: 0x4f86c6,
    horizon: 0xdcc9a4,
    sun: 0xfff0cf,
    fog: 0xd9c7a2,
    fogDensity: 0.0034,
    sunIntensity: 2.9,
    ambient: 1.15,
    ground: 0x9a8058,
  },
  noon: {
    azimuth: 90 * DEG,
    elevation: 62 * DEG,
    top: 0x5a8fce,
    horizon: 0xe2d3b0,
    sun: 0xfff6e0,
    fog: 0xddceac,
    fogDensity: 0.0038,
    sunIntensity: 3.2,
    ambient: 1.2,
    ground: 0xa0875e,
  },
  afternoon: {
    azimuth: 150 * DEG,
    elevation: 34 * DEG,
    top: 0x5b84b8,
    horizon: 0xe9c690,
    sun: 0xffdf9e,
    fog: 0xe0bf8c,
    fogDensity: 0.004,
    sunIntensity: 2.8,
    ambient: 1.1,
    ground: 0x94764e,
  },
  sunset: {
    azimuth: 178 * DEG,
    elevation: 3.5 * DEG,
    top: 0x3c3f7a,
    horizon: 0xf07a3c,
    sun: 0xff8a3a,
    fog: 0xd0764a,
    fogDensity: 0.005,
    sunIntensity: 1.9,
    ambient: 0.85,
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
    fogDensity: 0.006,
    sunIntensity: 0.9,
    ambient: 2.1,
    ground: 0x4a4058,
  },
  dusk: {
    azimuth: 182 * DEG,
    elevation: 1.5 * DEG,
    top: 0x2a2f66,
    horizon: 0xd9643a,
    sun: 0xff7038,
    fog: 0xa85a48,
    fogDensity: 0.0055,
    sunIntensity: 1.4,
    ambient: 0.75,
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
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.15, 1.0);
  float t = pow(smoothstep(-0.02, 0.75, h), 0.55);
  vec3 col = mix(uHorizon, uTop, t);
  // dust haze hugging the horizon
  float haze = exp(-abs(h) * 9.0);
  col = mix(col, uHorizon * 1.04, haze * 0.55);
  float c = max(dot(d, normalize(uSunDir)), 0.0);
  float disc = smoothstep(0.9993, 0.9997, c);
  float glow = pow(c, 220.0) * 0.9 + pow(c, 24.0) * 0.38 + pow(c, 5.0) * 0.16;
  col += uSun * (disc * 2.2 + glow) * uSunPower;
  // Left alone, the brightest sky would clip one channel at a time and turn from gold to a
  // greenish yellow. Scale it back by its strongest channel so the hue holds, then let the
  // disc itself burn part of the way out to white.
  float peak = max(col.r, max(col.g, col.b));
  col /= max(peak, 1.0);
  col = mix(col, vec3(1.0), disc * 0.5 * uSunPower);
  // below the horizon: fade to the fog colour so the ground edge never shows
  col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.12, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export class Sky {
  readonly dome: Mesh;
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  readonly bounce: DirectionalLight;
  readonly sunDir = new Vector3(1, 0.3, 0);
  readonly fog: FogExp2;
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

  constructor(scene: Scene, shadows: boolean, shadowSize: number) {
    this.material = new ShaderMaterial({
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
      },
    });
    this.dome = new Mesh(new SphereGeometry(900, 24, 14), this.material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.dome.name = 'sky';
    scene.add(this.dome);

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
    this.fog.color.copy(this.cFog);
    this.fog.density = c.fogDensity;
    this.sun.color.copy(this.cSun);
    this.sun.intensity = c.sunIntensity;
    this.hemi.color.copy(this.cTop).lerp(this.cHorizon, 0.55);
    this.hemi.groundColor.copy(this.cGround);
    this.hemi.intensity = c.ambient;
    this.bounce.color.copy(this.cSun).lerp(this.cGround, 0.35);
    this.bounce.intensity = c.sunIntensity * 0.32;
  }

  /** Keep the dome and the shadow frustum centred on the action. */
  follow(x: number, y: number, z: number): void {
    this.dome.position.set(x, 0, z);
    this.shadowTarget.position.set(x, y, z);
    this.bounce.target.position.set(x, y, z);
    this.bounce.position.set(x - this.sunDir.x * 50, y + 18, z - this.sunDir.z * 50);
    this.sun.position.set(x + this.sunDir.x * 110, y + Math.max(0.2, this.sunDir.y) * 110 + 8, z + this.sunDir.z * 110);
  }

  get fogColor(): Color {
    return this.cFog;
  }

  get elevation(): number {
    return this.current.elevation;
  }
}
