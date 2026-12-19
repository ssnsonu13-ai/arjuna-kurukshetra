/**
 * The rank and file of both hosts: swordsmen, spearmen, archers and horsemen.
 * One pooled class with a small state machine; drawn through the instanced
 * soldier and horse renderers.
 */
import type { Color } from 'three';
import {
  poseAimBow,
  poseFall,
  poseFlee,
  poseGuard,
  poseIdle,
  poseKnocked,
  poseRide,
  poseRun,
  poseSlash,
  poseThrust,
  type Carry,
} from '../art/anim';
import { ClipPose, applyClip, clip, handsFollowForearms, lowerBody, mask, sampleClip, sampleCycle } from '../art/clips';
import { DARK_HORSES } from '../art/horse';
import { Pose, makeMatrices, solveSkeleton } from '../art/skeleton';
import { GEAR, SKINS, TINTS, type Tint, type TintId } from '../art/soldiers';
import { GRAVITY, leadTarget, solveLaunch } from '../combat/ballistics';
import { isFrontal, resolveArrowHit } from '../combat/damage';
import { MAX_AIM_ON_HERO, MAX_MELEE_ON_HERO, UNIT_STATS, type UnitKind } from '../combat/roster';
import type { Game } from '../core/Game';
import { angleDelta, clamp, clamp01, turnToward } from '../core/math';
import { FIELD, heightAt } from '../world/terrain';
import { HitResult, Side, otherSide, type ArrowHit, type Hittable } from './types';

export { UNIT_STATS, type UnitKind } from '../combat/roster';

export interface SpawnOpts {
  kind: UnitKind;
  side: Side;
  x: number;
  z: number;
  yaw?: number;
  tint?: TintId;
  /** Free label the campaign scripts use to count a group. */
  squad?: number;
  /** March here before taking up a position. */
  goalX?: number;
  goalZ?: number;
  hp?: number;
  aggro?: number;
  /** A figure in a tableau: stands, never fights, cannot be hit. */
  passive?: boolean;
}

const BURN_DPS = 7;
const CORPSE_TIME = 7;
/** metres from the camera within which troops run with the motion capture */
const TROOP_CLIP_RANGE = 45;
const _clipPose = new ClipPose();
/** Seconds into the captured cut (Sword And Shield Slash) for a swing done to fraction a: its blade is fastest at 0.83 s, the game's blow lands at about 0.42. */
function slashTime(a: number): number {
  return a < 0.42 ? 0.15 + (a / 0.42) * (0.83 - 0.15) : 0.83 + ((a - 0.42) / 0.58) * (1.55 - 0.83);
}
const _clipMask = mask(0);
const ENEMY_ARROW_SPEED = 46;
const HORSE_SEAT = 0.56;

const _lead = { x: 0, z: 0 };
const _dir = { x: 0, y: 0, z: 1 };

export class Unit implements Hittable {
  /** The pool slot holds a living soldier or a corpse. */
  used = false;
  alive = false;
  targetable = true;
  side: Side = Side.Kaurava;
  kind: UnitKind = 'sword';
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vz = 0;
  yaw = 0;
  radius = 0.42;
  height = 1.82;
  scale = 1;
  hp = 1;
  maxHp = 1;
  speed = 4;
  tint: Tint = TINTS.kaurava;
  skin: Color = SKINS[0]!;
  horse: Color = DARK_HORSES[0]!;
  gear = 0;
  squad = 0;
  passive = false;
  aggro = 24;

  target: Hittable | null = null;
  private retargetT = 0;
  /** Progress of the current blow, or -1. */
  attackT = -1;
  private struck = false;
  private cooldown = 0;
  /** Seconds an archer has been drawing. */
  aimT = 0;
  private aimDur = 1.2;
  aimPitch = 0;
  private passT = 0;

  /** Stride phase and current ground speed, for the animation. */
  phase = 0;
  moving = 0;
  hitT = 0;
  seed = 0;

