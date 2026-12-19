/**
 * The war chariot. One class serves Arjuna's own car (driven by Krishna at the
 * player's direction), the chariot-warriors of both hosts, and the great
 * bowmen who are fought as bosses.
 */
import { Vector3, type Color } from 'three';
import { poseAimBow, poseChariotStand, poseDrive, poseFall } from '../art/anim';
import {
  DRIVER_SEAT,
  FLOOR_Y,
  TEAM_Z,
  WARRIOR_STAND,
  WHEEL_RADIUS,
  buildChariot,
  waveFlag,
  type ChariotModel,
  type ChariotStyle,
} from '../art/chariot';
import { LOOK_KRISHNA, type Look } from '../art/figures';
import { ClipPose, clip, sampleMovement } from '../art/clips';
import { DARK_HORSES } from '../art/horse';
import { Bow, HeroRig, solveArcher } from '../art/rig';
import { Pose, makeMatrices, solveSkeleton } from '../art/skeleton';
import { GEAR, SKINS, TINTS, type Tint, type TintId } from '../art/soldiers';
import { WARBOW, type BowStyle } from '../art/weapons';
import { GRAVITY, leadTarget, solveLaunch } from '../combat/ballistics';
import type { Game } from '../core/Game';
import { angleDelta, clamp, clamp01, damp, dampAngle, wrapAngle } from '../core/math';
import { FIELD, heightAt } from '../world/terrain';
import { HitResult, Side, otherSide, type Actor, type ArrowHit, type Hittable } from './types';

/** Which parts take the talking clip's movement: all above the hips. */
const TALK_MASK = [0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1];
import { disposeTree, pickFoe } from './util';

export interface ChariotOpts {
  style: ChariotStyle;
  side: Side;
  x: number;
  z: number;
  yaw: number;
  hp?: number;
  /** Colour of the team; a random dark coat if omitted. */
  horse?: Color;
  /** The charioteer: a named figure, or one of the rank and file. */
  driver?: Look | 'soldier';
  /** The warrior in the car: a named figure, a soldier, or nobody (Arjuna's own car). */
  warrior?: Look | 'soldier' | 'none';
  bow?: BowStyle;
  tint?: TintId;
  /** Arjuna's car: steered by the player, never destroyed. */
  playerCar?: boolean;
}

const ARROW_SPEED = 52;

const _mats = makeMatrices();
const _pose = new Pose();
const _v = new Vector3();
const _aim = { x: 0, y: 0, z: 1 };
const _lead = { x: 0, z: 0 };

export class Chariot implements Actor {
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
  radius = 1.7;
  height = 2.9;
  hp: number;
  maxHp: number;

  /** Signed ground speed, m/s. */
  speed = 0;
  /** Speed the driver is asking for. */
  throttle = 0;
  /** -1 (right) .. 1 (left). */
  steer = 0;
  cruise = 10;
  /** How much of their speed the horses can give when the player drives, 0..1 (spent horses give less). */
  pace = 1;
  /** How much harder a blow lands on the warrior than the car's speed would let it (1: as usual). */
  exposed = 1;
  readonly playerCar: boolean;

  /** Arrows glance off (a boss between phases). */
  invulnerable = false;
  /** When false the car cannot be destroyed: at zero `onDefeat` fires instead. */
  mortal = true;
  onDefeat: (() => void) | null = null;

  // --- the warrior's shooting ---
  /** 'skirmish' circles its foe and shoots; 'none' stands where it is put. */
  brain: 'skirmish' | 'none' = 'none';
  target: Hittable | null = null;
  /** If set, the only thing this car will ever shoot at. */
  fixedTarget: Hittable | null = null;
  /** If set, the car circles this instead of its target. */
  focus: Hittable | null = null;
  orbit = 26;
  orbitDir = 1;
  range = 58;
  fireInterval = 2.8;
  volley = 1;
  arrowDamage = 9;
  /** Aiming error as a fraction of the distance. */
  spread = 0.03;
  holdFire = false;
  /** 0..1 how far the warrior has drawn. */
  aimDraw = 0;
  private fireT = 2;
  private retargetT = 0;
  private aimK = 0;
  private readonly aimDir = new Vector3(0, 0, 1);

