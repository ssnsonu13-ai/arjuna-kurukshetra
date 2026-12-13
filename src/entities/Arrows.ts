/**
 * Every arrow in the air and every arrow standing in the ground. A fixed pool
 * drawn as one instanced mesh; flight is tested as a swept segment against the
 * soldiers, chariots, elephants and the hero.
 */
import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type Scene } from 'three';
import { PAINT } from '../art/rig';
import { ARROW_LENGTH, arrowGeometry } from '../art/weapons';
import { ASTRA_BY_ID, type AstraId } from '../combat/astras';
import { GRAVITY, segmentHitsCylinder } from '../combat/ballistics';
import type { Game } from '../core/Game';
import { clamp01 } from '../core/math';
import { FIELD, heightAt } from '../world/terrain';
import { HitResult, Side, type ArrowHit, type Hittable } from './types';

export interface ArrowOpts {
  /** The host that loosed it; it passes through its own side. */
  side: Side;
  byPlayer: boolean;
  damage: number;
  /** How far the bow was drawn, 0..1. */
  draw: number;
  astra?: AstraId | null;
  /** Gravity multiplier (1 = normal). */
  gravity?: number;
  /** Leave a glowing trail. */
  trail?: boolean;
  /** Tint; defaults by side. */
  color?: number;
  /** Not one of the hero's own shots (an astra's shower): leave his accuracy alone. */
  uncounted?: boolean;
}

class Shaft {
  active = false;
  stuck = false;
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Unit direction, kept for drawing. */
  dx = 0;
  dy = 0;
  dz = 1;
  life = 0;
  side: Side = Side.Pandava;
  byPlayer = false;
  damage = 0;
  draw = 0;
  astra: AstraId | null = null;
  grav = 1;
  trail = false;
  counted = true;
  trailColor = 0xffffff;
  r = 1;
  g = 1;
  b = 1;
}

const FLIGHT_LIFE = 7;
const STUCK_LIFE = 9;
/** Arrows are drawn fatter and longer than life so they can be seen in flight. */
const FLIGHT_WIDE = 2.6;
const FLIGHT_LONG = 1.5;
const STUCK_WIDE = 1.7;

const _c = new Color();
const _hit: ArrowHit = {
  x: 0,
  y: 0,
  z: 0,
  dirX: 0,
  dirZ: 1,
  damage: 0,
  draw: 0,
  byPlayer: false,
  astra: null,
  heightFrac: 0,
};

export class Arrows {
  private readonly pool: Shaft[] = [];
  private readonly mesh: InstancedMesh;
  private readonly mat: Float32Array;
  private readonly col: Float32Array;
  private cursor = 0;
  /** Arrows in flight right now, by the side that loosed them. */
  readonly flying: [number, number] = [0, 0];