  burnT = 0;
  private burnByPlayer = false;
  slowT = 0;
  bewilderT = 0;
  terrorT = 0;
  private terrorX = 0;
  private terrorZ = 0;
  knockT = 0;
  knockDur = 1;
  private kbx = 0;
  private kbz = 0;

  deathT = 0;
  variant = 0;

  homeX = 0;
  homeZ = 0;
  homeYaw = 0;
  private goalX = 0;
  private goalZ = 0;
  private hasGoal = false;
  private returning = false;

  // desired velocity and facing, set by the behaviours
  private wx = 0;
  private wz = 0;
  private face = 0;

  readonly pose = new Pose();

  init(o: SpawnOpts): void {
    const s = UNIT_STATS[o.kind];
    this.used = true;
    this.alive = true;
    this.targetable = !o.passive;
    this.side = o.side;
    this.kind = o.kind;
    this.x = o.x;
    this.z = o.z;
    this.y = heightAt(o.x, o.z);
    this.vx = 0;
    this.vz = 0;
    this.yaw = o.yaw ?? (o.side === Side.Pandava ? Math.PI / 2 : -Math.PI / 2);
    this.radius = s.radius;
    this.height = s.height;
    this.scale = 0.95 + Math.random() * 0.12;
    this.maxHp = o.hp ?? s.hp;
    this.hp = this.maxHp;
    this.speed = s.speed * (0.92 + Math.random() * 0.16);
    this.tint = TINTS[o.tint ?? (o.side === Side.Pandava ? 'pandava' : 'kaurava')];
    this.skin = SKINS[Math.floor(Math.random() * SKINS.length)]!;
    this.horse = DARK_HORSES[Math.floor(Math.random() * DARK_HORSES.length)]!;
    this.squad = o.squad ?? 0;
    this.passive = o.passive ?? false;
    this.aggro = o.aggro ?? s.aggro;
    this.gear =
      o.kind === 'sword'
        ? GEAR.Helm | GEAR.Sword | GEAR.Shield
        : o.kind === 'spear'
          ? GEAR.Spear | (Math.random() < 0.6 ? GEAR.Helm : 0)
          : o.kind === 'archer'
            ? GEAR.Bow | (Math.random() < 0.3 ? GEAR.Helm : 0)
            : GEAR.Helm | GEAR.Spear;
    this.target = null;
    this.retargetT = Math.random() * 0.5;
    this.attackT = -1;
    this.struck = false;
    this.cooldown = Math.random() * 0.8;
    this.aimT = 0;
    this.aimPitch = 0;
    this.passT = 0;
    this.phase = Math.random() * 6.28;
    this.moving = 0;
    this.hitT = 0;
    this.seed = Math.random() * 100;
    this.burnT = 0;
    this.slowT = 0;
    this.bewilderT = 0;
    this.terrorT = 0;
    this.knockT = 0;
    this.kbx = 0;
    this.kbz = 0;
    this.deathT = 0;
    this.homeX = o.x;
    this.homeZ = o.z;
    this.homeYaw = this.yaw;
    this.hasGoal = o.goalX !== undefined && o.goalZ !== undefined;
    this.goalX = o.goalX ?? o.x;
    this.goalZ = o.goalZ ?? o.z;
    this.returning = false;
    this.wx = 0;
    this.wz = 0;
    this.face = this.yaw;
    this.pose.reset();
  }

  get hasShield(): boolean {
    return (this.gear & GEAR.Shield) !== 0;
  }

  /** Cannot defend himself: down, mazed or running. */
  get helpless(): boolean {
    return this.knockT > 0 || this.bewilderT > 0 || this.terrorT > 0;
  }

  /** Send him somewhere; he fights whoever he meets on the way. */
  orderTo(x: number, z: number): void {
    this.goalX = x;
    this.goalZ = z;
    this.hasGoal = true;
    this.returning = false;
  }

  // --- being hurt -----------------------------------------------------------

