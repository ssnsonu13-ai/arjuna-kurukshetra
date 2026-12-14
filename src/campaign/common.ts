/** Things the chapter scripts share: the great warriors' cars, and a few common turns of play. */
import { CircleGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { CHARIOT_PANDAVA, type ChariotStyle } from '../art/chariot';
import { LOOK_BHISHMA, type Look } from '../art/figures';
import { PAL } from '../art/palette';
import { arrowLitterGeometry } from '../art/props';
import { PAINT } from '../art/rig';
import type { Pose } from '../art/skeleton';
import type { AstraId } from '../combat/astras';
import { GRAVITY, solveLaunch } from '../combat/ballistics';
import type { Game } from '../core/Game';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import type { Chariot } from '../entities/Chariot';
import type { Elephant } from '../entities/Elephant';
import { HitResult, Side, type Actor } from '../entities/types';
import type { PortraitId } from '../ui/paintings';
import { FIELD, heightAt } from '../world/terrain';
import type { Script, Story } from './Story';

const _a = new Vector3();
const _b = new Vector3();

// Headings: a figure with yaw 0 faces south (+Z).
export const EAST = Math.PI / 2;
export const WEST = -Math.PI / 2;
export const SOUTH = 0;
export const NORTH = Math.PI;

// --- the cars of the great warriors ------------------------------------------------
// Cars and banners follow the epic where it describes them: Bhishma's car of
// silver under a white umbrella and the palmyra, Drona's golden car and altar,
// the elephant-rope of Karna, the silver boar of Jayadratha.

export const CAR_BHISHMA: ChariotStyle = {
  body: 0xdcd8cc,
  trim: PAL.silver,
  rail: 0xb9bcc4,
  wheel: 0x7a7468,
  emblem: 'palmyra',
  team: 4,
  parasol: true,
};

export const CAR_DRONA: ChariotStyle = {
  body: 0xc79a3a,
  trim: PAL.gold,
  rail: PAL.goldDeep,
  wheel: 0x5a3a20,
  emblem: 'altar',
  team: 4,
};

export const CAR_KARNA: ChariotStyle = {
  body: 0x3a2f2a,
  trim: PAL.gold,
  rail: PAL.bronze,
  wheel: 0x2e2622,
  emblem: 'rope',
  team: 4,
};

export const CAR_JAYADRATHA: ChariotStyle = {
  body: 0x4a4d55,
  trim: PAL.silver,
  rail: PAL.iron,
  wheel: 0x2e2e33,
  emblem: 'boar',
  team: 4,
  parasol: true,
};

export const CAR_TRIGARTA: ChariotStyle = {
  body: 0x2f4f52,
  trim: PAL.gold,
  rail: PAL.peacock,
  wheel: 0x2a2f2f,
  emblem: 'trigarta',
  team: 2,
};

export const CAR_PANCHALA: ChariotStyle = { ...CHARIOT_PANDAVA, team: 4 };

/**
 * Drona, the teacher: "full five and eighty years of age, dark in hue and with
 * white locks descending to his ears"; in white, as he came to the tournament.
 */
export const LOOK_DRONA: Look = {
  ...LOOK_BHISHMA,
  skin: PAL.skinDark,
  armor: PAL.bronze,
  sash: PAL.saffronDeep,
  trim: PAL.goldDeep,
  headgear: 'topknot',
  headgearColor: PAL.hairGrey,
  jewels: false,
  uttariya: PAL.white,
};

// --- small actors ---------------------------------------------------------------------

/**
 * A stage-hand: something a script wants drawn or stepped every frame (horses
 * at rest, a tableau) that nobody can fight or strike.
 */
export class Prop implements Actor {
  readonly side = Side.Pandava;
  alive = true;
  targetable = false;
  solid = false;
  y: number;
  vx = 0;
  vz = 0;
  radius = 0.01;
  height = 0.01;
  hp = 1;
  maxHp = 1;

  constructor(
    public x: number,
    public z: number,
    private readonly draw: (game: Game) => void,
    private readonly step: ((dt: number, game: Game) => void) | null = null,
  ) {
    this.y = heightAt(x, z);
  }

  onArrow(): HitResult {
    return HitResult.None;
  }

  onStrike(): HitResult {
    return HitResult.None;
  }

  update(dt: number, game: Game): void {
    this.step?.(dt, game);
  }

  render(game: Game): void {
    this.draw(game);
  }

  dispose(): void {
    /* nothing of its own */
  }
}

/** A flat disc on the ground: a pool of water, a scorched patch. */
export function groundDisc(x: number, z: number, radius: number, color: number, opacity: number): Mesh {
  const geo = new CircleGeometry(radius, 40);
  geo.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geo, new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: true }));
  mesh.position.set(x, heightAt(x, z) + 0.12, z);
  mesh.renderOrder = 2;
  return mesh;
}

