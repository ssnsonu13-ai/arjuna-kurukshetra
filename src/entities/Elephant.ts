/**
 * War elephants: slow to turn, terrible in the charge, and weakest at the
 * frontal globes of the head. Bhagadatta's Supratika is one of these with a
 * named rider in the howdah.
 */
import { Vector3 } from 'three';
import { poseAimBow, poseChariotStand, poseRide } from '../art/anim';
import {
  ELEPHANT_HEIGHT,
  ELEPHANT_RADIUS,
  ELEPHANT_RIDER,
  animateElephant,
  buildElephant,
  type ElephantModel,
} from '../art/elephant';
import type { Look } from '../art/figures';
import { PAL } from '../art/palette';
import { Bow, HeroRig, solveArcher } from '../art/rig';
import { Pose, makeMatrices, solveSkeleton } from '../art/skeleton';
import { GEAR, SKINS, TINTS, type Tint, type TintId } from '../art/soldiers';
import { WARBOW } from '../art/weapons';
import { GRAVITY, leadTarget, solveLaunch } from '../combat/ballistics';
import type { Game } from '../core/Game';
import { angleDelta, clamp, clamp01, damp, easeInOut, turnToward } from '../core/math';
import { FIELD, heightAt } from '../world/terrain';
import { HitResult, Side, otherSide, type Actor, type ArrowHit, type Hittable } from './types';
import { disposeTree, pickFoe } from './util';

export interface ElephantOpts {
  side: Side;
  x: number;
  z: number;
  yaw: number;
  hp?: number;
  cloth?: number;
  trim?: number;
  /** A named warrior in the howdah; otherwise a soldier with a bow. */
  rider?: Look;
  tint?: TintId;
}

const ARROW_SPEED = 48;
const _mats = makeMatrices();
const _pose = new Pose();
const _v = new Vector3();
const _aim = { x: 0, y: 0, z: 1 };
const _lead = { x: 0, z: 0 };

export class Elephant implements Actor {
  readonly side: Side;
  alive = true;
  targetable = true;
  solid = true;
  x: number;
  y: number;
  z: number;
  vx = 0;
  vz = 0;
  yaw: number;
  radius = ELEPHANT_RADIUS;
  /** Tall enough to take in the warrior standing in the howdah. */
  height = ELEPHANT_HEIGHT + 1.75;
  hp: number;
  maxHp: number;

  speed = 0;
  walk = 3.4;
  charge = 8.2;
  invulnerable = false;
  mortal = true;
  /** Not to be maddened by fire or noise (Supratika). */
  steadfast = false;
  onDefeat: (() => void) | null = null;
  /** Stands where it is put and does nothing (story scenes). */
  idle = false;
  target: Hittable | null = null;
  fireInterval = 2.6;
  arrowDamage = 9;
  holdFire = false;
  aimDraw = 0;
  /** Pose override for the named rider. */
  riderPose: ((p: Pose, t: number) => void) | null = null;

  readonly model: ElephantModel;
  readonly riderRig: HeroRig | null = null;
  readonly riderBow: Bow | null = null;
  private readonly tint: Tint;
  private readonly skinA = SKINS[Math.floor(Math.random() * SKINS.length)]!;
  private readonly skinB = SKINS[Math.floor(Math.random() * SKINS.length)]!;
  private readonly aimDir = new Vector3(0, 0, 1);
  private phase = Math.random() * 6;
  private rage = 0;
  private retargetT = 0;
  private fireT = 2;
  private restT = 0;
  private trampleT = 0;
  private panicT = 0;
  private panicX = 0;
  private panicZ = 0;
  private fallT = 0;
  private fallSide = 1;
  private aimK = 0;
  private trumpetT = 2 + Math.random() * 4;