  onArrow(hit: ArrowHit, game: Game): HitResult {
    if (!this.alive || this.passive) return HitResult.None;
    const res = resolveArrowHit({
      base: hit.damage,
      draw: hit.draw,
      head: hit.heightFrac > 0.84 && this.kind !== 'rider',
      shield: this.hasShield,
      frontal: isFrontal(this.yaw, -hit.dirX, -hit.dirZ),
      helpless: this.helpless,
    });
    if (res.blocked) return HitResult.Blocked;
    this.hp -= res.damage;
    this.hitT = 0.3;
    this.x += hit.dirX * 0.18;
    this.z += hit.dirZ * 0.18;
    if (this.hp <= 0) {
      this.die(game, hit.byPlayer);
      return HitResult.Kill;
    }
    // an arrow from nowhere: look for who loosed it
    if (!this.target) this.retargetT = 0;
    return res.critical ? HitResult.Critical : HitResult.Hit;
  }

  onStrike(amount: number, fromX: number, fromZ: number, game: Game, byPlayer: boolean): HitResult {
    if (!this.alive || this.passive) return HitResult.None;
    this.hp -= amount;
    this.hitT = 0.3;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    this.x += (dx / d) * 0.2;
    this.z += (dz / d) * 0.2;
    if (this.hp <= 0) {
      this.die(game, byPlayer);
      return HitResult.Kill;
    }
    return HitResult.Hit;
  }

  /** Throw him off his feet, away from a point. */
  knock(fromX: number, fromZ: number, force: number, seconds: number): void {
    if (!this.alive || this.passive) return;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    this.kbx = (dx / d) * force;
    this.kbz = (dz / d) * force;
    this.knockT = seconds;
    this.knockDur = seconds;
    this.attackT = -1;
    this.aimT = 0;
  }

  burn(seconds: number, byPlayer: boolean): void {
    if (!this.alive || this.passive) return;
    this.burnT = Math.max(this.burnT, seconds);
    this.burnByPlayer = byPlayer;
  }

  /** Send him running from a point. */
  terrify(fromX: number, fromZ: number, seconds: number): void {
    if (!this.alive || this.passive) return;
    this.terrorT = Math.max(this.terrorT, seconds);
    this.terrorX = fromX;
    this.terrorZ = fromZ;
    this.attackT = -1;
    this.aimT = 0;
  }

  bewilder(seconds: number): void {
    if (!this.alive || this.passive) return;
    this.bewilderT = Math.max(this.bewilderT, seconds);
    this.target = null;
    this.retargetT = 0;
  }

  die(game: Game, byPlayer: boolean): void {
    if (!this.alive) return;
    this.alive = false;
    this.targetable = false;
    this.deathT = 0;
    this.variant = Math.floor(Math.random() * 6);
    this.target = null;
    this.attackT = -1;
    this.aimT = 0;
    this.vx = 0;
    this.vz = 0;
    this.moving = 0;
    if (this.kind === 'rider') game.fx.puff(this.x, this.y, this.z, 8, 0.8, 2.2, 2);
    game.noteKill(this.side, byPlayer, this.x, this.y, this.z, this, null);
  }

  // --- thinking -------------------------------------------------------------