  constructor(scene: Scene, private readonly capacity: number) {
    for (let i = 0; i < capacity; i++) this.pool.push(new Shaft());
    this.mesh = new InstancedMesh(arrowGeometry(), PAINT, capacity);
    this.mesh.name = 'arrows';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceColor.setUsage(DynamicDrawUsage);
    this.mat = this.mesh.instanceMatrix.array as Float32Array;
    this.col = this.mesh.instanceColor.array as Float32Array;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  /** Loose an arrow from a point along a unit direction. */
  spawn(x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, o: ArrowOpts): void {
    const a = this.take();
    a.active = true;
    a.stuck = false;
    a.x = x;
    a.y = y;
    a.z = z;
    a.dx = dx;
    a.dy = dy;
    a.dz = dz;
    a.vx = dx * speed;
    a.vy = dy * speed;
    a.vz = dz * speed;
    a.life = FLIGHT_LIFE;
    a.side = o.side;
    a.byPlayer = o.byPlayer;
    a.damage = o.damage;
    a.draw = o.draw;
    a.astra = o.astra ?? null;
    a.grav = o.gravity ?? 1;
    a.trail = o.trail ?? a.astra !== null;
    a.counted = !o.uncounted;
    if (a.astra) {
      _c.set(ASTRA_BY_ID[a.astra].color);
      a.trailColor = _c.getHex();
      a.r = 0.6 + _c.r * 1.2;
      a.g = 0.6 + _c.g * 1.2;
      a.b = 0.6 + _c.b * 1.2;
    } else {
      _c.set(o.color ?? (o.side === Side.Pandava ? 0xffffff : 0xd98a7a));
      a.trailColor = 0xfff2d0;
      a.r = _c.r;
      a.g = _c.g;
      a.b = _c.b;
    }
  }

  /** Next free shaft, or failing that the oldest one standing in the ground. */
  private take(): Shaft {
    const n = this.capacity;
    for (let i = 0; i < n; i++) {
      const a = this.pool[(this.cursor + i) % n]!;
      if (!a.active) {
        this.cursor = (this.cursor + i + 1) % n;
        return a;
      }
    }
    let best = this.pool[0]!;
    for (const a of this.pool) {
      if (a.stuck && (!best.stuck || a.life < best.life)) best = a;
    }
    return best;
  }

  update(dt: number, game: Game): void {
    this.flying[0] = 0;
    this.flying[1] = 0;
    const units = game.units.list;
    const actors = game.actors;
    const player = game.player;
    for (const a of this.pool) {
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) {
        a.active = false;
        continue;
      }
      if (a.stuck) continue;
      this.flying[a.side]++;

      const x0 = a.x;
      const y0 = a.y;
      const z0 = a.z;
      a.vy -= GRAVITY * a.grav * dt;
      const x1 = x0 + a.vx * dt;
      const y1 = y0 + a.vy * dt;
      const z1 = z0 + a.vz * dt;

      const pad = 2.4;
      const minX = Math.min(x0, x1) - pad;
      const maxX = Math.max(x0, x1) + pad;
      const minZ = Math.min(z0, z1) - pad;
      const maxZ = Math.max(z0, z1) + pad;
      // A little forgiveness for the hero's own shots.
      const grace = a.byPlayer ? 0.1 : 0;

      // the ground
      let groundT = 2;
      const g1 = heightAt(x1, z1);
      if (y1 <= g1) {
        const f0 = y0 - heightAt(x0, z0);
        const f1 = y1 - g1;
        groundT = f0 <= 0 ? 0 : f0 / (f0 - f1);
      }

      // What does it meet first? A thing that lets the arrow through (the hero's own
      // car, a rolling hero, a display piece) must not shield whatever stands behind it.
      let skipA: Hittable | null = null;
      let skipB: Hittable | null = null;
      let spent = false;
      for (let pass = 0; pass < 3; pass++) {
        let best = 2;
        let who: Hittable | null = null;
        for (let i = 0; i < units.length; i++) {
          const u = units[i]!;
          if (!u.alive || u.side === a.side) continue;
          if (u.x < minX || u.x > maxX || u.z < minZ || u.z > maxZ) continue;
          const t = segmentHitsCylinder(x0, y0, z0, x1, y1, z1, u.x, u.y, u.z, u.radius + grace, u.height);
          if (t >= 0 && t < best) {
            best = t;
            who = u;
          }
        }
        for (let i = 0; i < actors.length; i++) {
          const c = actors[i]!;
          if (!c.alive || c.side === a.side || c === skipA || c === skipB) continue;
          if (c.x < minX - c.radius || c.x > maxX + c.radius || c.z < minZ - c.radius || c.z > maxZ + c.radius) continue;
          const t = segmentHitsCylinder(x0, y0, z0, x1, y1, z1, c.x, c.y, c.z, c.radius + grace, c.height);
          if (t >= 0 && t < best) {
            best = t;
            who = c;
          }
        }
        if (a.side !== Side.Pandava && player.alive && player !== skipA && player !== skipB) {
          const t = segmentHitsCylinder(x0, y0, z0, x1, y1, z1, player.x, player.y, player.z, player.radius - 0.06, player.height);
          if (t >= 0 && t < best) {
            best = t;
            who = player;
          }
        }
        if (!who || best > groundT) break;
        const hx = x0 + (x1 - x0) * best;
        const hy = y0 + (y1 - y0) * best;
        const hz = z0 + (z1 - z0) * best;
        const h = Math.hypot(a.vx, a.vz) || 1;
        _hit.x = hx;
        _hit.y = hy;
        _hit.z = hz;
        _hit.dirX = a.vx / h;
        _hit.dirZ = a.vz / h;
        _hit.damage = a.damage;
        _hit.draw = a.draw;
        _hit.byPlayer = a.byPlayer;
        _hit.astra = a.astra;
        _hit.heightFrac = clamp01((hy - who.y) / who.height);
        const res = who.onArrow(_hit, game);
        if (res !== HitResult.None) {
          this.struck(a, who, res, hx, hy, hz, game);
          a.active = false;
          if (a.astra) game.astras.detonate(game, a.astra, hx, heightAt(hx, hz), hz, a.byPlayer, a.side);
          spent = true;
          break;
        }
        // it passed through: look again for what stands behind
        if (pass === 0) skipA = who;
        else skipB = who;
      }
      if (spent) continue;

      if (groundT <= 1) {
        const gx = x0 + (x1 - x0) * groundT;
        const gz = z0 + (z1 - z0) * groundT;
        const gy = heightAt(gx, gz);
        const speed = Math.hypot(a.vx, a.vy, a.vz) || 1;
        a.dx = a.vx / speed;
        a.dy = a.vy / speed;
        a.dz = a.vz / speed;
        a.x = gx;
        a.y = gy;
        a.z = gz;
        if (a.astra) {
          a.active = false;
          game.astras.detonate(game, a.astra, gx, gy, gz, a.byPlayer, a.side);
        } else if (gy < -0.9) {
          // into the river
          a.active = false;
          game.fx.splash(gx, -1, gz, 5, 3, 0.2);
        } else {
          a.stuck = true;
          a.life = STUCK_LIFE;
          if (a.byPlayer) {
            game.fx.puff(gx, gy, gz, 3, 0.15, 0.8, 0.8);
            game.audio.thud(gx, gz, 0.5);
          }
        }
        game.events.emit('arrowLanded', { x: gx, y: gy, z: gz, byPlayer: a.byPlayer, draw: a.draw });
        continue;
      }

      a.x = x1;
      a.y = y1;
      a.z = z1;
      if (Math.abs(x1) > FIELD.half || Math.abs(z1) > FIELD.half) {
        a.active = false;
        continue;
      }
      if (a.trail) {
        game.fx.mote(x1, y1, z1, a.trailColor, a.astra ? 0.75 : 0.32, a.astra ? 0.4 : 0.22, a.astra ? 0.8 : 0.45);
      }
    }
  }

