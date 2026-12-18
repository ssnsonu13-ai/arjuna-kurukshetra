/**
 * Arjuna. On foot he runs, rolls, strikes with the bow-stave and blows the
 * conch Devadatta; in the chariot Krishna drives and he shoots. Either way the
 * heart of the game is the same: hold to draw Gandiva, release to loose.
 */
import { ClipPose, clip, clipsReady, lowerBody, sampleClip, sampleCycle } from '../art/clips';
import { tallyArrow } from '../core/tally';
import { Matrix4, Mesh, Vector3, type BufferGeometry } from 'three';
import {
  poseAir,
  poseBowStrike,
  poseChariotStand,
  poseConch,
  poseFall,
  poseIdle,
  poseRun,
  poseTumble,
} from '../art/anim';
import { WARRIOR_STAND } from '../art/chariot';
import { LOOK_ARJUNA, buildFigure } from '../art/figures';
import { PAL } from '../art/palette';
import { Bow, HeroRig, PAINT, solveArcher } from '../art/rig';
import { P, Pose } from '../art/skeleton';
import { GANDIVA, conchGeometry } from '../art/weapons';
import { TEJAS_MAX, TEJAS_REGEN_PER_SECOND, astrasForChapter, type AstraDef, type AstraId } from '../combat/astras';
import { GRAVITY, arrowSpeed, segmentHitsCylinder, solveLaunch } from '../combat/ballistics';
import { arrowDamage } from '../combat/damage';
import type { Game } from '../core/Game';
import { TAU, clamp, clamp01, damp, dampAngle } from '../core/math';
import { FIELD, heightAt } from '../world/terrain';
import { Elephant } from './Elephant';
import { HitResult, Side, type ArrowHit, type Hittable } from './types';

const JOG = 5.4;
const SPRINT = 8.4;
/** the gaits of the motion capture, straight ahead, left, back and right */
const WALKS = ['walk', 'walkLeft', 'walkBack', 'walkRight'];
const BOW_ARM = [P.UArmL, P.LArmL, P.HandL];
const DRAW_WALK = 2.8;
const ROLL_SPEED = 9.5;
const ROLL_TIME = 0.62;
/** Share of the roll during which arrows and blows pass through. */
const ROLL_SAFE = 0.74;
const JUMP_SPEED = 6.4;
const FALL_GRAVITY = 20;

/** Seconds from an empty string to a full draw. */
export const DRAW_TIME = 0.72;
/** A draw shorter than this is let down, not loosed. */
export const MIN_DRAW = 0.15;
/** An astra needs the bow drawn at least this far. */
export const ASTRA_DRAW = 0.6;
const NOCK_TIME = 0.22;

const STRIKE_TIME = 0.55;
const STRIKE_DAMAGE = 26;
const STRIKE_REACH = 2.5;

const CONCH_TIME = 2.6;
const CONCH_COOLDOWN = 18;
const CONCH_RADIUS = 22;

const REGEN_DELAY = 4;
const REGEN_RATE = 5;
/** The rail of the car, and Krishna's driving, turn a part of every blow. */
const MOUNTED_COVER = 0.65;
const AIM_RANGE = 240;

const _dir = { x: 0, y: 0, z: 1 };
const _v = new Vector3();

export class Player implements Hittable {
  readonly side = Side.Pandava;
  alive = true;
  targetable = true;
  /** Standing in the chariot. */
  mounted = false;
  /** A story scene has taken the controls. */
  frozen = false;
  /** Nothing can hurt him (story scenes). */
  invulnerable = false;
  /** Debug: takes no damage. */
  god = false;

  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vz = 0;
  yaw = Math.PI / 2;
  radius = 0.42;
  height = 1.86;

  hp = 100;
  maxHp = 100;
  /** Spiritual fire, spent on astras. */
  tejas = TEJAS_MAX;
  /** Astras that may be used in this chapter, in slot order. */
  slots: AstraDef[] = [];
  /** Selected slot; -1 is the plain arrow. */
  slot = -1;

  /** How far the bow is drawn, 0..1. */
  draw = 0;
  drawing = false;
  /** 0..1 blend into the archer's stance. */
  aimK = 0;
  /** Where the arrow will fall, and whom it will strike. */
  readonly aimPoint = new Vector3();
  aimTarget: Hittable | null = null;
  readonly aimDir = new Vector3(0, 0, 1);

  onGround = true;
  /** Progress of a roll, a bow-stroke, a blast of the conch (0..1), or -1. */
  rollT = -1;
  strikeT = -1;
  conchT = -1;
  conchCooldown = 0;
  hurtT = 0;
  deathT = 0;
  /** Ground speed, for the camera's sense of rush. */
  moving = 0;