  step(dt: number, game: Game, units: Units): void {
    if (!this.alive) {
      this.deathT += dt;
      if (this.deathT > CORPSE_TIME) this.used = false;
      return;
    }
    if (this.hitT > 0) this.hitT -= dt;
    if (this.burnT > 0) {
      this.burnT -= dt;
      this.hp -= BURN_DPS * dt;
      if (Math.random() < dt * 7) game.fx.fire(this.x, this.y + 0.9, this.z, 1, 0.25, 0.8);
      if (this.hp <= 0) {
        this.die(game, this.burnByPlayer);
        return;
      }
    }
    if (this.slowT > 0) this.slowT -= dt;
    if (this.terrorT > 0) this.terrorT -= dt;
    if (this.bewilderT > 0) {
      this.bewilderT -= dt;
      if (this.bewilderT <= 0) this.target = null;
    }
    if (this.knockT > 0) {
      this.knockT -= dt;
      const f = Math.exp(-4 * dt);
      this.x += this.kbx * dt;
      this.z += this.kbz * dt;
      this.kbx *= f;
      this.kbz *= f;
      this.vx = 0;
      this.vz = 0;
      this.moving = 0;
      return;
    }
    if (this.passive) {
      this.moving = 0;
      return;
    }

    this.retargetT -= dt;
    const t = this.target;
    if (this.retargetT <= 0 || (t !== null && (!t.alive || !t.targetable))) {
      this.target = units.pickTarget(this, game);
      this.retargetT = 0.45 + Math.random() * 0.5;
    }
    if (this.cooldown > 0) this.cooldown -= dt;

    this.wx = 0;
    this.wz = 0;
    this.face = this.yaw;
    let turn = 7;
    if (this.terrorT > 0) this.flee();
    else if (this.kind === 'archer') this.archer(dt, game, units);
    else if (this.kind === 'rider') {
      this.rider(dt, game);
      turn = 0;
    } else this.melee(dt, game, units);

    const mul = this.slowT > 0 ? 0.45 : 1;
    const a = 1 - Math.exp(-8 * dt);
    this.vx += (this.wx * mul - this.vx) * a;
    this.vz += (this.wz * mul - this.vz) * a;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.moving = Math.hypot(this.vx, this.vz);
    this.phase += this.moving * dt * (this.kind === 'rider' ? 1.15 : 2.0);
    if (turn > 0) this.yaw = turnToward(this.yaw, this.face, turn * dt);
  }

  private flee(): void {
    const dx = this.x - this.terrorX;
    const dz = this.z - this.terrorZ;
    const d = Math.hypot(dx, dz) || 1;
    this.wx = (dx / d) * this.speed * 1.15;
    this.wz = (dz / d) * this.speed * 1.15;
    this.face = Math.atan2(dx, dz);
    if (this.kind === 'rider') this.yaw = this.face;
  }