  constructor(game: Game, o: ElephantOpts) {
    this.side = o.side;
    this.x = o.x;
    this.z = o.z;
    this.y = heightAt(o.x, o.z);
    this.yaw = o.yaw;
    this.maxHp = o.hp ?? 420;
    this.hp = this.maxHp;
    const tintId = o.tint ?? (o.side === Side.Pandava ? 'pandava' : 'kaurava');
    this.tint = TINTS[tintId];
    const shadows = game.spec.shadows;
    this.model = buildElephant(o.cloth ?? (o.side === Side.Pandava ? PAL.saffronDeep : PAL.crimson), o.trim ?? PAL.gold, shadows);
    this.model.group.rotation.order = 'YXZ';
    game.scene.add(this.model.group);
    if (o.rider) {
      this.riderRig = new HeroRig(o.rider, 1.05, shadows);
      this.riderBow = new Bow(WARBOW, shadows);
      game.scene.add(this.riderRig.group, this.riderBow.group);
    }
    this.place();
  }

  local(lx: number, ly: number, lz: number, out: Vector3): Vector3 {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    return out.set(this.x + c * lx + s * lz, this.y + ly, this.z - s * lx + c * lz);
  }

  /** Fire and noise madden an elephant: it bolts, trampling friend and foe. */
  panic(fromX: number, fromZ: number, seconds: number): void {
    if (!this.alive || this.invulnerable || this.steadfast) return;
    this.panicT = Math.max(this.panicT, seconds);
    this.panicX = fromX;
    this.panicZ = fromZ;
  }

  update(dt: number, game: Game): void {
    if (!this.alive) {
      this.fallT += dt;
      this.place();
      return;
    }
    let want = 0;
    let goalYaw = this.yaw;
    let charging = false;
    if (this.idle) {
      this.aimDraw = 0;
    } else if (this.panicT > 0) {
      this.panicT -= dt;
      goalYaw = Math.atan2(this.x - this.panicX, this.z - this.panicZ);
      want = this.charge;
      charging = true;
      this.aimDraw = 0;
    } else {
      this.retargetT -= dt;
      const t = this.target;
      if (this.retargetT <= 0 || (t !== null && (!t.alive || !t.targetable))) {
        this.target = pickFoe(game, this.side, this.x, this.z, 200);
        this.retargetT = 1.2;
      }
      const T = this.target;
      if (T) {
        const dx = T.x - this.x;
        const dz = T.z - this.z;
        const d = Math.hypot(dx, dz);
        goalYaw = Math.atan2(dx, dz);
        const off = Math.abs(angleDelta(this.yaw, goalYaw));
        if (this.restT > 0) {
          this.restT -= dt;
          want = 1.2;
        } else if (off > 1.1) want = 1.4;
        else if (d < 26) {
          want = this.charge;
          charging = true;
          if (d < this.radius + T.radius + 0.6) this.restT = 1.6; // through him; gather for the next rush
        } else want = this.walk;
        this.shoot(dt, T, d, game);
      } else this.aimDraw = 0;
    }

    this.rage = damp(this.rage, charging ? 1 : 0, 3, dt);
    this.speed = damp(this.speed, want, want > this.speed ? 1.3 : 2.2, dt);
    this.yaw = turnToward(this.yaw, goalYaw, (charging ? 0.75 : 1.0) * dt);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.vx = fx * this.speed;
    this.vz = fz * this.speed;
    this.x = clamp(this.x + this.vx * dt, FIELD.minX + 5, FIELD.maxX - 5);
    this.z = clamp(this.z + this.vz * dt, FIELD.minZ + 5, FIELD.maxZ - 5);
    game.field.resolve(this, 1.4);
    this.y = heightAt(this.x, this.z);
    this.phase += this.speed * dt * 1.15;
    if (this.speed > 2 && Math.random() < dt * this.speed) {
      this.local(Math.random() < 0.5 ? 0.6 : -0.6, 0, -1, _v);
      game.fx.trail(_v.x, this.y, _v.z, 2.2);
    }

    // trample whatever is under the forefeet
    if (this.speed > 2.5) {
      const hx = this.x + fx * 2.1;
      const hz = this.z + fz * 2.1;
      const foes = this.panicT > 0 ? null : otherSide(this.side);
      game.units.inRadius(hx, hz, 2.3, foes, (u) => {
        if (u.knockT > 0) return;
        u.onStrike(34, this.x, this.z, game, false);
        u.knock(this.x, this.z, 7, 2);
      });
      this.trampleT -= dt;
      const p = game.player;
      if ((this.side === Side.Kaurava || this.panicT > 0) && this.trampleT <= 0 && p.alive) {
        const car = game.car;
        if (!p.mounted) {
          if (Math.hypot(p.x - hx, p.z - hz) < 2.3) {
            this.trampleT = 1.5;
            p.onStrike(30 * game.balance.enemyDamage, this.x, this.z, game, false);
            p.shove(this.x, this.z, 9);
            game.shake(0.4, this.x, this.z);
          }
        } else if (car && Math.hypot(car.x - hx, car.z - hz) < 3.3) {
          // the beast rams the car: the team is checked and the warrior shaken
          this.trampleT = 2.4;
          this.restT = 1.6;
          p.onStrike(17 * game.balance.enemyDamage, this.x, this.z, game, false);
          car.speed *= 0.35;
          game.audio.crash(car.x, car.z);
          game.fx.puff(car.x, car.y, car.z, 10, 1.2, 3, 2);
          game.shake(0.5, car.x, car.z);
        }
      }
    }
    this.trumpetT -= dt;
    if (this.trumpetT <= 0) {
      this.trumpetT = charging ? 4 + Math.random() * 3 : 9 + Math.random() * 8;
      game.audio.trumpet(this.x, this.z);
    }
    this.place();
  }

