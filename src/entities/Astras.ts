/**
 * What the astras do when they land. The definitions (names, costs, sources)
 * live in combat/astras.ts; this is their effect on the field: blasts, the
 * fires and floods they leave behind, and Indra's rain of arrows.
 */
import { AdditiveBlending, CircleGeometry, Mesh, MeshBasicMaterial, NormalBlending, type Scene } from 'three';
import { PAL } from '../art/palette';
import { ASTRA_BY_ID, type AstraId } from '../combat/astras';
import { falloff } from '../combat/damage';
import type { Game } from '../core/Game';
import { heightAt } from '../world/terrain';
import { Elephant } from './Elephant';
import { Mark } from './Fixtures';
import { Side, otherSide } from './types';
import type { Unit } from './Units';

interface Zone {
  kind: 'fire' | 'water';
  x: number;
  y: number;
  z: number;
  r: number;
  /** Seconds left, and the whole span. */
  t: number;
  life: number;
  /** The host whose warrior made it; it troubles the other. */
  side: Side;
  byPlayer: boolean;
  tick: number;
  disc: Mesh | null;
}

interface Rain {
  x: number;
  y: number;
  z: number;
  r: number;
  left: number;
  t: number;
  side: Side;
  byPlayer: boolean;
}

const FIRE_LIFE = 6;
const WATER_LIFE = 8;
const RAIN_ARROWS = 44;
const RAIN_SPAN = 2.2;

export class Astras {
  readonly zones: Zone[] = [];
  private readonly rains: Rain[] = [];
  private readonly discs: Mesh[] = [];