  // --- scripted driving ---
  private autoX = 0;
  private autoZ = 0;
  private autoSpeed = 0;
  private autoOn = false;

  /** Pose overrides for story scenes. */
  driverPose: ((p: Pose, t: number) => void) | null = null;
  /** Krishna drives: he gestures as he speaks */
  private krishna = false;
  private talkK = 0;
  private readonly talkPose = new ClipPose();
  warriorPose: ((p: Pose, t: number) => void) | null = null;
  /** Metres the car has sunk into the earth, and its list to one side. */
  sink = 0;
  tilt = 0;
  /** The team has been cut loose or is being rested. */
  unyoked = false;
  /** Story scenes: stand the warrior on the ground beside the car (car-space x and z, and a turn from the car's heading). */
  warriorSpot: { x: number; z: number; yaw: number } | null = null;
  /** How the warrior lies when he is thrown from the wreck: 0 on his back, 1 on his face. */
  fallVariant = 1;
  /** Metres the fallen warrior is held above the earth (Bhishma on his bed of arrows). */
  fallLift = 0;
  /** Which way the fallen warrior is turned; by default it follows the wreck. He lies with his head away from it. */
  fallYaw: number | null = null;

  readonly model: ChariotModel;
  readonly driverRig: HeroRig | null = null;
  readonly warriorRig: HeroRig | null = null;
  readonly warriorBow: Bow | null = null;
  private readonly soldierDriver: boolean;
  private readonly soldierWarrior: boolean;
  private readonly tint: Tint;
  private readonly horse: Color;
  private readonly crewSkin: Color;
  private phase = Math.random() * 6;
  /** Fixed for this car, so that each of its horses moves its head in its own time. */
  private readonly seed = Math.random() * 20;
  /** -1..1: how hard the car is turning and which way (positive to the left), eased, for the crew to lean into. */
  turnLean = 0;
  private trampleT = 0;
  private wreckT = 0;

  constructor(game: Game, o: ChariotOpts) {
    this.side = o.side;
    this.x = o.x;
    this.z = o.z;
    this.y = heightAt(o.x, o.z);
    this.yaw = o.yaw;
    this.maxHp = o.hp ?? 140;
    this.hp = this.maxHp;
    this.playerCar = o.playerCar ?? false;
    this.tint = TINTS[o.tint ?? (o.side === Side.Pandava ? 'pandava' : 'kaurava')];
    this.horse = o.horse ?? DARK_HORSES[Math.floor(Math.random() * DARK_HORSES.length)]!;
    this.crewSkin = SKINS[Math.floor(Math.random() * SKINS.length)]!;
    const shadows = game.spec.shadows;
    this.model = buildChariot(o.style, shadows);
    this.model.group.rotation.order = 'YXZ';
    game.scene.add(this.model.group);

    const driver = o.driver ?? 'soldier';
    this.soldierDriver = driver === 'soldier';
    if (driver !== 'soldier') {
      this.krishna = driver === LOOK_KRISHNA;
      this.driverRig = new HeroRig(driver, 1.04, shadows);
      game.scene.add(this.driverRig.group);
    }
    const warrior = o.warrior ?? 'soldier';
    this.soldierWarrior = warrior === 'soldier';
    if (warrior !== 'soldier' && warrior !== 'none') {
      this.warriorRig = new HeroRig(warrior, 1.06, shadows);
      this.warriorBow = new Bow(o.bow ?? WARBOW, shadows);
      game.scene.add(this.warriorRig.group, this.warriorBow.group);
    }
    if (this.playerCar) {
      this.targetable = false;
      this.radius = 1.6;
    }
    this.place();
  }

  /** A point given in the car's own frame (+Z forward, +X left), in the world. */
  local(lx: number, ly: number, lz: number, out: Vector3): Vector3 {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    return out.set(this.x + c * lx + s * lz, this.y + ly, this.z - s * lx + c * lz);
  }

  /** Where the warrior lies once he has been thrown from the wreck: clear of the leaning car. */
  fallSpot(out: Vector3): Vector3 {
    return this.local(this.tilt > 0 ? -3.7 : 3.7, 0, -1.0, out);
  }

