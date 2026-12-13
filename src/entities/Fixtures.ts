/**
 * Things that stand still and can be shot: the war-standards of the enemy
 * host, and the marks of the practice ground in camp.
 */
import { Group, Mesh } from 'three';
import { flagMesh, waveFlag } from '../art/chariot';
import type { EmblemId } from '../art/emblems';
import { birdGeometry, mastGeometry, postGeometry, standardPoleGeometry, strawTargetGeometry } from '../art/props';
import { PAINT } from '../art/rig';
import type { Game } from '../core/Game';
import { clamp01, easeInOut } from '../core/math';
import { heightAt } from '../world/terrain';
import { HitResult, Side, type Actor, type ArrowHit } from './types';
import { disposeTree } from './util';

/**
 * A host's standard (dhvaja). Men fight under it and lose heart when it falls:
 * felling one sends the soldiers around it running.
 */
export class Standard implements Actor {
  readonly side: Side;
  readonly bloodless = true;
  alive = true;
  targetable = false;
  solid = false;
  x: number;
  y: number;
  z: number;
  vx = 0;
  vz = 0;
  radius = 0.55;
  height = 6.3;
  hp: number;
  maxHp: number;
  private readonly group = new Group();
  private readonly flag: Mesh;
  private wobble = 0;
  private fallT = 0;
  private readonly fallYaw = Math.random() * Math.PI * 2;

  constructor(game: Game, x: number, z: number, side: Side, emblem: EmblemId, hp = 55) {
    this.side = side;
    this.x = x;
    this.z = z;
    this.y = heightAt(x, z);
    this.hp = hp;
    this.maxHp = hp;
    const pole = new Mesh(standardPoleGeometry(6), PAINT);
    pole.castShadow = game.spec.shadows;
    this.flag = flagMesh(emblem, 1.5, 2.05);
    this.flag.position.set(0, 4.85, 0);
    this.flag.rotation.y = side === Side.Kaurava ? -Math.PI / 2 : Math.PI / 2;
    this.group.add(pole, this.flag);
    this.group.position.set(x, this.y, z);
    this.group.rotation.order = 'YXZ';
    game.scene.add(this.group);
  }

  onArrow(hit: ArrowHit, game: Game): HitResult {
    if (!this.alive) return HitResult.None;
    return this.hurt(hit.damage, game, hit.byPlayer);
  }

  onStrike(amount: number, _fromX: number, _fromZ: number, game: Game, byPlayer: boolean): HitResult {
    if (!this.alive) return HitResult.None;
    return this.hurt(amount, game, byPlayer);
  }

  private hurt(amount: number, game: Game, byPlayer: boolean): HitResult {
    this.hp -= amount;
    this.wobble = 1;
    if (this.hp > 0) return HitResult.Hit;
    this.alive = false;
    this.hp = 0;
    game.audio.crash(this.x, this.z);
    // the men who stood under it break
    game.units.inRadius(this.x, this.z, 17, this.side, (u) => u.terrify(this.x, this.z, 4.5 + Math.random() * 2));
    game.events.emit('standardDown', { x: this.x, z: this.z });
    game.noteKill(this.side, byPlayer, this.x, this.y, this.z, null, this);
    return HitResult.Kill;
  }

  update(dt: number, game: Game): void {
    if (this.alive) {
      this.wobble = Math.max(0, this.wobble - dt * 2.5);
      this.group.rotation.z = Math.sin(game.time * 30) * 0.05 * this.wobble;
      waveFlag(this.flag, game.time + this.x * 0.1, 1);
      return;
    }
    if (this.fallT < 1.2) {
      this.fallT += dt;
      const k = easeInOut(clamp01(this.fallT / 1.2));
      this.group.rotation.set(0, this.fallYaw, 1.5 * k);
      if (this.fallT >= 1.2) game.fx.puff(this.x + Math.cos(this.fallYaw) * -4, this.y, this.z + Math.sin(this.fallYaw) * 4, 10, 1.5, 2, 2);
    }
  }

