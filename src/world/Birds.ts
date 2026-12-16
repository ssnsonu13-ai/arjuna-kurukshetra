/**
 * Kites and vultures wheeling over the field, as they do over every battle of
 * the epic. They are scenery: one draw call, moved entirely by the vertex
 * shader, and nothing in the game reads them.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, type Scene } from 'three';
import { Rng } from '../core/rng';

const VERT = /* glsl */ `
attribute vec3 aHome;
attribute vec4 aOrbit; // radius, speed, phase, size
attribute vec3 aShape; // along the body, out along the wing (signed), which wing tip (0 or 1)
uniform float uTime;
varying float vShade;
varying float vDepth;
void main() {
  float a = aOrbit.z + uTime * aOrbit.y;
  float dir = sign(aOrbit.y);
  vec2 radial = vec2(cos(a), sin(a));
  vec2 ahead = vec2(-sin(a), cos(a)) * dir;
  // a slow beat now and then; most of the time the wings are held out, a little raised
  float beat = sin(uTime * 3.1 + aOrbit.z * 7.0) * smoothstep(0.55, 0.9, sin(uTime * 0.37 + aOrbit.z * 3.0));
  float lift = abs(aShape.y) * (0.16 + 0.45 * beat);
  // banked into the turn
  float bank = -0.32 * dir;
  vec3 p = aHome + vec3(radial.x, 0.0, radial.y) * aOrbit.x;
  p.y += 4.0 * sin(a * 0.5 + aOrbit.z);
  p.xz += ahead * aShape.x * aOrbit.w + radial * aShape.y * aOrbit.w * cos(bank);
  p.y += (lift + aShape.y * sin(bank)) * aOrbit.w;
  vShade = 0.75 + 0.25 * aShape.z;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform vec3 uFog;
uniform float uFogDensity;
varying float vShade;
varying float vDepth;
void main() {
  float f = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
  gl_FragColor = vec4(mix(uColor * vShade, uFog, clamp(f, 0.0, 1.0)), 1.0);
  #include <colorspace_fragment>
}
`;

/** Where the flocks turn: over the middle of the field and over each host. */
const FLOCKS: readonly [number, number][] = [
  [0, 0],
  [-150, 90],
  [140, -80],
  [60, 150],
  [-70, -150],
  [250, 40],
  [-260, -30],
];

export class Birds {
  private readonly material: ShaderMaterial;

  constructor(scene: Scene, count: number) {
    const rng = new Rng(90_210);
    // a bird is four triangles: two wings, each a broad blade swept back to its tip
    const shape: [number, number, number][] = [
      // left wing
      [0.28, 0, 0], [0.0, -1, 1], [-0.22, 0, 0],
      [0.28, 0, 0], [0.34, -0.5, 0.5], [0.0, -1, 1],
      // right wing
      [0.28, 0, 0], [-0.22, 0, 0], [0.0, 1, 1],
      [0.28, 0, 0], [0.0, 1, 1], [0.34, 0.5, 0.5],
      // body and tail
      [0.42, 0, 0], [-0.5, -0.1, 0], [-0.5, 0.1, 0],
    ];
    const per = shape.length;
    const home = new Float32Array(count * per * 3);
    const orbit = new Float32Array(count * per * 4);
    const sh = new Float32Array(count * per * 3);
    for (let i = 0; i < count; i++) {
      const flock = FLOCKS[i % FLOCKS.length]!;
      const hx = flock[0] + rng.spread(30);
      const hy = rng.range(34, 78);
      const hz = flock[1] + rng.spread(30);
      const radius = rng.range(16, 48);
      const speed = (rng.range(5, 8) / radius) * (rng.chance(0.5) ? 1 : -1);
      const phase = rng.range(0, Math.PI * 2);
      const size = rng.range(1.5, 2.3);
      for (let k = 0; k < per; k++) {
        const v = i * per + k;
        home.set([hx, hy, hz], v * 3);
        orbit.set([radius, speed, phase, size], v * 4);
        sh.set(shape[k]!, v * 3);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(count * per * 3), 3));
    geo.setAttribute('aHome', new BufferAttribute(home, 3));
    geo.setAttribute('aOrbit', new BufferAttribute(orbit, 4));
    geo.setAttribute('aShape', new BufferAttribute(sh, 3));
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new Color(0x2c2520) },
        uFog: { value: new Color() },
        uFogDensity: { value: 0.002 },
      },
    });
    const mesh = new Mesh(geo, this.material);
    mesh.frustumCulled = false;
    mesh.name = 'birds';
    scene.add(mesh);
  }

  update(time: number, fog: Color, fogDensity: number): void {
    const u = this.material.uniforms;
    u.uTime!.value = time;
    (u.uFog!.value as Color).copy(fog);
    u.uFogDensity!.value = fogDensity;
  }
}