  /** Have the charioteer drive to a point and stop there. */
  driveTo(x: number, z: number, speed: number): void {
    this.autoX = x;
    this.autoZ = z;
    this.autoSpeed = speed;
    this.autoOn = true;
  }

  stopDriving(): void {
    this.autoOn = false;
    this.throttle = 0;
    this.steer = 0;
  }

  get driving(): boolean {
    return this.autoOn;
  }

  /** Put the car somewhere at once, at rest. */
  teleport(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.speed = 0;
    this.throttle = 0;
    this.steer = 0;
    this.autoOn = false;
    this.y = heightAt(x, z) - this.sink;
    this.place();
  }

  private steerToward(gx: number, gz: number, speed: number): number {
    const dx = gx - this.x;
    const dz = gz - this.z;
    const d = angleDelta(this.yaw, Math.atan2(dx, dz));
    this.steer = clamp(d * 1.7, -1, 1);
    this.throttle = speed * (Math.abs(d) > 1.2 ? 0.5 : 1);
    return Math.hypot(dx, dz);
  }

  update(dt: number, game: Game): void {
    if (!this.alive) {
      this.wreckT += dt;
      return;
    }
    if (this.autoOn) {
      const d = this.steerToward(this.autoX, this.autoZ, this.autoSpeed);
      if (d < 7) this.throttle = Math.min(this.throttle, Math.max(1.5, d * 1.4));
      if (d < 2.2) this.stopDriving();
    } else if (this.playerCar) {
      this.playerDrive(game);
    } else if (this.brain === 'skirmish') {
      this.skirmish(dt, game);
    } else {
      this.throttle = 0;
      this.steer = 0;
    }
    if (this.unyoked) this.throttle = 0;

    this.speed = damp(this.speed, this.throttle, this.throttle > this.speed ? 1.5 : 2.6, dt);
    if (Math.abs(this.speed) < 0.03 && this.throttle === 0) this.speed = 0;
    const grip = 0.45 + 0.95 * clamp01(Math.abs(this.speed) / 6);
    this.yaw = wrapAngle(this.yaw + clamp(this.steer, -1, 1) * grip * (this.speed < -0.2 ? -1 : 1) * dt);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.vx = fx * this.speed;
    this.vz = fz * this.speed;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const cx = clamp(this.x, FIELD.minX + 5, FIELD.maxX - 5);
    const cz = clamp(this.z, FIELD.minZ + 5, FIELD.maxZ - 5);
    if (cx !== this.x || cz !== this.z) {
      this.x = cx;
      this.z = cz;
      this.speed *= Math.exp(-3 * dt);
    }
    if (game.field.resolve(this, 1.5)) this.speed *= Math.exp(-2.5 * dt);
    this.y = heightAt(this.x, this.z) - this.sink;
    this.phase += this.speed * dt * 1.2;
    this.turnLean = damp(this.turnLean, clamp(this.steer * Math.abs(this.speed) * 0.09, -1, 1), 4, dt);

    // wheels and dust
    const spin = (this.speed * dt) / WHEEL_RADIUS;
    this.model.wheelL.rotation.x += spin;
    this.model.wheelR.rotation.x -= spin;
    const fast = Math.abs(this.speed);
    if (fast > 3 && Math.random() < dt * fast * 1.4) {
      const sx = Math.random() < 0.5 ? 1 : -1;
      this.local(sx, 0, -0.6, _v);
      game.fx.trail(_v.x, this.y, _v.z, 1.6 + fast * 0.07);
    }

    // ride down foot soldiers in the way
    if (fast > 5) {
      const hx = this.x + fx * 2.6;
      const hz = this.z + fz * 2.6;
      game.units.inRadius(hx, hz, 2.1, otherSide(this.side), (u) => {
        if (u.knockT > 0 || u.kind === 'rider') return;
        u.onStrike(8 + fast * 1.3, this.x, this.z, game, this.playerCar);
        u.knock(this.x, this.z, 4 + fast * 0.45, 1.7);
      });
      if (this.side === Side.Kaurava) {
        this.trampleT -= dt;
        const p = game.player;
        if (this.trampleT <= 0 && p.alive && !p.mounted && Math.hypot(p.x - hx, p.z - hz) < 2.2) {
          this.trampleT = 1.4;
          p.onStrike(16, this.x, this.z, game, false);
          p.shove(this.x, this.z, 7);
        }
      }
    }
    this.place();
    waveFlag(this.model.flag, game.time + this.phase, 0.5 + fast * 0.08);
  }