/** Arrows standing thick in the earth around a point (Bhishma's bed). */
export function arrowBed(x: number, z: number, radius: number, clumps: number, seed: number): Group {
  const rng = new Rng(seed);
  const group = new Group();
  for (let i = 0; i < clumps; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = Math.sqrt(rng.next()) * radius;
    const px = x + Math.sin(a) * d;
    const pz = z + Math.cos(a) * d;
    // life-size shafts, close set: he must be seen lying on them
    const mesh = new Mesh(arrowLitterGeometry(rng, rng.int(5, 9), 0.72, 0.9), PAINT);
    mesh.position.set(px, heightAt(px, pz), pz);
    mesh.rotation.y = rng.range(0, 6);
    group.add(mesh);
  }
  return group;
}

/** A fence of arrows standing in a ring (the hall of arrows Arjuna raised for his horses). */
export function arrowRing(x: number, z: number, radius: number, clumps: number, seed: number): Group {
  const rng = new Rng(seed);
  const group = new Group();
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * Math.PI * 2 + rng.range(-0.05, 0.05);
    const d = radius + rng.range(-0.3, 0.3);
    const px = x + Math.sin(a) * d;
    const pz = z + Math.cos(a) * d;
    const mesh = new Mesh(arrowLitterGeometry(rng, rng.int(6, 9)), PAINT);
    mesh.position.set(px, heightAt(px, pz), pz);
    mesh.rotation.y = rng.range(0, 6);
    group.add(mesh);
  }
  return group;
}

// --- turns of play -----------------------------------------------------------------------

/**
 * Show a great warrior's name and strength at the top of the screen until `stop` is called. `painted`
 * names his portrait, where the game has one of him, and his face is set beside his name.
 */
export function bossBar(s: Story, name: string, deva: string, who: { hp: number; maxHp: number }, painted?: PortraitId): () => void {
  const hud = s.game.hud;
  let on = true;
  hud.setBoss(name, deva, painted);
  hud.setBossFrac(who.hp / who.maxHp);
  s.spawn(
    (function* (): Script {
      while (on) {
        hud.setBossFrac(who.hp / who.maxHp);
        yield;
      }
    })(),
  );
  return () => {
    on = false;
    hud.setBoss(null);
  };
}

/**
 * The one arrow that ends a duel. Until Gandiva is drawn to the full nothing
 * touches the target; the first full-drawn arrow of Arjuna's that reaches it
 * ends the wait. With `seconds` the chance passes, and the script should then
 * check `s.failed`.
 */
export function* finalShot(
  s: Story,
  target: Chariot | Elephant,
  opts: { seconds?: number; meter?: string; failTitle?: string; failText?: string } = {},
): Script {
  const hud = s.game.hud;
  let struck = false;
  target.invulnerable = false;
  target.targetable = false;
  target.onArrow = (hit) => {
    if (!hit.byPlayer) return HitResult.None;
    if (hit.draw >= 0.9) {
      struck = true;
      return HitResult.Critical;
    }
    s.toast('Draw Gandiva to the full');
    return HitResult.Blocked;
  };
  target.onStrike = () => HitResult.None;
  const total = opts.seconds ?? 0;
  let left = total;
  let since = 0;
  while (!struck) {
    const dt = yield;
    if (s.failed) return;
    if (s.game.hold) continue;
    since += dt;
    if (s.auto && since > 0.4) struck = true;
    if (total > 0) {
      left -= dt;
      if (opts.meter) hud.setMeter(opts.meter, left / total);
      if (left <= 0) {
        s.fail(opts.failTitle ?? 'The moment has passed', opts.failText ?? 'The arrow was not loosed in time.');
        return;
      }
    }
  }
  if (opts.meter) hud.setMeter(null);
}

