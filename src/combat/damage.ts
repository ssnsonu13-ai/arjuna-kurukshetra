/** Damage rules. Pure functions so the balance can be unit tested. */

/** Damage of a plain arrow for a draw of 0..1: a full draw hits three times as hard as a snap-shot. */
export function arrowDamage(draw: number): number {
  const d = Math.min(1, Math.max(0, draw));
  return 14 + 30 * d * d;
}

export interface ArrowHitInput {
  /** Base damage already scaled by draw / astra. */
  base: number;
  /** How far the bow was drawn, 0..1. */
  draw: number;
  /** Struck the head (the top of the body). */
  head: boolean;
  /** The target carries a shield. */
  shield: boolean;
  /** The arrow came from the target's front. */
  frontal: boolean;
  /** The target is asleep, bewildered or knocked down and cannot defend. */
  helpless: boolean;
}

export interface ArrowHitResult {
  damage: number;
  blocked: boolean;
  critical: boolean;
}

/** A shield turns a weakly drawn arrow that arrives from the front. */
export const SHIELD_PIERCE_DRAW = 0.7;
export const HEAD_MULTIPLIER = 1.8;
export const HELPLESS_MULTIPLIER = 1.5;

export function resolveArrowHit(input: ArrowHitInput): ArrowHitResult {
  if (input.shield && input.frontal && !input.helpless && input.draw < SHIELD_PIERCE_DRAW) {
    return { damage: 0, blocked: true, critical: false };
  }
  let damage = input.base;
  if (input.head) damage *= HEAD_MULTIPLIER;
  if (input.helpless) damage *= HELPLESS_MULTIPLIER;
  return { damage, blocked: false, critical: input.head };
}

/** Blast falloff: full strength at the centre, none at the rim. */
export function falloff(distance: number, radius: number): number {
  if (radius <= 0 || distance >= radius) return 0;
  const u = 1 - distance / radius;
  return u * (2 - u); // eases out, so most of the circle still hurts
}

/** Share of loosed arrows that found a foe, 0..1. */
export function accuracy(hits: number, shots: number): number {
  if (shots <= 0) return 0;
  return Math.min(1, Math.max(0, hits / shots));
}

/** True when `facingYaw` (forward = sin, cos) looks toward the direction the hit came from. */
export function isFrontal(facingYaw: number, fromDx: number, fromDz: number): boolean {
  const len = Math.sqrt(fromDx * fromDx + fromDz * fromDz);
  if (len < 1e-6) return true;
  const fx = Math.sin(facingYaw);
  const fz = Math.cos(facingYaw);
  return (fx * fromDx + fz * fromDz) / len > 0.35;
}
