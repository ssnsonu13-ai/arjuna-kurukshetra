import { Mesh, type Object3D } from 'three';
import type { Game } from '../core/Game';
import type { Hittable } from './types';
import { Side } from './types';

/** Free the geometries under an object (materials are shared and are left alone). */
export function disposeTree(root: Object3D): void {
  root.traverse((o) => {
    if (o instanceof Mesh) o.geometry.dispose();
  });
}

/** Whom a chariot or an elephant of `side` should go for, from a point. */
export function pickFoe(game: Game, side: Side, x: number, z: number, range: number): Hittable | null {
  let best: Hittable | null = null;
  let bd = range * range;
  if (side === Side.Kaurava) {
    const p = game.player;
    if (p.alive && p.targetable) {
      const dx = p.x - x;
      const dz = p.z - z;
      // the great warriors seek out Arjuna
      const d2 = (dx * dx + dz * dz) * 0.3;
      if (d2 < bd) {
        bd = d2;
        best = p;
      }
    }
  }
  for (const u of game.units.list) {
    if (!u.alive || u.side === side || !u.targetable) continue;
    const dx = u.x - x;
    const dz = u.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bd) {
      bd = d2;
      best = u;
    }
  }
  for (const c of game.actors) {
    if (!c.alive || c.side === side || !c.targetable) continue;
    const dx = c.x - x;
    const dz = c.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bd) {
      bd = d2;
      best = c;
    }
  }
  return best;
}