/**
 * An enemy's astra: an arrow lobbed from `from` to burst at (tx, tz). It is
 * the same weapon the player has, with the sides exchanged.
 */
export function enemyAstra(s: Story, from: Chariot, id: AstraId, tx: number, tz: number, color: number): void {
  const g = s.game;
  const ox = from.x;
  const oy = from.y + 2.4;
  const oz = from.z;
  const dir = { x: 0, y: 0, z: 1 };
  const speed = 44;
  solveLaunch(ox, oy, oz, tx, heightAt(tx, tz), tz, speed, GRAVITY, dir);
  g.arrows.spawn(ox + dir.x * 1.2, oy + dir.y * 1.2, oz + dir.z * 1.2, dir.x, dir.y, dir.z, speed, {
    side: Side.Kaurava,
    byPlayer: false,
    damage: 6,
    draw: 1,
    astra: id,
    trail: true,
    color,
  });
  g.audio.twang(ox, oz, 1);
  g.audio.astraLoose();
}

/**
 * A close shot of the men in a car, from ahead and off to one side so that the
 * team does not stand in the way. `side` is 1 for the car's left, -1 for its right.
 */
export function carShot(s: Story, car: Chariot, side: 1 | -1 = -1, fov = 34, ahead = 2.2, out = 6.4): void {
  car.local(side * out, 0, ahead, _a);
  car.local(0, 0, -0.5, _b);
  s.shot(_a.x, 2.55, _a.z, _b.x, 2.15, _b.z, fov);
}

/**
 * Shots of a man lying beside the wreck of his car, taken from the open side so
 * that the wreck stands behind him and not in front. Returns a function that maps
 * (away from the wreck, across) in metres to a point on the ground.
 */
export function besideWreck(wreck: { x: number; z: number }, bx: number, bz: number): (away: number, across: number) => [number, number] {
  let ux = bx - wreck.x;
  let uz = bz - wreck.z;
  const l = Math.hypot(ux, uz) || 1;
  ux /= l;
  uz /= l;
  return (away, across) => [
    clamp(bx + ux * away - uz * across, FIELD.minX + 6, FIELD.maxX - 6),
    clamp(bz + uz * away + ux * across, FIELD.minZ + 6, FIELD.maxZ - 6),
  ];
}

/** How far a thing is from Arjuna, on the ground. */
export function distToHero(g: Game, a: { x: number; z: number }): number {
  return Math.hypot(a.x - g.player.x, a.z - g.player.z);
}

/** Put Arjuna's car and another face to face for a story scene, `gap` metres apart on an east-west line. */
export function faceOff(s: Story, other: Chariot, x: number, z: number, gap: number): void {
  const g = s.game;
  const car = g.car;
  if (car) {
    car.sink = 0;
    car.teleport(x, z, EAST);
  }
  other.sink = 0;
  other.tilt = 0;
  other.teleport(x + gap, z, WEST);
}

// --- poses for story scenes --------------------------------------------------------------

/** Bent to a wheel that will not come free. */
export function poseHeave(p: Pose, t: number): void {
  const strain = Math.sin(t * 2.2) * 0.04;
  p.y = -0.32;
  p.lean = 0.5 + strain;
  p.torsoPitch = 0.55 + strain;
  p.headPitch = -0.2;
  p.lHip = 0.9;
  p.rHip = 0.35;
  p.lKnee = 1.3;
  p.rKnee = 0.9;
  p.lFlex = 0.85;
  p.rFlex = 0.85;
  p.lElbow = 0.5 + strain * 2;
  p.rElbow = 0.5 + strain * 2;
  p.lAbd = 0.2;
  p.rAbd = 0.2;
}

/** A hand flung up to stop a blow, or to ask for a moment. */
export function poseHalt(p: Pose): void {
  p.rFlex = 1.9;
  p.rAbd = 0.35;
  p.rElbow = 0.5;
  p.headPitch = -0.15;
  p.lFlex = 0.3;
  p.lElbow = 0.6;
  p.lean = -0.06;
}