  /** Nothing to fight: march to the goal, or go back to the post. */
  private idle(): void {
    let tx = this.homeX;
    let tz = this.homeZ;
    if (this.hasGoal) {
      tx = this.goalX;
      tz = this.goalZ;
    }
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.6) {
      if (this.hasGoal) {
        this.hasGoal = false;
        this.homeX = this.goalX;
        this.homeZ = this.goalZ;
      }
      this.returning = false;
      this.face = this.homeYaw;
      return;
    }
    const sp = this.speed * (this.hasGoal ? 0.85 : 0.7);
    this.wx = (dx / d) * sp;
    this.wz = (dz / d) * sp;
    this.face = Math.atan2(dx, dz);
    if (this.hasGoal) this.homeYaw = this.face;
  }

  private strike(target: Hittable, amount: number, game: Game): void {
    let dmg = amount * game.balance.enemyDamage;
    // The duels of the rank and file are slow; the astra-mazed kill quickly.
    if (target instanceof Unit) dmg = amount * (this.bewilderT > 0 ? 1.6 : 0.55);
    target.onStrike(dmg, this.x, this.z, game, false);
    game.audio.clash(this.x, this.z);
  }

  private melee(dt: number, game: Game, units: Units): void {
    const s = UNIT_STATS[this.kind];
    const T = this.target;
    if (this.attackT >= 0) {
      this.attackT += dt / s.swing;
      if (T) {
        const dx = T.x - this.x;
        const dz = T.z - this.z;
        this.face = Math.atan2(dx, dz);
        if (!this.struck && this.attackT >= 0.45) {
          this.struck = true;
          const gap = Math.hypot(dx, dz) - T.radius - this.radius;
          if (gap < s.reach + 0.55 && Math.abs(angleDelta(this.yaw, this.face)) < 1.1) this.strike(T, s.damage, game);
        }
      }
      if (this.attackT >= 1) {
        this.attackT = -1;
        this.cooldown = 0.5 + Math.random() * 0.8;
      }
      return;
    }
    if (!T || this.returning) {
      this.idle();
      return;
    }
    // Do not be drawn too far from the post.
    if (!this.hasGoal) {
      const hx = this.x - this.homeX;
      const hz = this.z - this.homeZ;
      if (hx * hx + hz * hz > 70 * 70) {
        this.returning = true;
        this.target = null;
        return;
      }
    }
    const dx = T.x - this.x;
    const dz = T.z - this.z;
    const d = Math.hypot(dx, dz) || 1;
    const gap = d - T.radius - this.radius;
    this.face = Math.atan2(dx, dz);
    if (gap > s.reach) {
      this.wx = (dx / d) * this.speed;
      this.wz = (dz / d) * this.speed;
      return;
    }
    if (this.cooldown <= 0 && Math.abs(angleDelta(this.yaw, this.face)) < 0.6) {
      if (T === game.player && units.meleeOnHero >= MAX_MELEE_ON_HERO) return;
      this.attackT = 0;
      this.struck = false;
      if (T === game.player) units.meleeOnHero++;
    }
  }

  private archer(dt: number, game: Game, units: Units): void {
    const s = UNIT_STATS.archer;
    const T = this.target;
    if (!T || this.returning) {
      this.aimT = 0;
      this.idle();
      return;
    }
    const dx = T.x - this.x;
    const dz = T.z - this.z;
    const d = Math.hypot(dx, dz) || 1;
    this.face = Math.atan2(dx, dz);
    if (d > s.reach) {
      this.aimT = 0;
      this.wx = (dx / d) * this.speed;
      this.wz = (dz / d) * this.speed;
      return;
    }
    if (d < 5.5) {
      // too close to shoot: give ground
      this.aimT = 0;
      this.wx = (-dx / d) * this.speed * 0.8;
      this.wz = (-dz / d) * this.speed * 0.8;
      return;
    }
    if (this.cooldown > 0) {
      this.aimT = 0;
      return;
    }
    if (this.aimT <= 0) {
      if (T === game.player && units.aimOnHero >= MAX_AIM_ON_HERO) return;
      this.aimDur = s.swing + Math.random() * 0.5;
      if (T === game.player) units.aimOnHero++;
    }
    this.aimT += dt;
    this.aimPitch = Math.atan2(T.y + T.height * 0.6 - (this.y + 1.4), d) + d * 0.0035;
    if (this.aimT >= this.aimDur && Math.abs(angleDelta(this.yaw, this.face)) < 0.4) {
      this.loose(T, d, game);
      this.aimT = 0;
      this.cooldown = 1.4 + Math.random() * 1.6 + (T === game.player ? 1.1 : 0);
    }
  }

  private loose(T: Hittable, d: number, game: Game): void {
    leadTarget(this.x, this.z, T.x, T.z, T.vx, T.vz, ENEMY_ARROW_SPEED, _lead);
    const err = d * (T === game.player ? game.balance.archerError : 0.03);
    const tx = _lead.x + (Math.random() * 2 - 1) * err;
    const tz = _lead.z + (Math.random() * 2 - 1) * err;
    const ty = T.y + T.height * 0.55 + (Math.random() * 2 - 1) * err * 0.5;
    const oy = this.y + 1.45 * this.scale;
    solveLaunch(this.x, oy, this.z, tx, ty, tz, ENEMY_ARROW_SPEED, GRAVITY, _dir);
    game.arrows.spawn(this.x + _dir.x * 0.6, oy + _dir.y * 0.6, this.z + _dir.z * 0.6, _dir.x, _dir.y, _dir.z, ENEMY_ARROW_SPEED, {
      // An astra-mazed archer shoots his own side.
      side: otherSide(T.side),
      byPlayer: false,
      damage: UNIT_STATS.archer.damage * (T === game.player ? game.balance.enemyDamage : 1),
      draw: 0.6,
    });
    game.audio.twang(this.x, this.z);
  }

  private rider(dt: number, game: Game): void {
    const s = UNIT_STATS.rider;
    const T = this.returning ? null : this.target;
    let goalYaw = this.yaw;
    let sp = this.speed;
    let gap = 99;
    if (T) {
      const dx = T.x - this.x;
      const dz = T.z - this.z;
      const d = Math.hypot(dx, dz) || 1;
      gap = d - T.radius - this.radius;
      const toYaw = Math.atan2(dx, dz);
      if (this.passT > 0) this.passT -= dt;
      else goalYaw = toYaw;
      if (this.attackT < 0 && gap < s.reach && this.cooldown <= 0 && Math.abs(angleDelta(this.yaw, toYaw)) < 1) {
        this.attackT = 0;
        this.struck = false;
      }
      if (gap < 1.0 && this.passT <= 0) this.passT = 1.5; // ride on through, then wheel
    } else {
      const tx = this.hasGoal ? this.goalX : this.homeX;
      const tz = this.hasGoal ? this.goalZ : this.homeZ;
      const dx = tx - this.x;
      const dz = tz - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 3) {
        if (this.hasGoal) {
          this.hasGoal = false;
          this.homeX = this.goalX;
          this.homeZ = this.goalZ;
        }
        this.returning = false;
        sp = 0;
      } else {
        goalYaw = Math.atan2(dx, dz);
        sp = this.speed * 0.6;
      }
    }
    if (this.attackT >= 0) {
      this.attackT += dt / s.swing;
      if (!this.struck && this.attackT >= 0.4) {
        this.struck = true;
        if (T && gap < s.reach + 0.6) this.strike(T, s.damage, game);
      }
      if (this.attackT >= 1) {
        this.attackT = -1;
        this.cooldown = 1.6;
      }
    }
    this.yaw = turnToward(this.yaw, goalYaw, 2.1 * dt);
    this.wx = Math.sin(this.yaw) * sp;
    this.wz = Math.cos(this.yaw) * sp;
  }
}