  private playerDrive(game: Game): void {
    const p = game.player;
    if (!p.mounted || p.frozen || !p.alive || !game.controlsLive || !game.rules.drive) {
      this.throttle = 0;
      this.steer = 0;
      return;
    }
    const inp = game.input;
    if (inp.moveZ > 0.15) this.throttle = (inp.sprint ? 17 : 11.5) * this.pace;
    else if (inp.moveZ < -0.15) this.throttle = this.speed > 1.5 ? 0 : -3.5;
    else this.throttle = 0;
    this.steer = -inp.moveX;
  }

  private skirmish(dt: number, game: Game): void {
    this.retargetT -= dt;
    if (this.fixedTarget) this.target = this.fixedTarget.alive ? this.fixedTarget : null;
    else if (this.retargetT <= 0 || (this.target !== null && (!this.target.alive || !this.target.targetable))) {
      this.target = pickFoe(game, this.side, this.x, this.z, 240);
      this.retargetT = 1;
    }
    const T = this.target;
    const c = this.focus && this.focus.alive ? this.focus : T;
    if (!c) {
      this.throttle = 0;
      this.steer = 0;
      this.aimDraw = 0;
      return;
    }
    // circle the foe at bowshot
    const ang = Math.atan2(this.x - c.x, this.z - c.z) + this.orbitDir * 0.75;
    this.steerToward(c.x + Math.sin(ang) * this.orbit, c.z + Math.cos(ang) * this.orbit, this.cruise);

    if (!T || this.holdFire) {
      this.aimDraw = 0;
      return;
    }
    const d = Math.hypot(T.x - this.x, T.z - this.z);
    if (d > this.range) {
      this.aimDraw = 0;
      return;
    }
    this.fireT -= dt;
    this.aimDraw = clamp01(1 - this.fireT / 0.9);
    this.local(0, FLOOR_Y + 1.5, WARRIOR_STAND.z, _v);
    leadTarget(_v.x, _v.z, T.x, T.z, T.vx, T.vz, ARROW_SPEED, _lead);
    solveLaunch(_v.x, _v.y, _v.z, _lead.x, T.y + T.height * 0.55, _lead.z, ARROW_SPEED, GRAVITY, _aim);
    this.aimDir.set(_aim.x, _aim.y, _aim.z);
    if (this.fireT <= 0) {
      this.fireAt(T, game);
      this.fireT = this.fireInterval * (0.8 + Math.random() * 0.4);
    }
  }

  /** Loose a volley at a target now. */
  fireAt(T: Hittable, game: Game, volley = this.volley, damage = this.arrowDamage): void {
    this.local(0, FLOOR_Y + 1.5, WARRIOR_STAND.z, _v);
    const ox = _v.x;
    const oy = _v.y;
    const oz = _v.z;
    const d = Math.hypot(T.x - ox, T.z - oz);
    leadTarget(ox, oz, T.x, T.z, T.vx, T.vz, ARROW_SPEED, _lead);
    // a fan of arrows is spread across the line of sight
    const px = -(T.z - oz) / (d || 1);
    const pz = (T.x - ox) / (d || 1);
    const err = d * this.spread * (T === game.player ? game.balance.archerError / 0.03 : 1);
    for (let i = 0; i < volley; i++) {
      const off = (i - (volley - 1) / 2) * 1.3;
      const tx = _lead.x + px * off + (Math.random() * 2 - 1) * err;
      const tz = _lead.z + pz * off + (Math.random() * 2 - 1) * err;
      const ty = T.y + T.height * 0.55 + (Math.random() * 2 - 1) * err * 0.4;
      solveLaunch(ox, oy, oz, tx, ty, tz, ARROW_SPEED, GRAVITY, _aim);
      game.arrows.spawn(ox + _aim.x * 1.1, oy + _aim.y * 1.1, oz + _aim.z * 1.1, _aim.x, _aim.y, _aim.z, ARROW_SPEED, {
        side: this.side,
        byPlayer: false,
        damage: damage * (T === game.player ? game.balance.enemyDamage : 1),
        draw: 0.8,
      });
    }
    game.audio.twang(ox, oz, 1);
  }

