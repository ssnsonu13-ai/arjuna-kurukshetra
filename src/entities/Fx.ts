/**
 * Particles: dust, sparks, fire, smoke, spray and mist. Two point clouds
 * (one additive, one alpha-blended) fed from fixed ring buffers, so emitting
 * never allocates.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  RingGeometry,
  ShaderMaterial,
  type Scene,
} from 'three';
import { PAL } from '../art/palette';

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
uniform float uScale;
uniform float uFogDensity;
varying vec3 vColor;
varying float vAlpha;
varying float vFog;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(0.2, -mv.z);
  gl_PointSize = min(420.0, aSize * uScale / d);
  vColor = aColor;
  vAlpha = aAlpha;
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
}
`;

const FRAG = /* glsl */ `
precision mediump float;
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform float uAdditive;
varying vec3 vColor;
varying float vAlpha;
varying float vFog;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
  if (a < 0.004) discard;
  vec3 col = mix(vColor, uFogColor, vFog * (1.0 - uAdditive));
  a *= 1.0 - vFog * uAdditive;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

function puffTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

class Cloud {
  readonly points: Points;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly span: Float32Array;
  private readonly size0: Float32Array;
  private readonly alpha0: Float32Array;
  private readonly grav: Float32Array;
  private readonly drag: Float32Array;
  private readonly grow: Float32Array;
  private next = 0;
  private live = 0;
  readonly material: ShaderMaterial;

  constructor(scene: Scene, private readonly capacity: number, additive: boolean, map: CanvasTexture) {
    const n = capacity;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.span = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.alpha0 = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grow = new Float32Array(n);
    const geo = new BufferGeometry();
    const attr = (arr: Float32Array, item: number): BufferAttribute => {
      const a = new BufferAttribute(arr, item);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    geo.setAttribute('position', attr(this.pos, 3));
    geo.setAttribute('aColor', attr(this.col, 3));
    geo.setAttribute('aSize', attr(this.size, 1));
    geo.setAttribute('aAlpha', attr(this.alpha, 1));
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
      uniforms: {
        uMap: { value: map },
        uScale: { value: 600 },
        uFogDensity: { value: 0.004 },
        uFogColor: { value: new Color(0xffffff) },
        uAdditive: { value: additive ? 1 : 0 },
      },
    });
    this.points = new Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
    this.points.name = additive ? 'fx-glow' : 'fx-dust';
    scene.add(this.points);
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    r: number,
    g: number,
    b: number,
    alpha: number,
    gravity: number,
    drag: number,
    grow: number,
  ): void {
    const i = this.next;
    this.next = (i + 1) % this.capacity;
    const o = i * 3;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.vel[o] = vx;
    this.vel[o + 1] = vy;
    this.vel[o + 2] = vz;
    this.col[o] = r;
    this.col[o + 1] = g;
    this.col[o + 2] = b;
    this.life[i] = life;
    this.span[i] = life;
    this.size0[i] = size;
    this.alpha0[i] = alpha;
    this.grav[i] = gravity;
    this.drag[i] = drag;
    this.grow[i] = grow;
    this.size[i] = size;
    this.alpha[i] = alpha;
    this.live = Math.max(this.live, 1);
  }

  update(dt: number): void {
    if (this.live === 0) return;
    let live = 0;
    for (let i = 0; i < this.capacity; i++) {
      let life = this.life[i]!;
      if (life <= 0) continue;
      life -= dt;
      this.life[i] = life;
      if (life <= 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      live++;
      const o = i * 3;
      const k = Math.max(0, 1 - this.drag[i]! * dt);
      this.vel[o] = this.vel[o]! * k;
      this.vel[o + 1] = this.vel[o + 1]! * k - this.grav[i]! * dt;
      this.vel[o + 2] = this.vel[o + 2]! * k;
      this.pos[o] = this.pos[o]! + this.vel[o]! * dt;
      this.pos[o + 1] = this.pos[o + 1]! + this.vel[o + 1]! * dt;
      this.pos[o + 2] = this.pos[o + 2]! + this.vel[o + 2]! * dt;
      const u = 1 - life / this.span[i]!;
      // quick fade-in, long fade-out
      this.alpha[i] = this.alpha0[i]! * Math.min(1, u * 8) * (1 - u) * (1 - u * 0.4);
      this.size[i] = this.size0[i]! * (1 + this.grow[i]! * u);
    }
    this.live = live;
    const g = this.points.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('aColor').needsUpdate = true;
    g.getAttribute('aSize').needsUpdate = true;
    g.getAttribute('aAlpha').needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
    this.live = 1; // force one upload
  }
}

interface Ring {
  mesh: Mesh;
  t: number;
  span: number;
  radius: number;
  alpha: number;
}

const _c = new Color();

export class Fx {
  private readonly glow: Cloud;
  private readonly dust: Cloud;
  private readonly rings: Ring[] = [];
  private seed = 1;

  constructor(scene: Scene, capacity: number) {
    const map = puffTexture();
    const half = Math.max(256, Math.floor(capacity / 2));
    this.dust = new Cloud(scene, half, false, map);
    this.glow = new Cloud(scene, half, true, map);
    const ringGeo = new RingGeometry(0.86, 1, 40);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const mesh = new Mesh(
        ringGeo,
        new MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: AdditiveBlending,
          side: DoubleSide,
        }),
      );
      mesh.visible = false;
      mesh.renderOrder = 4;
      scene.add(mesh);
      this.rings.push({ mesh, t: 0, span: 0, radius: 1, alpha: 0 });
    }
  }

  /** Cheap local random; particles need not be reproducible. */
  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private sym(): number {
    return this.rnd() * 2 - 1;
  }

  setView(viewportHeight: number, fovDeg: number, fogColor: Color, fogDensity: number): void {
    const scale = viewportHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
    for (const c of [this.dust, this.glow]) {
      const u = c.material.uniforms;
      u.uScale!.value = scale;
      u.uFogDensity!.value = fogDensity;
      (u.uFogColor!.value as Color).copy(fogColor);
    }
  }

  update(dt: number): void {
    this.dust.update(dt);
    this.glow.update(dt);
    for (const r of this.rings) {
      if (r.t <= 0) continue;
      r.t -= dt;
      if (r.t <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const u = 1 - r.t / r.span;
      const s = r.radius * (0.15 + 0.85 * (1 - (1 - u) * (1 - u)));
      r.mesh.scale.set(s, 1, s);
      (r.mesh.material as MeshBasicMaterial).opacity = r.alpha * (1 - u);
    }
  }

  clear(): void {
    this.dust.clear();
    this.glow.clear();
    for (const r of this.rings) {
      r.t = 0;
      r.mesh.visible = false;
    }
  }

  /** A ring that spreads over the ground. */
  ring(x: number, y: number, z: number, radius: number, color: number, span = 0.7, alpha = 0.8): void {
    let best = this.rings[0]!;
    for (const r of this.rings) {
      if (r.t <= 0) {
        best = r;
        break;
      }
      if (r.t < best.t) best = r;
    }
    best.t = span;
    best.span = span;
    best.radius = radius;
    best.alpha = alpha;
    best.mesh.position.set(x, y + 0.12, z);
    best.mesh.visible = true;
    (best.mesh.material as MeshBasicMaterial).color.set(color);
  }

  /** Dust kicked up from the ground. */
  puff(x: number, y: number, z: number, count: number, spread = 0.6, speed = 1.4, size = 1.5, color: number = PAL.dustLight): void {
    _c.set(color);
    for (let i = 0; i < count; i++) {
      this.dust.emit(
        x + this.sym() * spread,
        y + 0.1 + this.rnd() * 0.3,
        z + this.sym() * spread,
        this.sym() * speed,
        0.4 + this.rnd() * speed,
        this.sym() * speed,
        0.7 + this.rnd() * 0.9,
        size * (0.6 + this.rnd() * 0.8),
        _c.r,
        _c.g,
        _c.b,
        0.34,
        0.6,
        1.4,
        1.6,
      );
    }
  }

  /** A low trail of dust behind wheels and hooves. */
  trail(x: number, y: number, z: number, size = 1.8): void {
    _c.set(PAL.dustLight);
    this.dust.emit(x + this.sym() * 0.5, y + 0.2, z + this.sym() * 0.5, this.sym() * 0.6, 0.5 + this.rnd() * 0.8, this.sym() * 0.6, 1.3 + this.rnd(), size, _c.r, _c.g, _c.b, 0.26, 0.1, 0.8, 2.2);
  }

  /** Bright sparks: metal on metal, or an arrow striking home. */
  sparks(x: number, y: number, z: number, count: number, color: number = PAL.ember, speed = 5): void {
    _c.set(color);
    for (let i = 0; i < count; i++) {
      this.glow.emit(x, y, z, this.sym() * speed, this.rnd() * speed, this.sym() * speed, 0.2 + this.rnd() * 0.3, 0.22, _c.r, _c.g, _c.b, 1, 12, 1.5, -0.6);
    }
  }

  /** A strike on flesh: a short dark spray. */
  blood(x: number, y: number, z: number, dirX: number, dirZ: number): void {
    _c.set(PAL.blood);
    for (let i = 0; i < 5; i++) {
      this.dust.emit(x, y, z, dirX * 2.5 + this.sym() * 1.4, 0.6 + this.rnd() * 1.6, dirZ * 2.5 + this.sym() * 1.4, 0.3 + this.rnd() * 0.3, 0.3, _c.r, _c.g, _c.b, 0.8, 9, 1, 0.5);
    }
  }

  /** Flames licking upward from a point or over a disc. */
  fire(x: number, y: number, z: number, count: number, radius = 0.4, size = 1.2): void {
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const r = Math.sqrt(this.rnd()) * radius;
      _c.set(this.rnd() < 0.5 ? PAL.fire : PAL.ember);
      this.glow.emit(x + Math.cos(a) * r, y + this.rnd() * 0.4, z + Math.sin(a) * r, this.sym() * 0.5, 1.6 + this.rnd() * 2.4, this.sym() * 0.5, 0.35 + this.rnd() * 0.5, size * (0.5 + this.rnd()), _c.r, _c.g, _c.b, 0.85, -1.5, 1.2, -0.5);
    }
  }

  smoke(x: number, y: number, z: number, count: number, radius = 0.5, size = 2.2): void {
    _c.set(0x2c2622);
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const r = Math.sqrt(this.rnd()) * radius;
      this.dust.emit(x + Math.cos(a) * r, y + 0.6 + this.rnd(), z + Math.sin(a) * r, this.sym() * 0.5, 1.2 + this.rnd() * 1.5, this.sym() * 0.5, 1.4 + this.rnd() * 1.4, size, _c.r, _c.g, _c.b, 0.32, -0.3, 0.5, 1.8);
    }
  }

  /** Water thrown up from a point. */
  splash(x: number, y: number, z: number, count: number, speed = 7, radius = 0.5): void {
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const r = Math.sqrt(this.rnd()) * radius;
      _c.set(this.rnd() < 0.6 ? PAL.water : 0xffffff);
      this.glow.emit(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, Math.cos(a) * speed * 0.35 * this.rnd(), speed * (0.5 + this.rnd() * 0.7), Math.sin(a) * speed * 0.35 * this.rnd(), 0.7 + this.rnd() * 0.7, 0.42, _c.r, _c.g, _c.b, 0.7, 11, 0.4, 0.4);
    }
  }

  /** Streaks racing outward along the ground: a gale. */
  gale(x: number, y: number, z: number, count: number, radius: number): void {
    _c.set(PAL.wind);
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = radius * (1.3 + this.rnd() * 0.9);
      this.glow.emit(x + Math.cos(a) * 0.6, y + 0.3 + this.rnd() * 1.8, z + Math.sin(a) * 0.6, Math.cos(a) * sp, this.sym() * 1.2, Math.sin(a) * sp, 0.5 + this.rnd() * 0.35, 0.7, _c.r, _c.g, _c.b, 0.42, 0, 1.6, 1.2);
    }
    this.puff(x, y, z, Math.ceil(count * 0.5), radius * 0.5, radius * 0.9, 2.4);
  }

  /** Slow luminous haze: bewilderment, or the light of a boon. */
  mist(x: number, y: number, z: number, count: number, radius: number, color: number = PAL.spirit, rise = 0.5): void {
    _c.set(color);
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const r = Math.sqrt(this.rnd()) * radius;
      this.glow.emit(x + Math.cos(a) * r, y + 0.3 + this.rnd() * 1.6, z + Math.sin(a) * r, this.sym() * 0.4, rise * (0.4 + this.rnd()), this.sym() * 0.4, 1.2 + this.rnd() * 1.4, 1.5 + this.rnd() * 1.3, _c.r, _c.g, _c.b, 0.2, 0, 0.4, 0.9);
    }
  }

  /** One glowing mote, for arrow trails. */
  mote(x: number, y: number, z: number, color: number, size = 0.5, life = 0.35, alpha = 0.7): void {
    _c.set(color);
    this.glow.emit(x, y, z, 0, 0, 0, life, size, _c.r, _c.g, _c.b, alpha, 0, 0, -0.7);
  }

  /** A column of light rising from a point (a soul departing, a boon descending). */
  column(x: number, y: number, z: number, color: number, height: number, count: number): void {
    _c.set(color);
    for (let i = 0; i < count; i++) {
      this.glow.emit(x + this.sym() * 0.3, y + this.rnd() * height, z + this.sym() * 0.3, 0, 2 + this.rnd() * 3, 0, 1.2 + this.rnd(), 1.1 + this.rnd(), _c.r, _c.g, _c.b, 0.5, 0, 0.2, 0.6);
    }
  }
}