  /** A story scene poses him itself. */
  poseOverride: ((p: Pose, t: number) => void) | null = null;
  /** ...and may put a captured clip under it: its legs and hips, as far as k says (0..1). */
  sceneClip: { name: string; k: () => number } | null = null;
  /** Gandiva has slipped from his hand (Gita 1.30). */
  bowDropped = false;

  readonly rig: HeroRig;
  readonly bow: Bow;
  private readonly conch: Mesh;
  private readonly base = new Pose();
  private vy = 0;
  private air = 0;
  private rollDX = 0;
  private rollDZ = 1;
  private rollCooldown = 0;
  private struck = false;
  private blown = false;
  private kx = 0;
  private kz = 0;
  private nockT = 0;
  private phase = 0;
  private sinceHurt = 99;
  private poseAim = 0;
  /** motion capture: the pose played, the one it moves toward, scratch, and how much of it shows */
  private readonly clipNow = new ClipPose();
  private readonly clipTarget = new ClipPose();
  private readonly clipTmp = new ClipPose();
  private clipK = 0;
  private clipUpper = 0;
  private clipBowArm = 1;
  private stepT = 0;
  /** 1 at the moment of landing, fading: the knees take the fall. */
  private landT = 0;
  /** Facing a frame ago and the smoothed rate of turning, for leaning into turns. */
  private lastYaw = Math.PI / 2;
  private turnRate = 0;
  /** Smoothed ground speed, so a stop settles instead of snapping. */
  private gait = 0;
  /** Whether Indra's diadem is on his head, and the two heads the rig can wear. */
  private crowned = true;
  private bareHead: BufferGeometry | null = null;
  private crownedHead: BufferGeometry | null = null;

  constructor(game: Game) {
    const shadows = game.spec.shadows;
    this.rig = new HeroRig(LOOK_ARJUNA, 1.06, shadows);
    this.bow = new Bow(GANDIVA, shadows);
    this.conch = new Mesh(conchGeometry(), PAINT);
    this.conch.castShadow = shadows;
    this.conch.visible = false;
    // held mouth-up in the right fist
    this.rig.attach(this.conch, P.HandR, new Matrix4().makeRotationX(-0.6).setPosition(0, -0.02, 0.05));
    game.scene.add(this.rig.group, this.bow.group);
  }

  // --- state changes ---------------------------------------------------------

  /** Stand him somewhere, whole and rested. */
  reset(x: number, z: number, yaw: number): void {
    this.alive = true;
    this.targetable = true;
    this.mounted = false;
    this.frozen = false;
    this.invulnerable = false;
    this.x = x;
    this.z = z;
    this.y = heightAt(x, z);
    this.vx = 0;
    this.vz = 0;
    this.yaw = yaw;
    this.hp = this.maxHp;
    this.tejas = TEJAS_MAX;
    this.draw = 0;
    this.drawing = false;
    this.aimK = 0;
    this.poseAim = 0;
    this.aimTarget = null;
    this.onGround = true;
    this.vy = 0;
    this.air = 0;
    this.rollT = -1;
    this.strikeT = -1;
    this.conchT = -1;
    this.conchCooldown = 0;
    this.rollCooldown = 0;
    this.hurtT = 0;
    this.deathT = 0;
    this.moving = 0;
    this.kx = 0;
    this.kz = 0;
    this.nockT = 0;
    this.sinceHurt = 99;
    this.poseOverride = null;
    this.sceneClip = null;
    this.bowDropped = false;
    this.base.reset();
    this.rig.pose.reset();
    this.conch.visible = false;
  }

  /**
   * Indra's diadem. Karna's serpent arrow strikes it off on the seventeenth
   * day, and Arjuna binds his hair with a white cloth (Karna Parva).
   */
  setDiadem(on: boolean): void {
    if (on === this.crowned) return;
    this.crowned = on;
    const head = (look: typeof LOOK_ARJUNA): BufferGeometry => {
      const parts = buildFigure(look);
      const keep = parts[P.Head]!;
      for (const g of parts) if (g !== keep) g.dispose();
      return keep;
    };
    if (on) this.crownedHead ??= head(LOOK_ARJUNA);
    else this.bareHead ??= head({ ...LOOK_ARJUNA, headgear: 'turban', headgearColor: PAL.white });
    const old = this.rig.swapPart(P.Head, on ? this.crownedHead! : this.bareHead!);
    // the head the rig was built with is the crowned one
    if (!on && old && !this.crownedHead) this.crownedHead = old;
  }

