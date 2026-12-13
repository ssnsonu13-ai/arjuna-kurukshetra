import type { AstraId } from '../combat/astras';
import type { Actor, HitResult, Hittable, Side } from '../entities/types';
import type { Unit } from '../entities/Units';

/** Things that happen in the world which the campaign scripts, HUD and audio listen for. */
export interface GameEvents {
  /** A soldier, chariot or elephant has fallen. */
  kill: { unit: Unit | null; actor: Actor | null; side: Side; byPlayer: boolean; x: number; y: number; z: number };
  /** An arrow has struck something that can be hurt. */
  arrowHit: { target: Hittable; result: HitResult; byPlayer: boolean; x: number; y: number; z: number };
  /** An arrow has come down in the earth. */
  arrowLanded: { x: number; y: number; z: number; byPlayer: boolean; draw: number };
  /** Arjuna has loosed. */
  shot: { astra: AstraId | null; draw: number };
  /** An astra has burst. */
  astra: { id: AstraId; x: number; y: number; z: number; byPlayer: boolean };
  conch: { x: number; z: number };
  roll: { x: number; z: number };
  strike: { hits: number };
  mount: { x: number; z: number };
  dismount: { x: number; z: number };
  hurt: { amount: number };
  standardDown: { x: number; z: number };
}