  private shoot(dt: number, T: Hittable, d: number, game: Game): void {
    if (this.holdFire || d > 55) {
      this.aimDraw = 0;
      return;
    }
    this.fireT -= dt;
    this.aimDraw = clamp01(1 - this.fireT / 0.9);
    this.local(0, ELEPHANT_RIDER.y + 1.5, ELEPHANT_RIDER.z, _v);
    leadTarget(_v.x, _v.z, T.x, T.z, T.vx, T.vz, ARROW_SPEED, _lead);
    solveLaunch(_v.x, _v.y, _v.z, _lead.x, T.y + T.height * 0.55, _lead.z, ARROW_SPEED, GRAVITY, _aim);
    this.aimDir.set(_aim.x, _aim.y, _aim.z);
    if (this.fireT > 0) return;
    this.fireT = this.fireInterval * (0.8 + Math.random() * 0.4);
    const err = d * (T === game.player ? game.balance.archerError : 0.03);
    solveLaunch(
      _v.x,
      _v.y,
      _v.z,
      _lead.x + (Math.random() * 2 - 1) * err,
      T.y + T.height * 0.55,
      _lead.z + (Math.random() * 2 - 1) * err,
      ARROW_SPEED,
      GRAVITY,
      _aim,
    );
    game.arrows.spawn(_v.x + _aim.x, _v.y + _aim.y, _v.z + _aim.z, _aim.x, _aim.y, _aim.z, ARROW_SPEED, {
      side: this.side,
      byPlayer: false,
      damage: this.arrowDamage * (T === game.player ? game.balance.enemyDamage : 1),
      draw: 0.8,
    });
    game.audio.twang(_v.x, _v.z, 1);
  }