  /** Which astras the chapter allows. */
  setChapter(index: number): void {
    this.slots = astrasForChapter(index);
    this.slot = -1;
  }

  get astra(): AstraId | null {
    return this.slots[this.slot]?.id ?? null;
  }

  /** Choose an astra by id (story scripts, the touch HUD). */
  select(id: AstraId | null): void {
    this.slot = id === null ? -1 : this.slots.findIndex((a) => a.id === id);
  }

  mount(game: Game): void {
    const car = game.car;
    if (!car || !car.alive || this.mounted) return;
    this.mounted = true;
    this.rollT = -1;
    this.strikeT = -1;
    this.onGround = true;
    this.air = 0;
    this.vy = 0;
    this.kx = 0;
    this.kz = 0;
    this.syncToCar(game);
    game.audio.thud(this.x, this.z, 0.6);
    game.events.emit('mount', { x: this.x, z: this.z });
  }

  dismount(game: Game): void {
    const car = game.car;
    if (!car || !this.mounted) return;
    this.mounted = false;
    // step down on the right-hand side, clear of the wheel
    car.local(-2.3, 0, -0.5, _v);
    this.x = _v.x;
    this.z = _v.z;
    game.field.resolve(this, this.radius);
    this.y = heightAt(this.x, this.z);
    this.vx = 0;
    this.vz = 0;
    this.yaw = car.yaw;
    game.fx.puff(this.x, this.y, this.z, 4, 0.3, 0.8, 1);
    game.events.emit('dismount', { x: this.x, z: this.z });
  }

  private syncToCar(game: Game): void {
    const car = game.car;
    if (!car) return;
    car.local(WARRIOR_STAND.x, WARRIOR_STAND.y, WARRIOR_STAND.z, _v);
    this.x = _v.x;
    this.y = _v.y;
    this.z = _v.z;
    this.vx = car.vx;
    this.vz = car.vz;
    this.moving = Math.abs(car.speed);
  }

  // --- being hurt -----------------------------------------------------------

  /** True while a roll carries him under arrows and blows. */
  get evading(): boolean {
    return this.rollT >= 0 && this.rollT < ROLL_SAFE;
  }

  onArrow(hit: ArrowHit, game: Game): HitResult {
    if (!this.alive || this.invulnerable || this.evading) return HitResult.None;
    return this.hurt(hit.damage * this.cover(game), game);
  }

  onStrike(amount: number, _fromX: number, _fromZ: number, game: Game, _byPlayer: boolean): HitResult {
    if (!this.alive || this.invulnerable || this.evading) return HitResult.None;
    return this.hurt(amount * this.cover(game), game);
  }

  /** What part of a blow gets through: less on a moving car, unless its horses are spent. */
  private cover(game: Game): number {
    return this.mounted ? Math.min(1, MOUNTED_COVER * (game.car?.exposed ?? 1)) : 1;
  }

