/**
 * Everything on the plain that does not fight: the ground and river, the two
 * camps, trees, the litter of battle, and the standing hosts that ring the
 * playable field.
 *
 * The Pandavas brought seven akshauhinis to Kurukshetra and the Kauravas
 * eleven (Udyoga Parva), so the eastern host is drawn larger in that ratio.
 */
import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhongMaterial,
  PlaneGeometry,
  Vector3,
  type BufferGeometry,
  type Scene,
} from 'three';
import { CHARIOT_KAURAVA, CHARIOT_PANDAVA, flagMesh, looseWheelGeometry, waveFlag, wreckGeometry } from '../art/chariot';
import { standingElephantGeometry } from '../art/elephant';
import { standingHorseGeometry } from '../art/horse';
import { FACTION_TINT, PAL } from '../art/palette';
import {
  SceneryBatch,
  arrowLitterGeometry,
  debrisGeometry,
  hearthGeometry,
  palmGeometry,
  pavilionGeometry,
  standardPoleGeometry,
  tentGeometry,
  treeGeometry,
} from '../art/props';
import { PAINT } from '../art/rig';
import { hostSoldierGeometry, rankBannerGeometry, rankSoldierGeometry } from '../art/soldiers';
import type { QualitySpec } from '../core/quality';
import { Rng } from '../core/rng';
import { FIELD, buildGround, heightAt } from './terrain';

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

/** Fixed spots the campaign refers to. */
export const PLACES = {
  /** Where Arjuna starts, outside his pavilion. */
  campStart: { x: -306, z: 5, yaw: Math.PI / 2 },
  /** Where the chariot and Krishna wait in camp. */
  campChariot: { x: -274, z: -4, yaw: Math.PI / 2 },
  /** Shooting line of the practice range. */
  range: { x: -296, z: 40 },
  targets: [
    { x: -277, z: 36 },
    { x: -268, z: 43 },
    { x: -257, z: 48 },
  ],
  birdMast: { x: -250, z: 30, h: 7 },
  post: { x: -301, z: 22 },
  strawField: { x: -272, z: 64 },
  /** "Between the two armies" (Gita 1.21). */
  midfield: { x: 40, z: 0 },
  hearths: [
    { x: -300, z: -14 },
    { x: -309, z: -42 },
    { x: -318, z: 72 },
  ],
} as const;

interface Edge {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Unit direction pointing away from the field, in which further ranks stand. */
  dx: number;
  dz: number;
  maxRows: number;
}

const PANDAVA_EDGES: Edge[] = [
  { x0: -344, z0: -215, x1: -344, z1: 300, dx: -1, dz: 0, maxRows: 40 },
  { x0: -318, z0: 248, x1: -75, z1: 248, dx: 0, dz: 1, maxRows: 40 },
  { x0: -318, z0: -243, x1: -90, z1: -243, dx: 0, dz: -1, maxRows: 6 },
];

const KAURAVA_EDGES: Edge[] = [
  { x0: 344, z0: -215, x1: 344, z1: 305, dx: 1, dz: 0, maxRows: 40 },
  { x0: 75, z0: 248, x1: 332, z1: 248, dx: 0, dz: 1, maxRows: 40 },
  { x0: 90, z0: -243, x1: 332, z1: -243, dx: 0, dz: -1, maxRows: 6 },
];

const _m = new Matrix4();
const _c = new Color();
const _v = new Vector3();
const _hidden = new Matrix4().makeScale(0, 0, 0);

/**
 * The paint of the standing hosts. They stand a long way off, where the haze would wash them out:
 * they take less than half of it, so that the armies read as men and colours and not as a grey line.
 */
const HOST = PAINT.clone();
HOST.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <fog_fragment>',
    [
      '#ifdef USE_FOG',
      '  float hostFog = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );',
      '  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, hostFog * 0.42 );',
      '#endif',
    ].join('\n'),
  );
};
HOST.customProgramCacheKey = () => 'host-1';

/** The clock the distant hosts move by. */
const hostTime = { value: 0 };

/**
 * The same paint, for men and standards that are never still: each man rocks
 * from foot to foot in his own time, and each standard flies in the wind. It
 * is done on the graphics card, so the thousands in the hosts cost nothing more.
 * @param banner the shape is a standard on a staff (the cloth hangs from y 5 to 7.2, out along -z)
 */