const _mats = makeMatrices();

export class Units {
  readonly list: Unit[] = [];
  /** Living soldiers of each side. */
  readonly alive: [number, number] = [0, 0];
  /** Foot soldiers swinging at the hero, and archers drawing on him, this frame. */
  meleeOnHero = 0;
  aimOnHero = 0;
  private readonly scratch = new Pose();
  private frame = 0;

  constructor(private readonly cap: number) {
    for (let i = 0; i < cap + 48; i++) this.list.push(new Unit());
  }

  get capacity(): number {
    return this.cap;
  }

  spawn(o: SpawnOpts): Unit | null {
    if (this.alive[0] + this.alive[1] >= this.cap) return null;
    let slot: Unit | null = null;
    let oldest: Unit | null = null;
    for (const u of this.list) {
      if (!u.used) {
        slot = u;
        break;
      }
      if (!u.alive && (!oldest || u.deathT > oldest.deathT)) oldest = u;
    }
    slot ??= oldest;
    if (!slot) return null;
    slot.init(o);
    this.alive[o.side]++;
    return slot;
  }

  clear(): void {
    for (const u of this.list) {
      u.used = false;
      u.alive = false;
    }
    this.alive[0] = 0;
    this.alive[1] = 0;
  }

  /** Living soldiers of a side, optionally of one squad. */
  count(side: Side, squad = -1): number {
    if (squad < 0) return this.alive[side];
    let n = 0;
    for (const u of this.list) if (u.alive && u.side === side && u.squad === squad && !u.passive) n++;
    return n;
  }