  render(): void {
    /* nothing instanced */
  }

  dispose(game: Game): void {
    game.scene.remove(this.group);
    disposeTree(this.group);
  }
}

export type MarkKind = 'straw' | 'bird' | 'post';

/**
 * A mark on the practice ground: a straw man, a rope-bound post for blows, or
 * the wooden bird on its mast from Drona's lesson.
 */
export class Mark implements Actor {
  readonly side = Side.Kaurava;
  readonly bloodless = true;
  alive = true;
  targetable = false;
  solid: boolean;
  x: number;
  y: number;
  z: number;
  vx = 0;
  vz = 0;
  radius: number;
  height: number;
  hp = 1;
  maxHp = 1;
  /** Arrows that have struck it, and blows it has taken. */
  arrows = 0;
  blows = 0;
  private readonly group = new Group();
  private readonly body: Mesh;
  private wobble = 0;
  private burnT = 0;

  constructor(game: Game, readonly kind: MarkKind, x: number, z: number, yaw = 0, mast = 7) {
    this.x = x;
    this.z = z;
    const ground = heightAt(x, z);
    this.y = ground;
    const shadows = game.spec.shadows;
    if (kind === 'bird') {
      const pole = new Mesh(mastGeometry(mast), PAINT);
      pole.castShadow = shadows;
      this.body = new Mesh(birdGeometry(), PAINT);
      this.body.position.y = mast;
      this.body.scale.setScalar(1.5);
      this.group.add(pole, this.body);
      // only the bird itself can be struck
      this.y = ground + mast;
      this.radius = 0.42;
      this.height = 0.9;
      this.solid = false;
    } else if (kind === 'post') {
      this.body = new Mesh(postGeometry(), PAINT);
      this.group.add(this.body);
      this.radius = 0.32;
      this.height = 1.95;
      this.solid = true;
    } else {
      this.body = new Mesh(strawTargetGeometry(), PAINT);
      this.group.add(this.body);
      this.radius = 0.46;
      this.height = 2.05;
      this.solid = true;
    }
    this.body.castShadow = shadows;
    this.group.position.set(x, ground, z);
    this.group.rotation.y = yaw;
    game.scene.add(this.group);
  }

  onArrow(_hit: ArrowHit, _game: Game): HitResult {
    this.arrows++;
    this.wobble = 1;
    return HitResult.Hit;
  }

  onStrike(_amount: number, _fromX: number, _fromZ: number, _game: Game, byPlayer: boolean): HitResult {
    if (byPlayer) this.blows++;
    this.wobble = 1;
    return HitResult.Hit;
  }

  /** Straw takes fire (the Agneya). It burns for a few breaths and is gone. */
  ignite(): void {
    if (this.kind === 'straw' && this.alive && this.burnT <= 0) this.burnT = 3.4;
  }

  update(dt: number, game: Game): void {
    if (this.burnT > 0) {
      this.burnT -= dt;
      if (Math.random() < dt * 30) game.fx.fire(this.x, this.y + 0.3 + Math.random() * 1.4, this.z, 1, 0.3, 1.3);
      if (Math.random() < dt * 5) game.fx.smoke(this.x, this.y + 2, this.z, 1, 0.3, 2.4);
      this.body.scale.setScalar(0.55 + 0.45 * Math.max(0, this.burnT / 3.4));
      if (this.burnT <= 0) {
        this.alive = false;
        this.solid = false;
        this.group.visible = false;
        game.fx.smoke(this.x, this.y + 0.8, this.z, 6, 0.5, 2.6);
      }
    }
    if (this.wobble <= 0) return;
    this.wobble = Math.max(0, this.wobble - dt * 1.8);
    const a = Math.sin(game.time * 24) * 0.12 * this.wobble;
    if (this.kind === 'bird') this.body.rotation.x = a * 2;
    else this.body.rotation.z = a;
  }

  render(): void {
    /* nothing instanced */
  }

  dispose(game: Game): void {
    game.scene.remove(this.group);
    disposeTree(this.group);
  }
}