  constructor(scene: Scene) {
    const geo = new CircleGeometry(1, 28);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const disc = new Mesh(
        geo,
        new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: true }),
      );
      disc.visible = false;
      disc.renderOrder = 3;
      scene.add(disc);
      this.discs.push(disc);
    }
  }

  /** Fires on the field that burn the Pandava side (lit by an enemy's astra). */
  get hostileFires(): number {
    let n = 0;
    for (const z of this.zones) if (z.kind === 'fire' && z.side === Side.Kaurava) n++;
    return n;
  }

  clear(): void {
    this.zones.length = 0;
    this.rains.length = 0;
    for (const d of this.discs) d.visible = false;
  }

  /**
   * An astra bursts at a point.
   * @param side the host of the warrior who loosed it
   */
  detonate(game: Game, id: AstraId, x: number, y: number, z: number, byPlayer: boolean, side: Side): void {
    const def = ASTRA_BY_ID[id];
    const r = def.radius;
    const foe = otherSide(side);
    const fx = game.fx;
    switch (id) {
      case 'agneya': {
        fx.ring(x, y, z, r, 0xff8a3c, 0.6, 0.9);
        fx.fire(x, y + 0.5, z, 46, r * 0.5, 2.3);
        fx.sparks(x, y + 0.7, z, 26, PAL.ember, 10);
        fx.smoke(x, y + 1.6, z, 14, r * 0.4, 3.2);
        game.shake(0.55, x, z);
        this.blast(game, x, z, r, 60, 20, side, byPlayer, (u) => u.burn(4, byPlayer));
        for (const c of game.actors) {
          if (!c.alive) continue;
          const d = Math.hypot(c.x - x, c.z - z);
          if (d > r + c.radius) continue;
          if (c instanceof Elephant && c.side === foe) c.panic(x, z, 5);
          if (c instanceof Mark) c.ignite();
        }
        this.addZone('fire', x, y, z, r * 0.75, FIRE_LIFE, side, byPlayer);
        break;
      }
      case 'vayavya': {
        fx.ring(x, y, z, r, 0xbfe3ff, 0.8, 0.7);
        fx.ring(x, y, z, r * 0.55, 0xffffff, 0.5, 0.5);
        fx.gale(x, y, z, 70, r);
        game.shake(0.3, x, z);
        this.blast(game, x, z, r, 10, 8, side, byPlayer, (u, f) => u.knock(x, z, 5 + 5 * f, 1.7));
        const turned = game.arrows.scatter(x, z, r + 6, foe, game);
        if (turned > 0 && byPlayer) game.toast(turned === 1 ? 'An arrow turned aside' : `${turned} arrows turned aside`);
        break;
      }
      case 'varuna': {
        fx.ring(x, y, z, r, 0x4fb6ff, 0.8, 0.8);
        fx.splash(x, y, z, 70, 9, r * 0.5);
        fx.mist(x, y + 0.3, z, 30, r, 0xcfe9ff, 0.9);
        game.shake(0.3, x, z);
        this.blast(game, x, z, r, 18, 10, side, byPlayer, (u) => {
          u.knock(x, z, 4.5, 1);
          u.slowT = 7;
          u.burnT = 0;
        });
        this.quench(x, z, r, game);
        this.addZone('water', x, y, z, r, WATER_LIFE, side, byPlayer);
        break;
      }
      case 'tvashtra': {
        fx.ring(x, y, z, r, 0xc79bff, 1, 0.8);
        fx.mist(x, y + 0.6, z, 70, r, 0xc79bff, 0.7);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          fx.column(x + Math.sin(a) * r * 0.55, y, z + Math.cos(a) * r * 0.55, 0xd9c2ff, 2.2, 7);
        }
        game.units.inRadius(x, z, r, foe, (u) => u.bewilder(9));
        break;
      }
      case 'aindra': {
        fx.ring(x, y, z, r, 0xffe27a, 1.1, 0.7);
        fx.column(x, y, z, 0xffe27a, 34, 46);
        this.rains.push({ x, y, z, r, left: RAIN_ARROWS, t: 0.35, side, byPlayer });
        break;
      }
    }
    game.audio.astra(id, x, z);
    game.events.emit('astra', { id, x, y, z, byPlayer });
  }

  /** Blast damage with falloff, on the soldiers and great beasts of the other host (and the hero, if it was an enemy's). */
  private blast(
    game: Game,
    x: number,
    z: number,
    r: number,
    damage: number,
    heroDamage: number,
    side: Side,
    byPlayer: boolean,
    each: (u: Unit, f: number) => void,
  ): void {
    const foe = otherSide(side);
    game.units.inRadius(x, z, r, foe, (u, d) => {
      const f = falloff(d, r);
      u.onStrike(damage * f, x, z, game, byPlayer);
      if (u.alive) each(u, f);
    });
    for (const c of game.actors) {
      if (!c.alive || c.side !== foe) continue;
      const d = Math.max(0, Math.hypot(c.x - x, c.z - z) - c.radius);
      if (d < r) c.onStrike(damage * falloff(d, r) * 0.8, x, z, game, byPlayer);
    }
    if (side === Side.Kaurava) {
      const p = game.player;
      const d = Math.hypot(p.x - x, p.z - z);
      if (p.alive && d < r) {
        p.onStrike(heroDamage * falloff(d, r) * game.balance.enemyDamage, x, z, game, false);
        p.shove(x, z, 6);
      }
    }
  }

  private addZone(kind: Zone['kind'], x: number, y: number, z: number, r: number, life: number, side: Side, byPlayer: boolean): void {
    let disc: Mesh | null = null;
    for (const d of this.discs) {
      if (!d.visible) {
        disc = d;
        break;
      }
    }
    if (disc) {
      const m = disc.material as MeshBasicMaterial;
      m.color.set(kind === 'fire' ? 0xff7a2a : 0x3f8fd0);
      m.blending = kind === 'fire' ? AdditiveBlending : NormalBlending;
      m.needsUpdate = true;
      disc.position.set(x, y + 0.2, z);
      disc.scale.set(r, 1, r);
      disc.visible = true;
    }
    this.zones.push({ kind, x, y, z, r, t: life, life, side, byPlayer, tick: 0, disc });
  }

  /** Put out the fires around a point. Returns how many went out. */
  quench(x: number, z: number, r: number, game: Game): number {
    let n = 0;
    for (const zn of this.zones) {
      if (zn.kind !== 'fire' || zn.t <= 0) continue;
      if (Math.hypot(zn.x - x, zn.z - z) > r + zn.r * 0.6) continue;
      zn.t = 0;
      n++;
      game.fx.mist(zn.x, zn.y + 0.4, zn.z, 26, zn.r, 0xe8eef2, 1.6);
      game.fx.smoke(zn.x, zn.y + 1, zn.z, 8, zn.r * 0.5, 3);
    }
    if (n > 0) game.audio.hiss(x, z);
    return n;
  }

  update(dt: number, game: Game): void {
    const fx = game.fx;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i]!;
      zn.t -= dt;
      if (zn.t <= 0) {
        if (zn.disc) zn.disc.visible = false;
        this.zones.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, zn.t / 1.2) * Math.min(1, (zn.life - zn.t) / 0.3);
      if (zn.disc) (zn.disc.material as MeshBasicMaterial).opacity = (zn.kind === 'fire' ? 0.22 : 0.34) * fade;
      const foe = otherSide(zn.side);
      zn.tick -= dt;
      if (zn.kind === 'fire') {
        if (Math.random() < dt * 26 * fade) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * zn.r;
          const px = zn.x + Math.sin(a) * d;
          const pz = zn.z + Math.cos(a) * d;
          fx.fire(px, heightAt(px, pz) + 0.2, pz, 1, 0.5, 1.5);
          if (Math.random() < 0.18) fx.smoke(px, heightAt(px, pz) + 1.6, pz, 1, 0.4, 2.6);
        }
        if (zn.tick <= 0) {
          zn.tick = 0.4;
          game.units.inRadius(zn.x, zn.z, zn.r, foe, (u) => u.burn(1.3, zn.byPlayer));
          if (zn.side === Side.Kaurava) {
            const p = game.player;
            if (p.alive && Math.hypot(p.x - zn.x, p.z - zn.z) < zn.r) {
              p.onStrike(3.2 * game.balance.enemyDamage, zn.x, zn.z, game, false);
            }
          }
        }
      } else {
        if (Math.random() < dt * 9 * fade) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * zn.r;
          fx.splash(zn.x + Math.sin(a) * d, zn.y + 0.1, zn.z + Math.cos(a) * d, 2, 2.2, 0.3);
        }
        if (zn.tick <= 0) {
          zn.tick = 0.4;
          game.units.inRadius(zn.x, zn.z, zn.r, foe, (u) => {
            if (u.slowT < 1) u.slowT = 1;
            u.burnT = 0;
          });
        }
      }
    }

    // Indra's weapon: one arrow becomes a storm.
    for (let i = this.rains.length - 1; i >= 0; i--) {
      const rn = this.rains[i]!;
      rn.t -= dt;
      const gap = RAIN_SPAN / RAIN_ARROWS;
      while (rn.t <= 0 && rn.left > 0) {
        rn.t += gap;
        rn.left--;
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * rn.r;
        const tx = rn.x + Math.sin(a) * d;
        const tz = rn.z + Math.cos(a) * d;
        // they fall steeply, with a slant from the west
        const sx = tx - 7;
        const sy = rn.y + 34;
        const len = Math.hypot(7, 34);
        game.arrows.spawn(sx, sy, tz, 7 / len, -34 / len, 0, 62, {
          side: rn.side,
          byPlayer: rn.byPlayer,
          damage: rn.side === Side.Kaurava ? 9 * game.balance.enemyDamage : 24,
          draw: 1,
          trail: true,
          color: 0xffe9a0,
          uncounted: true,
        });
      }
      if (rn.left <= 0) this.rains.splice(i, 1);
    }
  }
}