  /** Call `fn` for every living soldier of `side` (or of both, with null) within `r` of a point. */
  inRadius(x: number, z: number, r: number, side: Side | null, fn: (u: Unit, dist: number) => void): void {
    const r2 = r * r;
    for (const u of this.list) {
      if (!u.alive || u.passive || (side !== null && u.side !== side)) continue;
      const dx = u.x - x;
      const dz = u.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= r2) fn(u, Math.sqrt(d2));
    }
  }

  pickTarget(u: Unit, game: Game): Hittable | null {
    let best: Hittable | null = null;
    if (u.bewilderT > 0) {
      // mazed by the Tvashtra: he takes whoever is nearest for the enemy
      let bd = 18 * 18;
      for (const v of this.list) {
        if (!v.alive || v === u || v.passive) continue;
        const dx = v.x - u.x;
        const dz = v.z - u.z;
        const d2 = (dx * dx + dz * dz) * (v.side === u.side ? 0.5 : 1);
        if (d2 < bd) {
          bd = d2;
          best = v;
        }
      }
      return best;
    }
    let bd = u.aggro * u.aggro;
    for (const v of this.list) {
      if (!v.alive || v.side === u.side || !v.targetable) continue;
      const dx = v.x - u.x;
      const dz = v.z - u.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bd) {
        bd = d2;
        best = v;
      }
    }
    for (const c of game.actors) {
      if (!c.alive || c.side === u.side || !c.targetable) continue;
      const d = Math.max(0, Math.hypot(c.x - u.x, c.z - u.z) - c.radius);
      if (d * d < bd) {
        bd = d * d;
        best = c;
      }
    }
    if (u.side === Side.Kaurava) {
      const p = game.player;
      if (p.alive && p.targetable) {
        const dx = p.x - u.x;
        const dz = p.z - u.z;
        // the hero draws the eye
        const d2 = (dx * dx + dz * dz) * 0.55;
        if (d2 < bd) best = p;
      }
    }
    return best;
  }

  update(dt: number, game: Game): void {
    this.frame++;
    const list = this.list;
    const p = game.player;
    // who is already on the hero
    let melee = 0;
    let aim = 0;
    for (const u of list) {
      if (!u.alive || u.target !== p) continue;
      if (u.kind === 'archer') {
        if (u.aimT > 0) aim++;
      } else if (u.attackT >= 0) melee++;
    }
    this.meleeOnHero = melee;
    this.aimOnHero = aim;

    for (const u of list) if (u.used) u.step(dt, game, this);

    // keep them from standing inside one another, the hero, or anything heavy
    const n = list.length;
    this.alive[0] = 0;
    this.alive[1] = 0;
    const heroSolid = p.alive && !p.mounted;
    for (let i = 0; i < n; i++) {
      const a = list[i]!;
      if (!a.alive) continue;
      this.alive[a.side]++;
      if (a.passive) continue;
      for (let j = i + 1; j < n; j++) {
        const b = list[j]!;
        if (!b.alive || b.passive) continue;
        const dx = b.x - a.x;
        if (dx > 1.8 || dx < -1.8) continue;
        const dz = b.z - a.z;
        if (dz > 1.8 || dz < -1.8) continue;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-4) {
          a.x -= 0.05;
          b.x += 0.05;
          continue;
        }
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push;
        a.z -= dz * push;
        b.x += dx * push;
        b.z += dz * push;
      }
      if (heroSolid) {
        const dx = a.x - p.x;
        const dz = a.z - p.z;
        const min = a.radius + p.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          a.x = p.x + (dx / d) * min;
          a.z = p.z + (dz / d) * min;
        }
      }
      for (const c of game.actors) {
        if (!c.solid || !c.alive) continue;
        const dx = a.x - c.x;
        const dz = a.z - c.z;
        const min = a.radius + c.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          a.x = c.x + (dx / d) * min;
          a.z = c.z + (dz / d) * min;
        }
      }
      if ((this.frame + i) & 1) game.field.resolve(a, a.radius);
      a.x = clamp(a.x, FIELD.minX + 1, FIELD.maxX - 1);
      a.z = clamp(a.z, FIELD.minZ + 1, FIELD.maxZ - 1);
      a.y = heightAt(a.x, a.z);
    }
  }

  render(game: Game): void {
    const s = this.scratch;
    const t = game.time;
    const k = 1 - Math.exp(-22 * game.renderDt);
    const cam = game.camera.position;
    const run = clip('sprint');
    const slash = clip('slash');
    for (const u of this.list) {
      if (!u.used) continue;
      const cdx = u.x - cam.x;
      const cdz = u.z - cam.z;
      if (cdx * cdx + cdz * cdz > 300 * 300) continue;
      s.reset();
      let gear = u.gear;
      let rootY = u.y;
      const rider = u.kind === 'rider';
      const carry: Carry = u.kind === 'archer' ? 'bow' : u.kind === 'sword' ? 'sword' : 'spear';
      if (!u.alive) {
        poseFall(s, clamp01(u.deathT / 0.65), u.variant);
        if (rider) rootY += HORSE_SEAT * (1 - clamp01(u.deathT / 0.3));
        if (u.deathT > CORPSE_TIME - 1.2) rootY -= (u.deathT - (CORPSE_TIME - 1.2)) * 0.45;
      } else if (u.knockT > 0) {
        poseKnocked(s, 1 - u.knockT / u.knockDur);
      } else if (u.terrorT > 0 && !rider) {
        poseFlee(s, u.phase);
      } else if (rider) {
        poseRide(s, u.phase, clamp01(u.moving / 9.6));
        rootY += HORSE_SEAT;
        if (u.attackT >= 0) {
          const out = Math.sin(Math.PI * clamp01(u.attackT));
          s.rFlex = 0.5 + 0.9 * out;
          s.rElbow = 1.2 - 1.0 * out;
          s.lean += 0.15 * out;
        }
        if (u.moving > 4) gear |= GEAR.Levelled;
      } else if (u.attackT >= 0) {
        if (u.kind === 'sword') poseSlash(s, u.attackT);
        else {
          poseThrust(s, u.attackT);
          gear |= GEAR.Levelled;
        }
      } else if (u.kind === 'archer' && u.aimT > 0) {
        poseAimBow(s, clamp01(u.aimT / 0.9), u.aimPitch);
        gear |= GEAR.Aiming;
      } else if (u.moving > 0.6) {
        poseRun(s, u.phase, clamp01((u.moving - 1.5) / 3.5), carry);
      } else if (u.target) {
        poseGuard(s, t + u.seed, carry);
      } else {
        poseIdle(s, t + u.seed, carry);
      }
      if (u.alive) {
        if (u.bewilderT > 0 && u.attackT < 0) {
          s.headYaw += 0.5 * Math.sin(t * 3.1 + u.seed);
          s.roll += 0.08 * Math.sin(t * 2.3 + u.seed);
        }
        if (u.hitT > 0) {
          const h = u.hitT / 0.3;
          s.lean -= 0.24 * h;
          s.torsoPitch -= 0.2 * h;
          s.headPitch -= 0.25 * h;
        }
      }
      u.pose.blend(s, k);
      solveSkeleton(u.pose, u.x, rootY, u.z, u.yaw, u.scale, _mats);
      const near = cdx * cdx + cdz * cdz < TROOP_CLIP_RANGE * TROOP_CLIP_RANGE;
      // near the eye, a swordsman's cut is the captured one, the blow landing when the game says it lands
      if (slash && near && u.kind === 'sword' && !rider && u.alive && u.attackT >= 0 && u.knockT <= 0) {
        const a = clamp01(u.attackT);
        const w = Math.min(1, a / 0.1, (1 - a) / 0.15);
        applyClip(_mats, handsFollowForearms(sampleClip(slash, slashTime(a), _clipPose)), _clipMask.fill(w), u.x, rootY, u.z, u.yaw, u.scale);
      }
      // near the eye, a foot soldier on the run takes the captured runner's legs; his arms keep their weapon
      if (run && !rider && u.alive && u.moving > 0.6 && u.knockT <= 0 && u.terrorT <= 0 && u.attackT < 0 && u.aimT <= 0) {
        if (near) {
          lowerBody(clamp01((u.moving - 0.6) / 1.4), 0, _clipMask);
          applyClip(_mats, sampleCycle(run, u.phase / (2 * Math.PI), _clipPose), _clipMask, u.x, rootY, u.z, u.yaw, u.scale);
        }
      }
      game.soldiers.add(_mats, u.tint, u.skin, gear, u.yaw, u.scale);
      if (u.alive || u.deathT < CORPSE_TIME - 1.2) game.blobs.add(u.x, u.y, u.z, u.alive ? 0.55 : 0.8);
      if (rider && u.alive) {
        game.horses.add(u.x, u.y, u.z, u.yaw, u.phase, clamp01(u.moving / 9.6), u.horse, 1, 0, u.seed);
        game.blobs.add(u.x, u.y, u.z, 0.95, 1.7, u.yaw);
      }
    }
  }
}