  private struck(a: Shaft, who: Hittable, res: HitResult, x: number, y: number, z: number, game: Game): void {
    if (res === HitResult.Blocked) {
      game.fx.sparks(x, y, z, 6, 0xffe2a0, 4);
      game.audio.clang(x, z);
    } else {
      if (who.bloodless) game.fx.puff(x, y, z, 4, 0.15, 1.1, 0.8);
      else game.fx.blood(x, y, z, a.dx, a.dz);
      game.audio.arrowHit(x, z, res === HitResult.Critical || res === HitResult.Kill);
    }
    if (a.byPlayer && a.counted && res !== HitResult.Blocked) game.stats.hits++;
    game.events.emit('arrowHit', { target: who, result: res, byPlayer: a.byPlayer, x, y, z });
  }

  /** Sweep a side's arrows out of the air around a point (the Vayavya). Returns how many were turned. */
  scatter(x: number, z: number, radius: number, side: Side, game: Game): number {
    let n = 0;
    const r2 = radius * radius;
    for (const a of this.pool) {
      if (!a.active || a.stuck || a.side !== side) continue;
      const dx = a.x - x;
      const dz = a.z - z;
      if (dx * dx + dz * dz > r2) continue;
      a.active = false;
      n++;
      if (n < 24) game.fx.sparks(a.x, a.y, a.z, 2, 0xdff1ff, 6);
    }
    return n;
  }

  clear(): void {
    for (const a of this.pool) a.active = false;
    this.mesh.count = 0;
  }

  /** Write the instance buffers. */
  render(): void {
    const m = this.mat;
    const c = this.col;
    let n = 0;
    for (const a of this.pool) {
      if (!a.active) continue;
      let dx: number;
      let dy: number;
      let dz: number;
      let wide: number;
      let long: number;
      let back: number;
      if (a.stuck) {
        dx = a.dx;
        dy = a.dy;
        dz = a.dz;
        wide = STUCK_WIDE;
        long = 1;
        back = ARROW_LENGTH - 0.22; // the head is buried
      } else {
        const s = Math.hypot(a.vx, a.vy, a.vz) || 1;
        dx = a.vx / s;
        dy = a.vy / s;
        dz = a.vz / s;
        wide = FLIGHT_WIDE;
        long = FLIGHT_LONG;
        back = ARROW_LENGTH * long;
      }
      // basis: Z along the shaft, X horizontal, Y completing the frame
      let xx = dz;
      let xz = -dx;
      let xl = Math.hypot(xx, xz);
      if (xl < 1e-4) {
        xx = 1;
        xz = 0;
        xl = 1;
      }
      xx /= xl;
      xz /= xl;
      const yx = dy * xz;
      const yy = dz * xx - dx * xz;
      const yz = -dy * xx;
      const o = n * 16;
      m[o] = xx * wide;
      m[o + 1] = 0;
      m[o + 2] = xz * wide;
      m[o + 3] = 0;
      m[o + 4] = yx * wide;
      m[o + 5] = yy * wide;
      m[o + 6] = yz * wide;
      m[o + 7] = 0;
      m[o + 8] = dx * long;
      m[o + 9] = dy * long;
      m[o + 10] = dz * long;
      m[o + 11] = 0;
      m[o + 12] = a.x - dx * back;
      m[o + 13] = a.y - dy * back;
      m[o + 14] = a.z - dz * back;
      m[o + 15] = 1;
      const k = n * 3;
      c[k] = a.r;
      c[k + 1] = a.g;
      c[k + 2] = a.b;
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
