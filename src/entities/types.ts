import type { AstraId } from '../combat/astras';
import type { Game } from '../core/Game';

/** The two hosts. */
export const Side = { Pandava: 0, Kaurava: 1 } as const;
export type Side = (typeof Side)[keyof typeof Side];

export function otherSide(side: Side): Side {
  return side === Side.Pandava ? Side.Kaurava : Side.Pandava;
}

/** What an arrow tells the thing it has struck. */
export interface ArrowHit {
  /** Point of impact. */
  x: number;
  y: number;
  z: number;
  /** Horizontal direction of travel (unit length). */
  dirX: number;
  dirZ: number;
  damage: number;
  /** How far the bow was drawn, 0..1. */
  draw: number;
  byPlayer: boolean;
  astra: AstraId | null;
  /** Height of the impact above the target's base as a fraction of its height. */
  heightFrac: number;
}

/** How a strike ended, for hit markers and sounds. */
export const HitResult = { None: 0, Hit: 1, Critical: 2, Blocked: 3, Kill: 4 } as const;
export type HitResult = (typeof HitResult)[keyof typeof HitResult];

/** Anything that can be struck: an upright cylinder standing on (x, y, z). */
export interface Hittable {
  readonly side: Side;
  alive: boolean;
  /** False while the AI must ignore it (cutscenes, display pieces). */
  targetable: boolean;
  x: number;
  y: number;
  z: number;
  /** Horizontal velocity, used by archers to lead their shots. */
  vx: number;
  vz: number;
  radius: number;
  height: number;
  /** Wood, straw or cloth: an arrow raises dust from it, not blood. */
  readonly bloodless?: boolean;
  onArrow(hit: ArrowHit, game: Game): HitResult;
  /** A blow at close quarters, a trampling, a blast: anything that is not an arrow. */
  onStrike(amount: number, fromX: number, fromZ: number, game: Game, byPlayer: boolean): HitResult;
}

/** A thing in the world that is not a rank-and-file soldier: chariot, elephant, standard, target. */
export interface Actor extends Hittable {
  hp: number;
  maxHp: number;
  /** Heavy things shove soldiers and the player aside. */
  solid: boolean;
  update(dt: number, game: Game): void;
  /** Draw instanced parts (soldier crew, horses, blob shadows). */
  render(game: Game): void;
  dispose(game: Game): void;
}
