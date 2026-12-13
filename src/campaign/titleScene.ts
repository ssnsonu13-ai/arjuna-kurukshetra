/** The quiet scene behind the title menu: the Pandava camp before sunrise. */
import { poseIdle } from '../art/anim';
import { clamp } from '../core/math';
import { Side } from '../entities/types';
import { PLACES } from '../world/Battlefield';
import { heightAt } from '../world/terrain';
import type { Script, Story } from './Story';

export function* titleScene(s: Story): Script {
  const g = s.game;
  const at = PLACES.campChariot;
  s.sky('dawn');
  s.music('calm');
  const car = s.arjunaCar(at.x, at.z, at.yaw);
  // Arjuna stands a little ahead of the car, looking east to where the Kaurava host waits.
  s.place(at.x + 7.5, at.z + 3.2, Math.PI / 2);
  const p = g.player;
  p.frozen = true;
  p.targetable = false;
  p.invulnerable = true;
  p.poseOverride = (pose, t) => poseIdle(pose, t, 'bow');
  // a guard of honour, drawn up along the road out of camp
  s.squad({ side: Side.Pandava, x: at.x + 16, z: at.z - 9, n: 10, kinds: ['spear', 'sword'], cols: 5, yaw: 0, passive: true });
  s.squad({ side: Side.Pandava, x: at.x + 16, z: at.z + 13, n: 10, kinds: ['spear', 'sword'], cols: 5, yaw: Math.PI, passive: true });
  g.hud.setFade(0);

  const cx = (car.x + p.x) / 2;
  const cz = (car.z + p.z) / 2;
  const ground = heightAt(cx, cz);
  let t = 0;
  let first = true;
  for (;;) {
    // a slow arc from behind the chariot round to the hero's shoulder, and back
    const a = -2.33 + Math.sin(t * 0.045) * 0.85;
    const r = 15.5 + Math.sin(t * 0.03) * 2.5;
    const px = cx + Math.sin(a) * r;
    const pz = cz + Math.cos(a) * r;
    const py = Math.max(heightAt(px, pz) + 0.7, ground + 2.3 + Math.sin(t * 0.05) * 0.5);
    // The menu stands in the middle of the screen, so on a wide screen look a little to the
    // left of the car and the hero: that sets them in the right-hand third, clear of the buttons.
    const fx = cx - px;
    const fz = cz - pz;
    const flen = Math.hypot(fx, fz) || 1;
    const wide = clamp((g.camera.aspect - 1) / 0.78, 0, 1);
    const aside = r * 0.3 * wide;
    const lx = cx + 2 + (fz / flen) * aside;
    const lz = cz - (fx / flen) * aside;
    if (first) {
      g.rig.setShot(px, py, pz, lx, ground + 1.7, lz, 42, 0);
      first = false;
    } else g.rig.moveShot(px, py, pz, lx, ground + 1.7, lz);
    t += yield;
  }
}
