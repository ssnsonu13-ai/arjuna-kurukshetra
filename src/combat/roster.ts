/**
 * The rank and file: what each kind of soldier can take and deal.
 * Kept apart from the soldiers themselves so the balance can be unit tested.
 */

export type UnitKind = 'sword' | 'spear' | 'archer' | 'rider';

export interface KindStats {
  hp: number;
  speed: number;
  /** Reach of a blow, or range of a bow. */
  reach: number;
  damage: number;
  /** Seconds for one blow (or to draw and aim). */
  swing: number;
  /** Distance at which a foe is noticed. */
  aggro: number;
  radius: number;
  height: number;
}

export const UNIT_STATS: Readonly<Record<UnitKind, KindStats>> = {
  sword: { hp: 40, speed: 4.4, reach: 1.5, damage: 7, swing: 0.9, aggro: 24, radius: 0.42, height: 1.82 },
  spear: { hp: 44, speed: 4.1, reach: 2.0, damage: 8, swing: 1.05, aggro: 24, radius: 0.42, height: 1.82 },
  archer: { hp: 30, speed: 3.9, reach: 44, damage: 6, swing: 1.2, aggro: 56, radius: 0.42, height: 1.82 },
  rider: { hp: 55, speed: 9.6, reach: 2.7, damage: 10, swing: 1.0, aggro: 70, radius: 0.85, height: 2.55 },
};

/** Most foot soldiers that may be swinging at the hero at once. */
export const MAX_MELEE_ON_HERO = 2;
/** Most archers that may be drawing on the hero at once. */
export const MAX_AIM_ON_HERO = 3;