  onArrow(hit: ArrowHit, game: Game): HitResult {
    if (!this.alive) return HitResult.None;
    if (this.invulnerable) return HitResult.Blocked;
    // Where did it land, in the beast's own frame?
    const dx = hit.x - this.x;
    const dz = hit.z - this.z;
    const ahead = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw);
    const up = hit.y - this.y;
    let dmg = hit.damage * 0.7;
    let crit = false;
    if (ahead > 0.9 && up > 1.9 && up < 4.0) {
      dmg = hit.damage * 2.2; // the frontal globes
      crit = true;
    } else if (up > ELEPHANT_HEIGHT + 0.2) {
      dmg = hit.damage * 1.2; // the warrior in the howdah
    }
    return this.hurt(dmg, game, hit.byPlayer, crit);
  }

  onStrike(amount: number, _fromX: number, _fromZ: number, game: Game, byPlayer: boolean): HitResult {
    if (!this.alive) return HitResult.None;
    if (this.invulnerable) return HitResult.Blocked;
    return this.hurt(amount * 0.6, game, byPlayer, false);
  }

  private hurt(amount: number, game: Game, byPlayer: boolean, crit: boolean): HitResult {
    this.hp -= amount;
    if (this.hp <= 0) {
      if (!this.mortal) {
        this.hp = 1;
        this.invulnerable = true;
        const cb = this.onDefeat;
        this.onDefeat = null;
        cb?.();
        return HitResult.Critical;
      }
      this.fell(game, byPlayer);
      return HitResult.Kill;
    }
    return crit ? HitResult.Critical : HitResult.Hit;
  }

  /** Bring the beast down. */
  fell(game: Game, byPlayer: boolean): void {
    if (!this.alive) return;
    this.alive = false;
    this.targetable = false;
    this.solid = false;
    this.hp = 0;
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.fallT = 0;
    this.fallSide = Math.random() < 0.5 ? 1 : -1;
    game.audio.trumpet(this.x, this.z);
    game.audio.crash(this.x, this.z);
    game.fx.puff(this.x, this.y, this.z, 30, 2.2, 4.5, 3);
    game.shake(0.5, this.x, this.z);
    game.noteKill(this.side, byPlayer, this.x, this.y, this.z, null, this);
  }

  private place(): void {
    const g = this.model.group;
    const k = this.alive ? 0 : easeInOut(clamp01(this.fallT / 1.3));
    g.position.set(this.x, this.y - 0.35 * k, this.z);
    g.rotation.set(0, this.yaw, this.fallSide * 1.45 * k);
  }

  render(game: Game): void {
    const t = game.time;
    const kdt = game.renderDt;
    animateElephant(this.model, this.phase, this.alive ? clamp01(this.speed / this.charge) : 0, t, this.alive ? this.rage : 0);
    game.blobs.add(this.x, this.y, this.z, 2.3, 1.5, this.yaw);
    if (!this.alive) {
      if (this.riderRig) this.riderRig.visible = false;
      if (this.riderBow) this.riderBow.visible = false;
      return;
    }
    const T = this.target;
    const aiming = T !== null && this.aimDraw > 0.02;
    this.aimK = damp(this.aimK, aiming ? 1 : 0, 9, kdt);
    const aimYaw = T ? Math.atan2(T.x - this.x, T.z - this.z) : this.yaw;
    this.local(ELEPHANT_RIDER.x, ELEPHANT_RIDER.y, ELEPHANT_RIDER.z, _v);
    if (this.riderRig && this.riderBow) {
      const rig = this.riderRig;
      rig.setPosition(_v.x, _v.y, _v.z, this.aimK > 0.05 ? aimYaw : this.yaw);
      const s = rig.scratch.reset();
      if (this.riderPose) this.riderPose(s, t);
      else poseChariotStand(s, t, clamp01(this.speed / 6));
      rig.pose.copy(s);
      solveArcher(rig, this.riderBow, this.aimDir, this.aimDraw, this.riderPose ? 0 : this.aimK);
    } else {
      _pose.reset();
      let gear = GEAR.Bow | GEAR.Helm;
      let yaw = this.yaw;
      if (aiming) {
        yaw = aimYaw;
        poseAimBow(_pose, this.aimDraw, Math.asin(clamp(this.aimDir.y, -1, 1)));
        gear |= GEAR.Aiming;
      } else {
        poseChariotStand(_pose, t, clamp01(this.speed / 6));
        _pose.lFlex = 0.35;
        _pose.lElbow = 0.7;
      }
      solveSkeleton(_pose, _v.x, _v.y, _v.z, yaw, 1, _mats);
      game.soldiers.add(_mats, this.tint, this.skinA, gear, yaw, 1);
    }
    // the mahout astride the neck
    this.local(0, 2.42, 1.2, _v);
    _pose.reset();
    poseRide(_pose, this.phase, clamp01(this.speed / this.charge));
    solveSkeleton(_pose, _v.x, _v.y, _v.z, this.yaw, 0.96, _mats);
    game.soldiers.add(_mats, this.tint, this.skinB, GEAR.Helm, this.yaw, 0.96);
  }

  dispose(game: Game): void {
    game.scene.remove(this.model.group);
    disposeTree(this.model.group);
    if (this.riderRig) {
      game.scene.remove(this.riderRig.group);
      disposeTree(this.riderRig.group);
    }
    if (this.riderBow) {
      game.scene.remove(this.riderBow.group);
      disposeTree(this.riderBow.group);
    }
  }
}