  private hurt(amount: number, game: Game): HitResult {
    // a little mercy at the last
    if (this.hp < this.maxHp * 0.25) amount *= 0.7;
    if (this.god) amount = 0;
    this.hp -= amount;
    this.sinceHurt = 0;
    this.hurtT = 0.35;
    if (this.drawing) this.draw *= 0.7;
    game.events.emit('hurt', { amount });
    game.audio.hurt();
    game.rig.shake(Math.min(0.5, 0.14 + amount * 0.012));
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.deathT = 0;
      this.drawing = false;
      this.draw = 0;
      this.rollT = -1;
      this.strikeT = -1;
      this.conchT = -1;
      return HitResult.Kill;
    }
    return HitResult.Hit;
  }

  /** Thrown back by something heavy. */
  shove(fromX: number, fromZ: number, force: number): void {
    if (this.mounted || !this.alive) return;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    this.kx = (dx / d) * force;
    this.kz = (dz / d) * force;
  }

  // --- each frame -------------------------------------------------------------

  /** Movement and actions. The camera is updated after this, then `aim`. */
  update(dt: number, game: Game): void {
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.conchCooldown > 0) this.conchCooldown -= dt;
    if (this.rollCooldown > 0) this.rollCooldown -= dt;
    this.sinceHurt += dt;
    if (!this.alive) {
      this.deathT += dt;
      this.vx = 0;
      this.vz = 0;
      this.moving = 0;
      if (this.mounted) this.syncToCar(game);
      return;
    }
    if (this.sinceHurt > REGEN_DELAY && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + REGEN_RATE * dt);
    if (this.tejas < TEJAS_MAX) this.tejas = Math.min(TEJAS_MAX, this.tejas + TEJAS_REGEN_PER_SECOND * dt);

    const live = game.controlsLive && !this.frozen;
    const inp = game.input;
    const rules = game.rules;

    // choosing an arrow
    if (live && rules.astras && this.slots.length > 0) {
      const n = this.slots.length;
      if (inp.slot >= 0 && inp.slot < n) this.slot = this.slot === inp.slot ? -1 : inp.slot;
      if (inp.took('plain')) this.slot = -1;
      if (inp.took('astraNext')) this.slot = this.slot + 1 >= n ? -1 : this.slot + 1;
      if (inp.took('astraPrev')) this.slot = this.slot - 1 < -1 ? n - 1 : this.slot - 1;
    }

    const busy = this.rollT >= 0 || this.strikeT >= 0 || this.conchT >= 0;
    if (live && !busy && rules.conch && this.conchCooldown <= 0 && inp.took('conch')) {
      this.conchT = 0;
      this.blown = false;
      this.cancelDraw();
    }
    if (this.conchT >= 0) this.stepConch(dt, game);

    if (this.mounted) {
      this.syncToCar(game);
      const car = game.car;
      if (live && rules.dismount && car && Math.abs(car.speed) < 2.5 && this.conchT < 0) {
        game.offer('Step down from the chariot', () => this.dismount(game));
      }
      return;
    }
    this.onFoot(dt, game, live);
  }

  private onFoot(dt: number, game: Game, live: boolean): void {
    const inp = game.input;
    const rules = game.rules;
    const cy = game.rig.yaw;
    const fx = Math.sin(cy);
    const fz = Math.cos(cy);
    // the right-hand side for this heading
    const rx = -fz;
    const rz = fx;
    let wx = 0;
    let wz = 0;
    if (live) {
      wx = fx * inp.moveZ + rx * inp.moveX;
      wz = fz * inp.moveZ + rz * inp.moveX;
      const wl = Math.hypot(wx, wz);
      if (wl > 1) {
        wx /= wl;
        wz /= wl;
      }
    }
    const want = Math.hypot(wx, wz);
    const busy = this.rollT >= 0 || this.strikeT >= 0 || this.conchT >= 0;

    if (live && !busy && this.onGround) {
      if (rules.roll && this.rollCooldown <= 0 && inp.took('roll')) {
        if (want > 0.2) {
          this.rollDX = wx / want;
          this.rollDZ = wz / want;
        } else {
          this.rollDX = Math.sin(this.yaw);
          this.rollDZ = Math.cos(this.yaw);
        }
        this.rollT = 0;
        this.yaw = Math.atan2(this.rollDX, this.rollDZ);
        this.cancelDraw();
        game.events.emit('roll', { x: this.x, z: this.z });
        game.fx.puff(this.x, this.y, this.z, 5, 0.3, 1, 1.2);
        game.audio.whoosh(0.5);
      } else if (rules.strike && inp.took('strike')) {
        this.strikeT = 0;
        this.struck = false;
        this.cancelDraw();
        game.audio.whoosh(0.8);
      } else if (rules.jump && inp.took('jump')) {
        this.vy = JUMP_SPEED;
        this.onGround = false;
      }
    }

    if (this.rollT >= 0) {
      const sp = ROLL_SPEED * (1 - 0.45 * this.rollT);
      this.vx = this.rollDX * sp;
      this.vz = this.rollDZ * sp;
      this.rollT += dt / ROLL_TIME;
      if (this.rollT >= 1) {
        this.rollT = -1;
        this.rollCooldown = 0.25;
        // the tumble has gone once round: unwind it so the pose does not spin back
        this.base.lean -= TAU;
      }
    } else {
      let speed = this.drawing || this.aimK > 0.5 ? DRAW_WALK : inp.sprint ? SPRINT : JOG;
      if (this.strikeT >= 0) speed *= 0.35;
      if (this.conchT >= 0) speed = 0;
      const a = 1 - Math.exp(-(this.onGround ? 12 : 3) * dt);
      this.vx += (wx * speed - this.vx) * a;
      this.vz += (wz * speed - this.vz) * a;
    }

    if (this.strikeT >= 0) {
      this.strikeT += dt / STRIKE_TIME;
      if (!this.struck && this.strikeT >= 0.4) {
        this.struck = true;
        this.landStrike(game);
      }
      if (this.strikeT >= 1) this.strikeT = -1;
    }

    this.x += (this.vx + this.kx) * dt;
    this.z += (this.vz + this.kz) * dt;
    const f = Math.exp(-5 * dt);
    this.kx *= f;
    this.kz *= f;

    // jumping and falling
    const ground = heightAt(this.x, this.z);
    if (!this.onGround) {
      this.vy -= FALL_GRAVITY * dt;
      this.air += this.vy * dt;
      if (this.air <= 0) {
        this.air = 0;
        this.vy = 0;
        this.onGround = true;
        this.landT = 1;
        game.fx.puff(this.x, ground, this.z, 3, 0.25, 0.7, 1);
        game.audio.thud(this.x, this.z, 0.35);
      }
    }

    // things in the way
    game.field.resolve(this, this.radius);
    for (const c of game.actors) {
      if (!c.solid || !c.alive) continue;
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const min = c.radius + this.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        this.x = c.x + (dx / d) * min;
        this.z = c.z + (dz / d) * min;
      }
    }
    this.x = clamp(this.x, FIELD.minX + 1, FIELD.maxX - 1);
    this.z = clamp(this.z, FIELD.minZ + 1, FIELD.maxZ - 1);
    this.y = heightAt(this.x, this.z) + this.air;

    this.moving = Math.hypot(this.vx, this.vz);
    this.phase += this.moving * dt * 1.9;
    if (this.rollT < 0) {
      if (this.drawing || this.aimK > 0.3) this.yaw = dampAngle(this.yaw, Math.atan2(this.aimDir.x, this.aimDir.z), 16, dt);
      else if (this.moving > 0.6) this.yaw = dampAngle(this.yaw, Math.atan2(this.vx, this.vz), 12, dt);
    }
    if (this.onGround && this.moving > 2 && this.rollT < 0) {
      this.stepT -= dt * this.moving;
      if (this.stepT <= 0) {
        this.stepT = 2.3;
        game.audio.step(this.moving > 7 ? 0.5 : 0.3);
        if (this.moving > 7) game.fx.puff(this.x, this.y, this.z, 1, 0.2, 0.5, 0.9);
      }
    }

    const car = game.car;
    if (live && rules.mount && car && car.alive && this.rollT < 0 && this.conchT < 0) {
      const d = Math.hypot(car.x - this.x, car.z - this.z);
      if (d < 4.6 && Math.abs(car.speed) < 3) game.offer('Mount the chariot', () => this.mount(game));
    }
  }

  private cancelDraw(): void {
    this.drawing = false;
    this.draw = 0;
  }

  /** The sweep of the bow-stave lands. */
  private landStrike(game: Game): void {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    let hits = 0;
    game.units.inRadius(this.x, this.z, STRIKE_REACH + 0.45, Side.Kaurava, (u, d) => {
      if (d > 0.01 && ((u.x - this.x) * fx + (u.z - this.z) * fz) / d < 0.3) return;
      if (u.onStrike(STRIKE_DAMAGE, this.x, this.z, game, true) === HitResult.None) return;
      hits++;
      u.knock(this.x, this.z, 5.5, 0.9);
      game.fx.sparks(u.x, u.y + 1.2, u.z, 5, 0xffe2a0, 3);
    });
    for (const c of game.actors) {
      if (!c.alive || c.side !== Side.Kaurava) continue;
      const dx = c.x - this.x;
      const dz = c.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d - c.radius > STRIKE_REACH || (d > 0.01 && (dx * fx + dz * fz) / d < 0.3)) continue;
      if (c.onStrike(STRIKE_DAMAGE, this.x, this.z, game, true) === HitResult.None) continue;
      hits++;
      game.fx.sparks(this.x + fx * 1.2, this.y + 1.2, this.z + fz * 1.2, 5, 0xffe2a0, 3);
    }
    if (hits > 0) {
      game.audio.clash(this.x, this.z);
      game.rig.shake(0.16);
    }
    game.events.emit('strike', { hits });
  }

  /** Devadatta: its roar breaks the nerve of the men who hear it. */
  private stepConch(dt: number, game: Game): void {
    this.conchT += dt / CONCH_TIME;
    if (!this.blown && this.conchT >= 0.2) {
      this.blown = true;
      this.conchCooldown = CONCH_COOLDOWN;
      const gy = heightAt(this.x, this.z);
      game.audio.conch();
      game.fx.ring(this.x, gy + 0.15, this.z, CONCH_RADIUS, PAL.gold, 1.3, 0.55);
      game.fx.ring(this.x, gy + 0.15, this.z, CONCH_RADIUS * 0.6, 0xfff3d0, 0.9, 0.5);
      game.units.inRadius(this.x, this.z, CONCH_RADIUS, Side.Kaurava, (u) => u.terrify(this.x, this.z, 4.5 + Math.random() * 2));
      for (const c of game.actors) {
        if (c instanceof Elephant && c.side === Side.Kaurava && Math.hypot(c.x - this.x, c.z - this.z) < CONCH_RADIUS + 4) {
          c.panic(this.x, this.z, 4);
        }
      }
      this.tejas = Math.min(TEJAS_MAX, this.tejas + 12);
      game.rig.shake(0.2);
      game.events.emit('conch', { x: this.x, z: this.z });
    }
    if (this.conchT >= 1) this.conchT = -1;
  }

  // --- the bow ------------------------------------------------------------------

  /** Aiming, drawing and loosing. Call after the camera has been updated. */
  aim(dt: number, game: Game): void {
    if (this.nockT > 0) this.nockT -= dt;
    const live = game.controlsLive && !this.frozen && this.alive;
    const inp = game.input;
    const able =
      live && game.rules.shoot && !this.bowDropped && this.rollT < 0 && this.strikeT < 0 && this.conchT < 0;
    if (able) this.findAim(game);
    else this.aimTarget = null;

    if (able && inp.draw) {
      if (this.nockT <= 0) {
        if (!this.drawing) {
          this.drawing = true;
          this.draw = 0;
          game.audio.bowDraw();
        }
        this.draw = Math.min(1, this.draw + dt / DRAW_TIME);
      }
    } else if (this.drawing) {
      if (able && this.draw >= MIN_DRAW) this.loose(game);
      this.cancelDraw();
    }
    const steady = able && (this.drawing || inp.focus);
    this.aimK = damp(this.aimK, steady ? 1 : 0, 12, dt);

    if (able) {
      const speed = arrowSpeed(this.drawing ? this.draw : 1);
      const oy = this.y + 1.45;
      if (!solveLaunch(this.x, oy, this.z, this.aimPoint.x, this.aimPoint.y, this.aimPoint.z, speed, GRAVITY, _dir)) {
        const fwd = game.rig.forward;
        _dir.x = fwd.x;
        _dir.y = fwd.y;
        _dir.z = fwd.z;
      }
      this.aimDir.set(_dir.x, _dir.y, _dir.z);
    }
  }

  /** What lies under the crosshair: a foe, or failing that the ground. */
  private findAim(game: Game): void {
    const o = game.rig.origin;
    const d = game.rig.forward;
    // Begin beyond the hero, so nothing between the camera and him is picked.
    const along = (this.x - o.x) * d.x + (this.y + 1.4 - o.y) * d.y + (this.z - o.z) * d.z;
    const t0 = Math.max(0.5, along + 1.3);
    let best = AIM_RANGE;
    let prev = t0;
    for (let t = t0; t < AIM_RANGE; t += Math.min(6, 1 + t * 0.03)) {
      if (o.y + d.y * t <= heightAt(o.x + d.x * t, o.z + d.z * t)) {
        let lo = prev;
        let hi = t;
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          if (o.y + d.y * mid <= heightAt(o.x + d.x * mid, o.z + d.z * mid)) hi = mid;
          else lo = mid;
        }
        best = hi;
        break;
      }
      prev = t;
    }
    const x0 = o.x + d.x * t0;
    const y0 = o.y + d.y * t0;
    const z0 = o.z + d.z * t0;
    const x1 = o.x + d.x * AIM_RANGE;
    const y1 = o.y + d.y * AIM_RANGE;
    const z1 = o.z + d.z * AIM_RANGE;
    const span = AIM_RANGE - t0;
    // the crosshair is a little generous, more so under a thumb
    const assist = game.input.touch ? 0.45 : 0.16;
    let who: Hittable | null = null;
    for (const u of game.units.list) {
      if (!u.alive || u.passive || u.side !== Side.Kaurava) continue;
      const t = segmentHitsCylinder(x0, y0, z0, x1, y1, z1, u.x, u.y, u.z, u.radius + assist, u.height);
      if (t >= 0 && t0 + t * span < best) {
        best = t0 + t * span;
        who = u;
      }
    }
    for (const c of game.actors) {
      if (!c.alive || c.side !== Side.Kaurava) continue;
      const t = segmentHitsCylinder(x0, y0, z0, x1, y1, z1, c.x, c.y, c.z, c.radius + assist * 0.5, c.height);
      if (t >= 0 && t0 + t * span < best) {
        best = t0 + t * span;
        who = c;
      }
    }
    this.aimPoint.set(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best);
    this.aimTarget = who;
  }

  private loose(game: Game): void {
    const d = this.draw;
    let astra: AstraId | null = null;
    const def = this.slots[this.slot];
    if (def && game.rules.astras) {
      if (d < ASTRA_DRAW) game.toast('An astra needs a deep draw');
      else if (this.tejas < def.cost) game.toast('Not enough tejas');
      else {
        astra = def.id;
        this.tejas -= def.cost;
      }
    }
    const speed = arrowSpeed(d);
    const ox = this.x;
    const oy = this.y + 1.45;
    const oz = this.z;
    let tx = this.aimPoint.x;
    const ty = this.aimPoint.y;
    let tz = this.aimPoint.z;
    // He does not miss a running man for want of lead.
    const T = this.aimTarget;
    if (T && (T.vx !== 0 || T.vz !== 0)) {
      const t = Math.hypot(tx - ox, tz - oz) / speed;
      tx += T.vx * t;
      tz += T.vz * t;
    }
    if (!solveLaunch(ox, oy, oz, tx, ty, tz, speed, GRAVITY, _dir)) {
      const fwd = game.rig.forward;
      _dir.x = fwd.x;
      _dir.y = fwd.y + 0.03;
      _dir.z = fwd.z;
    }
    // a snap-shot wanders
    const wobble = (1 - d) * 0.022;
    let dx = _dir.x + (Math.random() * 2 - 1) * wobble;
    let dy = _dir.y + (Math.random() * 2 - 1) * wobble * 0.6;
    let dz = _dir.z + (Math.random() * 2 - 1) * wobble;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    game.arrows.spawn(ox + dx * 0.95, oy + dy * 0.95, oz + dz * 0.95, dx, dy, dz, speed, {
      side: Side.Pandava,
      byPlayer: true,
      damage: astra ? 22 : arrowDamage(d),
      draw: d,
      astra,
      trail: d > 0.92,
      uncounted: astra !== null,
    });
    if (!astra) game.stats.shots++;
    tallyArrow();
    this.nockT = NOCK_TIME;
    game.audio.bowLoose(d);
    if (astra) game.audio.astraLoose();
    game.rig.shake(0.03 + 0.05 * d);
    game.events.emit('shot', { astra, draw: d });
  }

  // --- drawing ------------------------------------------------------------------

  /**
   * Motion capture over the coded pose: the death fall, and, on foot, the
   * stance and every gait. The legs keep the clip while he aims; the arms
   * then go back to the coded draw.
   */
  private motionCapture(t: number, dt: number): void {
    const rig = this.rig;
    const target = this.clipTarget;
    let want = 0;
    let upper = 0;
    let bowArm = 1;
    let snap = false;
    if (!clipsReady()) {
      rig.clipPose = null;
      return;
    }
    if (!this.alive) {
      const c = clip('die');
      if (c) {
        sampleClip(c, this.deathT, target);
        want = 1;
        upper = 1;
        snap = this.deathT < 0.05;
      }
    } else if (this.poseOverride) {
      const sc = this.sceneClip;
      const c = sc ? clip(sc.name) : null;
      if (sc && c) {
        sampleClip(c, t, target);
        want = clamp01(sc.k());
      }
    } else if (!this.mounted && this.rollT < 0 && this.onGround) {
      const busy = this.strikeT >= 0 || this.conchT >= 0 ? 1 : 0;
      upper = clamp01(1 - this.poseAim - busy - Math.max(0, this.hurtT) / 0.35);
      want = 1 - this.landT;
      if (this.gait > 0.5) {
        if (!this.locomotion(target, this.poseAim > 0.3)) want = 0;
        // the captured runner carries no bow: the coded arm keeps Gandiva upright at his side
        bowArm = 0;
      } else {
        const c = clip('bowIdle');
        if (c) sampleClip(c, t, target);
        else want = 0;
      }
    }
    if (this.clipK < 0.02 || snap) this.clipNow.copy(target);
    else this.clipNow.blend(target, 1 - Math.exp(-14 * dt));
    this.clipK = damp(this.clipK, want, 10, dt);
    this.clipUpper = damp(this.clipUpper, upper, 14, dt);
    rig.clipPose = this.clipK > 0.005 ? this.clipNow : null;
    this.clipBowArm = damp(this.clipBowArm, bowArm, 10, dt);
    lowerBody(this.clipK, this.clipUpper, rig.clipMask);
    for (const i of BOW_ARM) rig.clipMask[i]! *= this.clipBowArm;
  }

  /**
   * Free, he runs upright (Standard Run). With the bow up he steps in the
   * archer's side-on walk, blended by which way he goes relative to where he
   * faces.
   */
  private locomotion(out: ClipPose, aiming: boolean): boolean {
    const u = this.phase / TAU;
    if (!aiming) {
      const f = clip('sprint');
      if (!f) return false;
      sampleCycle(f, u, out);
      return true;
    }
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    const fwd = this.vx * sy + this.vz * cy;
    const left = this.vx * cy - this.vz * sy;
    const speed = Math.hypot(fwd, left);
    if (speed < 0.05) return false;
    // which way, in quarter turns from straight ahead (0) round through left (1), back (2), right (3)
    let a = Math.atan2(left, fwd) / (Math.PI / 2);
    if (a < 0) a += 4;
    const i0 = Math.floor(a) % 4;
    const i1 = (i0 + 1) % 4;
    const ka = a - Math.floor(a);
    const gait = (dir: number, o: ClipPose): boolean => {
      const w = clip(WALKS[dir]!);
      if (!w) return false;
      sampleCycle(w, u, o);
      return true;
    };
    if (!gait(i0, out)) return false;
    if (ka > 0.01 && gait(i1, this.clipTmp)) out.blend(this.clipTmp, ka);
    return true;
  }

  render(game: Game): void {
    const t = game.time;
    const dt = game.renderDt;
    const s = this.rig.scratch.reset();
    const car = game.car;
    let snap = false;
    if (!this.alive) {
      poseFall(s, clamp01(this.deathT / 0.7), 2);
    } else if (this.poseOverride) {
      this.poseOverride(s, t);
    } else if (this.mounted) {
      poseChariotStand(s, t, clamp01(Math.abs(car?.speed ?? 0) / 12), car?.turnLean ?? 0);
      s.lFlex = 0.35;
      s.lElbow = 0.7;
    } else if (this.rollT >= 0) {
      poseTumble(s, this.rollT);
      snap = true;
    } else if (!this.onGround) {
      poseAir(s, this.vy > 0 ? 1 : -1);
    } else if (this.moving > 0.5) {
      poseRun(s, this.phase, clamp01((this.moving - 2.6) / 5.4), 'bow');
    } else {
      poseIdle(s, t, 'bow');
    }
    // Lean into turns and accelerations, and take a landing in the knees.
    if (dt > 0) {
      let dy = this.yaw - this.lastYaw;
      if (dy > Math.PI) dy -= TAU;
      if (dy < -Math.PI) dy += TAU;
      this.turnRate = damp(this.turnRate, clamp(dy / dt, -8, 8), 10, dt);
      this.lastYaw = this.yaw;
      this.landT = Math.max(0, this.landT - dt * 3.2);
      this.gait = damp(this.gait, this.moving, 6, dt);
    }
    if (this.alive && !this.poseOverride && !this.mounted && this.rollT < 0) {
      const sp = clamp01(this.gait / SPRINT);
      s.roll += clamp(-this.turnRate * 0.045 * (0.3 + sp), -0.22, 0.22);
      s.headYaw += clamp(this.turnRate * 0.05, -0.25, 0.25);
      if (this.landT > 0) {
        const k = Math.sin(this.landT * Math.PI) * this.landT;
        s.y -= 0.09 * k;
        s.lHip += 0.35 * k;
        s.rHip += 0.35 * k;
        s.lKnee += 0.7 * k;
        s.rKnee += 0.7 * k;
        s.lean += 0.18 * k;
      }
    }
    if (this.alive && !this.poseOverride) {
      if (this.strikeT >= 0) poseBowStrike(s, this.strikeT);
      if (this.conchT >= 0) poseConch(s, this.conchT);
      if (this.hurtT > 0) {
        const h = this.hurtT / 0.35;
        s.lean -= 0.2 * h;
        s.torsoPitch -= 0.16 * h;
        s.headPitch -= 0.2 * h;
      }
    }
    this.base.blend(s, snap ? 1 : 1 - Math.exp(-16 * dt));
    this.rig.pose.copy(this.base);

    const aiming = this.alive && !this.poseOverride && this.rollT < 0 && this.strikeT < 0 && this.conchT < 0;
    this.poseAim = damp(this.poseAim, aiming ? this.aimK : 0, 18, dt);
    this.motionCapture(t, dt);
    let yaw = this.yaw;
    if (this.mounted && car) {
      const aimYaw = Math.atan2(this.aimDir.x, this.aimDir.z);
      yaw = dampAngle(this.rig.yaw, this.poseAim > 0.05 ? aimYaw : car.yaw, 12, dt);
      this.yaw = yaw;
    }
    this.rig.setPosition(this.x, this.y, this.z, yaw);
    solveArcher(this.rig, this.bow, this.aimDir, this.draw, this.poseAim);
    this.bow.visible = !this.bowDropped;
    this.conch.visible = this.conchT >= 0.08 && this.conchT <= 0.92;
    if (!this.mounted) game.blobs.add(this.x, heightAt(this.x, this.z), this.z, 0.55);
  }
}