function livingHost(banner: boolean): typeof HOST {
  const m = HOST.clone();
  m.onBeforeCompile = (shader) => {
    HOST.onBeforeCompile(shader, undefined as never);
    shader.uniforms.uHostTime = hostTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uHostTime;')
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          '  float hostPh = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.61;',
          '  float hostH = max(position.y, 0.0);',
          banner
            ? [
                '  float cloth = smoothstep(4.9, 5.2, position.y) * clamp(-position.z / 1.7, 0.0, 1.0);',
                '  transformed.x += sin(uHostTime * 3.4 + hostPh - position.z * 2.2) * 0.42 * cloth;',
                '  transformed.z += (sin(uHostTime * 2.1 + hostPh) * 0.5 + 0.5) * 0.18 * cloth;',
                '  transformed.x += sin(uHostTime * 0.9 + hostPh) * 0.012 * hostH;',
              ].join('\n')
            : [
                '  transformed.x += sin(uHostTime * 1.25 + hostPh) * 0.05 * hostH;',
                '  transformed.z += sin(uHostTime * 0.8 + hostPh * 1.7) * 0.035 * hostH;',
                '  transformed.y += abs(sin(uHostTime * 1.7 + hostPh * 2.3)) * 0.02 * hostH;',
              ].join('\n'),
          '#endif',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => (banner ? 'host-banner-1' : 'host-live-1');
  return m;
}
const HOST_LIVE = livingHost(false);
const HOST_BANNER = livingHost(true);

export class Battlefield {
  readonly ground: Mesh;
  readonly obstacles: Obstacle[] = [];
  private readonly flags: Mesh[] = [];
  private readonly water: Mesh;
  private readonly waterUniforms = { uWaterTime: { value: 0 }, uWaterSky: { value: new Color(0x9fb8d8) } };

  constructor(scene: Scene, spec: QualitySpec) {
    const rng = new Rng(18_071_947);
    this.ground = buildGround(spec.groundSegments);
    scene.add(this.ground);

    // --- the river along the northern edge ---
    // Water: it takes the colour of the sky where it is seen at a low angle, keeps its own green
    // depth where it is looked down into, and its ripples catch the sun.
    const waterMat = new MeshPhongMaterial({ color: 0x3f6f78, specular: 0xfff2d2, shininess: 90, transparent: true, opacity: 0.9 });
    waterMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.waterUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWater;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWater = (modelMatrix * vec4(position, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWater;\nuniform float uWaterTime;\nuniform vec3 uWaterSky;')
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  float t = uWaterTime;
  vec2 w = vWater;
  float rx = 0.07 * sin(w.x * 0.9 + t * 1.3) + 0.05 * sin(w.x * 2.3 - t * 1.7 + w.y * 1.1) + 0.03 * sin(w.x * 5.1 + w.y * 4.3 + t * 2.4);
  float rz = 0.07 * sin(w.y * 1.7 + t * 1.1) + 0.05 * sin(w.y * 3.1 + w.x * 0.7 - t * 1.9) + 0.03 * sin(w.y * 6.3 - w.x * 3.7 + t * 2.1);
  normal = normalize(normal + (viewMatrix * vec4(rx, 0.0, rz, 0.0)).xyz);
  float glance = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, uWaterSky, 0.25 + 0.7 * glance);
}`,
        );
    };
    waterMat.customProgramCacheKey = () => 'water-1';
    this.water = new Mesh(new PlaneGeometry(FIELD.half * 2, FIELD.riverHalfWidth * 2 + 30), waterMat);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(0, -1.0, FIELD.riverZ);
    this.water.name = 'river';
    scene.add(this.water);

    const scenery = new SceneryBatch();
    this.buildCamps(scene, scenery, rng);
    this.buildTrees(scenery, rng);
    this.buildLitter(scenery, rng);
    this.buildHostCars(scenery, rng);
    scene.add(scenery.build('scenery', spec.shadows));

    this.buildHost(scene, rng, 'pandava', PANDAVA_EDGES, Math.round((spec.hostSize * 7) / 11), Math.PI / 2);
    this.buildHost(scene, rng, 'kaurava', KAURAVA_EDGES, spec.hostSize, -Math.PI / 2);
  }

  /** Stand a one-off piece of scenery on the ground and register it as an obstacle. */
  private place(scenery: SceneryBatch, geo: BufferGeometry, x: number, z: number, yaw: number, r: number, scale = 1): void {
    scenery.take(geo, x, heightAt(x, z), z, yaw, scale);
    if (r > 0) this.obstacles.push({ x, z, r });
  }

  private buildCamps(scene: Scene, scenery: SceneryBatch, rng: Rng): void {
    // Pandava camp, west end.
    this.place(scenery, pavilionGeometry(0xf0e6cf, PAL.saffron), -318, 4, Math.PI / 2, 5.2);
    const tent = tentGeometry(0xe9dfc6, PAL.saffron);
    const tentB = tentGeometry(0xded2b4, PAL.saffronDeep, 2.2, 3);
    for (const x of [-325, -314, -303, -292]) {
      for (const z of [-24, -36, -48, -60]) {
        if (rng.chance(0.14)) continue;
        const jx = x + rng.spread(1.4);
        const jz = z + rng.spread(1.4);
        scenery.add(rng.chance(0.5) ? tent : tentB, jx, heightAt(jx, jz), jz, Math.PI / 2 + rng.spread(0.5));
        this.obstacles.push({ x: jx, z: jz, r: 2.9 });
      }
    }
    for (const [x, z] of [
      [-325, 64],
      [-314, 70],
      [-324, 80],
      [-312, 84],
    ] as const) {
      scenery.add(tent, x, heightAt(x, z), z, Math.PI / 2 + rng.spread(0.5));
      this.obstacles.push({ x, z, r: 2.9 });
    }
    tent.dispose();
    tentB.dispose();
    const hearth = hearthGeometry();
    for (const h of PLACES.hearths) {
      scenery.add(hearth, h.x, heightAt(h.x, h.z), h.z, rng.range(0, 3));
      this.obstacles.push({ x: h.x, z: h.z, r: 0.8 });
    }
    hearth.dispose();
    const horse = standingHorseGeometry();
    for (const [x, z, yaw] of [
      [-292, -72, 0.4],
      [-288.5, -68, 0.9],
      [-295.5, -76, -0.2],
    ] as const) {
      scenery.add(horse, x, heightAt(x, z), z, yaw);
      this.obstacles.push({ x, z, r: 1.1 });
    }
    horse.dispose();
    // The camp gate: two standards of the Pandava host.
    const pole = standardPoleGeometry(6);
    for (const z of [-15, 15]) {
      const x = -260;
      const y = heightAt(x, z);
      scenery.add(pole, x, y, z);
      const flag = flagMesh('pandava', 1.3, 1.78);
      flag.position.set(x, y + 4.9, z);
      flag.rotation.y = Math.PI / 2;
      scene.add(flag);
      this.flags.push(flag);
      this.obstacles.push({ x, z, r: 0.35 });
    }

    // Kaurava camp, east end.
    const dark = tentGeometry(0x6a2a26, PAL.goldDeep);
    for (const x of [306, 316, 326]) {
      for (const z of [-46, -30, -14, 14, 30, 46]) {
        if (rng.chance(0.2)) continue;
        const jx = x + rng.spread(1.2);
        const jz = z + rng.spread(1.2);
        scenery.add(dark, jx, heightAt(jx, jz), jz, -Math.PI / 2 + rng.spread(0.5));
        this.obstacles.push({ x: jx, z: jz, r: 2.9 });
      }
    }
    dark.dispose();
    this.place(scenery, pavilionGeometry(0x5a1f22, PAL.gold), 322, 0, -Math.PI / 2, 5.2);
    for (const z of [-12, 12]) {
      const x = 296;
      const y = heightAt(x, z);
      scenery.add(pole, x, y, z);
      const flag = flagMesh('kaurava', 1.3, 1.78);
      flag.position.set(x, y + 4.9, z);
      flag.rotation.y = -Math.PI / 2;
      scene.add(flag);
      this.flags.push(flag);
      this.obstacles.push({ x, z, r: 0.35 });
    }
    pole.dispose();
  }

  private buildTrees(scenery: SceneryBatch, rng: Rng): void {
    // The far bank of the river.
    for (let i = 0; i < 46; i++) {
      const x = -520 + i * 23 + rng.spread(8);
      const z = FIELD.riverZ - FIELD.riverHalfWidth - rng.range(14, 60);
      const geo = rng.chance(0.4) ? palmGeometry(rng) : treeGeometry(rng);
      scenery.take(geo, x, heightAt(x, z), z, rng.range(0, 6), rng.range(0.9, 1.5));
    }
    // The near bank, in the gap between the two hosts' pickets.
    for (let i = 0; i < 9; i++) {
      const x = -78 + i * 19 + rng.spread(5);
      const z = -250 - rng.range(0, 14);
      const geo = rng.chance(0.5) ? palmGeometry(rng) : treeGeometry(rng);
      scenery.take(geo, x, heightAt(x, z), z, rng.range(0, 6), rng.range(0.9, 1.3));
    }
    // Lone trees inside the field: landmarks, and cover from archers.
    for (const [x, z] of [
      [-190, -205],
      [-120, 212],
      [-40, -214],
      [30, 205],
      [105, -200],
      [190, 214],
      [250, -190],
      [-235, 150],
      [215, -95],
      [-150, -120],
    ] as const) {
      const geo = rng.chance(0.3) ? palmGeometry(rng) : treeGeometry(rng);
      this.place(scenery, geo, x, z, rng.range(0, 6), 0.75, rng.range(1, 1.35));
    }
    // Behind the southern wings.
    for (let i = 0; i < 30; i++) {
      const x = -500 + i * 34 + rng.spread(12);
      const z = 345 + rng.range(0, 70);
      scenery.take(treeGeometry(rng), x, heightAt(x, z), z, rng.range(0, 6), rng.range(1, 1.6));
    }
  }

  private buildLitter(scenery: SceneryBatch, rng: Rng): void {
    const wheel = looseWheelGeometry();
    for (let i = 0; i < 16; i++) {
      const x = rng.range(-210, 270);
      const z = rng.range(-200, 200);
      const y = heightAt(x, z);
      if (rng.chance(0.45)) {
        const style = rng.chance(0.6) ? CHARIOT_KAURAVA : CHARIOT_PANDAVA;
        scenery.take(wreckGeometry(style), x, y - 0.25, z, rng.range(0, 6), 1, rng.spread(0.12), rng.chance(0.5) ? 0.42 : -0.42);
        this.obstacles.push({ x, z, r: 1.7 });
      }
      scenery.add(wheel, x + rng.spread(3), y + 0.1, z + rng.spread(3), rng.range(0, 6), 1, 0, Math.PI / 2 - rng.range(0.05, 0.3));
    }
    wheel.dispose();
    for (let i = 0; i < 52; i++) {
      const x = rng.range(-230, 290);
      const z = rng.range(-215, 215);
      scenery.take(arrowLitterGeometry(rng, rng.int(3, 8)), x, heightAt(x, z), z);
      if (rng.chance(0.4)) {
        const armor = rng.chance(0.5) ? FACTION_TINT.kaurava.armor : FACTION_TINT.pandava.armor;
        scenery.take(debrisGeometry(rng, armor), x + rng.spread(4), heightAt(x, z), z + rng.spread(4));
      }
    }
  }

  /** Chariots and elephants drawn up before the standing hosts. */
  private buildHostCars(scenery: SceneryBatch, rng: Rng): void {
    const horse = standingHorseGeometry();
    const sides = [
      { style: CHARIOT_PANDAVA, x: -338, yaw: Math.PI / 2, tint: FACTION_TINT.pandava },
      { style: CHARIOT_KAURAVA, x: 338, yaw: -Math.PI / 2, tint: FACTION_TINT.kaurava },
    ];
    for (const side of sides) {
      const car = wreckGeometry(side.style);
      const dir = Math.sign(-side.x);
      for (let i = 0; i < 9; i++) {
        const z = -190 + i * 52 + rng.spread(9);
        const x = side.x + rng.spread(2);
        const y = heightAt(x, z);
        scenery.add(car, x, y, z, side.yaw);
        for (const off of [-0.5, 0.5]) {
          scenery.add(horse, x + dir * 3.15, heightAt(x + dir * 3.15, z + off), z + off, side.yaw);
        }
      }
      car.dispose();
      const elephant = standingElephantGeometry(side.tint.armor, PAL.gold);
      for (let i = 0; i < 7; i++) {
        const z = -170 + i * 66 + rng.spread(12);
        const x = side.x - dir * rng.range(14, 26);
        scenery.add(elephant, x, heightAt(x, z), z, side.yaw + rng.spread(0.2));
      }
      for (let i = 0; i < 4; i++) {
        const x = (side.x > 0 ? 110 : -290) + i * 62 + rng.spread(10);
        const z = 268 + rng.range(0, 12);
        scenery.add(elephant, x, heightAt(x, z), z, side.yaw + rng.spread(0.2));
      }
      elephant.dispose();
    }
    horse.dispose();
  }

  private buildHost(scene: Scene, rng: Rng, id: 'pandava' | 'kaurava', edges: Edge[], count: number, yaw: number): void {
    const tint = FACTION_TINT[id];
    // The ranks that face the field are sculpted men; those behind them, mostly hidden, stay simple.
    const frontCap = Math.round(count * (count < 1000 ? 0.12 : 0.22));
    const front = new InstancedMesh(hostSoldierGeometry(tint), HOST_LIVE, frontCap);
    front.name = `host-front-${id}`;
    front.instanceColor = new InstancedBufferAttribute(new Float32Array(frontCap * 3), 3);
    const soldiers = new InstancedMesh(rankSoldierGeometry(tint), HOST_LIVE, count);
    soldiers.name = `host-${id}`;
    soldiers.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    const bannerCap = Math.ceil(count / 9) + 4;
    let f = 0;
    const banners = new InstancedMesh(
      rankBannerGeometry(tint.armor, id === 'pandava' ? PAL.white : PAL.goldDeep),
      HOST_BANNER,
      bannerCap,
    );
    banners.name = `host-banners-${id}`;
    let n = 0;
    let b = 0;
    for (let row = 0; n < count && row < 40; row++) {
      const depth = 2.3 * row * (1 + 0.09 * row);
      const step = 2.15 * (1 + 0.16 * row);
      for (const e of edges) {
        if (row >= e.maxRows) continue;
        const len = Math.hypot(e.x1 - e.x0, e.z1 - e.z0);
        const ux = (e.x1 - e.x0) / len;
        const uz = (e.z1 - e.z0) / len;
        for (let s = rng.range(0, step); s < len && n < count; s += step) {
          const x = e.x0 + ux * s + e.dx * depth + rng.spread(0.35);
          const z = e.z0 + uz * s + e.dz * depth + rng.spread(0.35);
          const y = heightAt(x, z);
          if (y < -0.6) continue;
          const scale = rng.range(1.14, 1.32);
          _m.makeRotationY(yaw + rng.spread(0.12));
          _m.scale(_v.set(scale, scale, scale));
          _m.setPosition(x, y, z);
          const shade = rng.range(0.86, 1.22);
          if (f < frontCap) {
            front.setMatrixAt(f, _m);
            front.setColorAt(f++, _c.setScalar(shade));
            soldiers.setMatrixAt(n, _hidden);
          } else {
            soldiers.setMatrixAt(n, _m);
          }
          soldiers.setColorAt(n, _c.setScalar(shade));
          n++;
          if (row < 6 && b < bannerCap && rng.chance(0.1)) {
            _m.makeRotationY(yaw + rng.spread(0.3));
            _m.setPosition(x + rng.spread(0.6), y, z + rng.spread(0.6));
            banners.setMatrixAt(b++, _m);
          }
        }
      }
    }
    soldiers.count = n;
    soldiers.instanceMatrix.needsUpdate = true;
    if (soldiers.instanceColor) soldiers.instanceColor.needsUpdate = true;
    soldiers.frustumCulled = false;
    front.count = f;
    front.instanceMatrix.needsUpdate = true;
    if (front.instanceColor) front.instanceColor.needsUpdate = true;
    front.frustumCulled = false;
    scene.add(front);
    banners.count = b;
    banners.instanceMatrix.setUsage(DynamicDrawUsage);
    banners.instanceMatrix.needsUpdate = true;
    banners.frustumCulled = false;
    scene.add(soldiers, banners);
  }

  /** Per-frame scenery motion: the camp standards ripple, and the hosts stir and their standards fly. */
  update(t: number, sky?: Color): void {
    hostTime.value = t;
    this.waterUniforms.uWaterTime.value = t;
    if (sky) this.waterUniforms.uWaterSky.value.copy(sky);
    for (let i = 0; i < this.flags.length; i++) waveFlag(this.flags[i]!, t + i * 1.7, 1);
  }

  /** Push a point out of any scenery it overlaps. Returns true if it was moved. */
  resolve(pos: { x: number; z: number }, radius: number): boolean {
    let moved = false;
    for (const o of this.obstacles) {
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const min = o.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2);
        if (d < 1e-4) {
          pos.x = o.x + min;
        } else {
          pos.x = o.x + (dx / d) * min;
          pos.z = o.z + (dz / d) * min;
        }
        moved = true;
      }
    }
    return moved;
  }
}