  // --- being hurt -----------------------------------------------------------

  onArrow(hit: ArrowHit, game: Game): HitResult {
    if (!this.alive || this.playerCar) return HitResult.None;
    if (this.invulnerable) return HitResult.Blocked;
    let dmg = hit.damage;
    let crit = false;
    if (hit.heightFrac < 0.35) dmg *= 0.5;
    else if (hit.heightFrac > 0.85) {
      dmg *= 1.6;
      crit = true;
    }
    return this.hurt(dmg, game, hit.byPlayer, crit);
  }

  onStrike(amount: number, _fromX: number, _fromZ: number, game: Game, byPlayer: boolean): HitResult {
    if (!this.alive || this.playerCar) return HitResult.None;
    if (this.invulnerable) return HitResult.Blocked;
    return this.hurt(amount, game, byPlayer, false);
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
      this.destroy(game, byPlayer);
      return HitResult.Kill;
    }
    return crit ? HitResult.Critical : HitResult.Hit;
  }

  /** Overturn the car. */
  destroy(game: Game, byPlayer: boolean): void {
    if (!this.alive) return;
    this.alive = false;
    this.targetable = false;
    this.solid = false;
    this.hp = 0;
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.tilt = Math.random() < 0.5 ? 0.5 : -0.5;
    this.sink = 0.2;
    this.y = heightAt(this.x, this.z) - this.sink;
    this.place();
    game.fx.puff(this.x, this.y, this.z, 22, 1.6, 4, 2.6);
    game.audio.crash(this.x, this.z);
    game.shake(0.25, this.x, this.z);
    game.noteKill(this.side, byPlayer, this.x, this.y, this.z, null, this);
  }

  // --- drawing ----------------------------------------------------------------

  private place(): void {
    const g = this.model.group;
    g.position.set(this.x, this.y, this.z);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const hf = heightAt(this.x + fx * 1.5, this.z + fz * 1.5);
    const hb = heightAt(this.x - fx * 1.5, this.z - fz * 1.5);
    g.rotation.set(-Math.atan2(hf - hb, 3), this.yaw, this.tilt);
  }

  render(game: Game): void {
    const t = game.time;
    const kdt = game.renderDt;
    const fast = Math.abs(this.speed);
    game.blobs.add(this.x, this.y + this.sink, this.z, 1.9, 1.25, this.yaw);

    if (this.alive && !this.unyoked) {
      for (const tx of this.model.teamX) {
        this.local(tx, 0, TEAM_Z, _v);
        const hy = heightAt(_v.x, _v.z);
        game.horses.add(_v.x, hy, _v.z, this.yaw, this.phase + tx * 0.9, clamp01(fast / 13), this.horse, 1, 0, this.seed + tx * 3.7);
        game.blobs.add(_v.x, hy, _v.z, 0.95, 1.7, this.yaw);
      }
    }

    // --- charioteer ---
    if (this.driverRig) {
      const rig = this.driverRig;
      rig.visible = this.alive;
      if (this.alive) {
        this.local(DRIVER_SEAT.x, DRIVER_SEAT.y, DRIVER_SEAT.z, _v);
        rig.setPosition(_v.x, _v.y, _v.z, this.yaw);
        const s = rig.scratch.reset();
        if (this.driverPose) this.driverPose(s, t);
        else poseDrive(s, t, clamp01(fast / 14), this.turnLean);
        rig.pose.blend(s, 1 - Math.exp(-8 * kdt));
        // Krishna speaks with his hands while the car stands (motion capture, where it has loaded)
        const talk = this.krishna && game.speaking === 'Krishna' && game.time < game.speakingUntil && fast < 1.5;
        this.talkK = damp(this.talkK, talk ? 1 : 0, 3.5, kdt);
        const c = this.talkK > 0.01 ? clip('talk') : null;
        if (c) {
          // the captured speaker sits; only his movement is taken, over Krishna standing at the reins
          rig.clipPose = sampleMovement(c, t + this.seed, 1.6, this.talkPose);
          rig.clipAdditive = true;
          for (let i = 0; i < rig.clipMask.length; i++) rig.clipMask[i] = this.talkK * (TALK_MASK[i] ?? 0);
        } else {
          rig.clipPose = null;
        }
        rig.solve();
      }
    } else if (this.soldierDriver && this.alive) {
      this.local(DRIVER_SEAT.x, DRIVER_SEAT.y, DRIVER_SEAT.z, _v);
      _pose.reset();
      poseDrive(_pose, t, clamp01(fast / 14), this.turnLean);
      solveSkeleton(_pose, _v.x, _v.y, _v.z, this.yaw, 1, _mats);
      game.soldiers.add(_mats, this.tint, this.crewSkin, 0, this.yaw, 1);
    }

    // --- warrior ---
    const T = this.target;
    const aiming = this.alive && T !== null && this.aimDraw > 0.02;
    this.aimK = damp(this.aimK, aiming ? 1 : 0, 9, kdt);
    if (this.warriorRig && this.warriorBow) {
      const rig = this.warriorRig;
      const s = rig.scratch.reset();
      if (!this.alive) {
        // thrown from the car
        this.fallSpot(_v);
        rig.setPosition(_v.x, heightAt(_v.x, _v.z) + this.fallLift, _v.z, this.fallYaw ?? this.yaw + 1.2);
        poseFall(s, clamp01(this.wreckT / 0.7), this.fallVariant);
        rig.pose.blend(s, 1 - Math.exp(-14 * kdt));
        solveArcher(rig, this.warriorBow, this.aimDir, 0, 0);
      } else {
        const spot = this.warriorSpot;
        let face = this.yaw;
        if (spot) {
          // down from the car, on the earth beside it
          this.local(spot.x, 0, spot.z, _v);
          _v.y = heightAt(_v.x, _v.z);
          face += spot.yaw;
        } else {
          this.local(WARRIOR_STAND.x, WARRIOR_STAND.y, WARRIOR_STAND.z, _v);
          if (T && this.aimK > 0.05) face = Math.atan2(T.x - this.x, T.z - this.z);
        }
        rig.setPosition(_v.x, _v.y, _v.z, dampAngle(rig.yaw, face, 10, kdt));
        if (this.warriorPose) this.warriorPose(s, t);
        else poseChariotStand(s, t, clamp01(fast / 12), this.turnLean);
        rig.pose.copy(s);
        solveArcher(rig, this.warriorBow, this.aimDir, this.aimDraw, this.warriorPose ? 0 : this.aimK);
      }
    } else if (this.soldierWarrior && this.alive) {
      this.local(WARRIOR_STAND.x, WARRIOR_STAND.y, WARRIOR_STAND.z, _v);
      _pose.reset();
      let gear = GEAR.Bow | GEAR.Helm;
      let yaw = this.yaw;
      if (aiming && T) {
        yaw = Math.atan2(T.x - this.x, T.z - this.z);
        poseAimBow(_pose, this.aimDraw, Math.asin(clamp(this.aimDir.y, -1, 1)));
        gear |= GEAR.Aiming;
      } else {
        poseChariotStand(_pose, t, clamp01(fast / 12), this.turnLean);
        _pose.lFlex = 0.35;
        _pose.lElbow = 0.7;
      }
      solveSkeleton(_pose, _v.x, _v.y, _v.z, yaw, 1.02, _mats);
      game.soldiers.add(_mats, this.tint, this.crewSkin, gear, yaw, 1.02);
    }
  }

  dispose(game: Game): void {
    game.scene.remove(this.model.group);
    disposeTree(this.model.group);
    if (this.driverRig) {
      game.scene.remove(this.driverRig.group);
      disposeTree(this.driverRig.group);
    }
    if (this.warriorRig) {
      game.scene.remove(this.warriorRig.group);
      disposeTree(this.warriorRig.group);
    }
    if (this.warriorBow) {
      game.scene.remove(this.warriorBow.group);
      disposeTree(this.warriorBow.group);
    }
  }
}
