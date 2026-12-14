/**
 * Chapter II. Śara-śayyā: the ninth day, when no one can stand before the
 * grandsire, and the tenth, when Shikhandi goes before Arjuna's car and
 * Bhishma lies down on his bed of arrows (Bhishma Parva).
 */
import { Vector3 } from 'three';
import { poseNamaste } from '../art/anim';
import { CHARIOT_KAURAVA } from '../art/chariot';
import { LOOK_BHISHMA, LOOK_SHIKHANDI } from '../art/figures';
import { HORSE_COLORS } from '../art/horse';
import { PAL } from '../art/palette';
import { clamp } from '../core/math';
import { HitResult, Side } from '../entities/types';
import { heightAt } from '../world/terrain';
import type { ChapterDef } from './Campaign';
import { CAR_BHISHMA, CAR_PANCHALA, EAST, WEST, arrowBed, besideWreck, bossBar, carShot, faceOff, groundDisc } from './common';
import { CHAPTER_META } from './meta';
import type { Script, Story } from './Story';

const META = CHAPTER_META[1]!;
const _v = new Vector3();

// --- 1. The grandsire's storm (the ninth day) ---------------------------------------------

function* storm(s: Story): Script {
  const g = s.game;
  const p = g.player;
  const say = (keys: string, thumbs: string): string => (g.input.touch ? thumbs : keys);

  s.sky('noon');
  s.music('battle');
  const car = s.mounted(-70, 8, EAST);
  s.beginScene();

  const bhishma = s.chariot({
    style: CAR_BHISHMA,
    side: Side.Kaurava,
    x: 46,
    z: -4,
    yaw: WEST,
    horse: HORSE_COLORS.white,
    warrior: LOOK_BHISHMA,
    hp: 900,
    brain: 'none',
    orbit: 44,
    range: 80,
    fireInterval: 3.6,
    volley: 5,
    arrowDamage: 5,
    cruise: 7,
    spread: 0.045,
  });
  bhishma.invulnerable = true;
  bhishma.holdFire = true;

  // His guard, and the men who still stand against him.
  const guard = [
    s.car(Side.Kaurava, CHARIOT_KAURAVA, 12, -34, WEST, { hp: 130, fireInterval: 3.4, brain: 'none' }),
    s.car(Side.Kaurava, CHARIOT_KAURAVA, 12, 30, WEST, { hp: 130, fireInterval: 3.4, orbitDir: -1, brain: 'none' }),
  ];
  const line = [
    ...s.squad({ side: Side.Kaurava, x: -2, z: -2, n: 14, kinds: ['spear', 'sword'], cols: 7, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: 16, z: -2, n: 6, kinds: 'archer', cols: 6, squad: 1, passive: true }),
  ];
  const ours = [
    ...s.squad({ side: Side.Pandava, x: -92, z: -24, n: 10, kinds: ['spear', 'sword'], cols: 5, passive: true }),
    ...s.squad({ side: Side.Pandava, x: -92, z: 34, n: 10, kinds: ['sword', 'archer'], cols: 5, passive: true }),
  ];

  yield* s.titleCard({ ...META, day: 'The ninth day' }, "The Grandsire's Storm");
  s.shot(bhishma.x - 8, 2.7, bhishma.z + 6.5, bhishma.x + 0.4, 2.45, bhishma.z, 36);
  yield* s.fadeIn(1.5);
  yield* s.say(
    'Sanjaya',
    'For nine days the son of Ganga went through the host of the Pandavas as fire goes through dry grass at the end of summer. No one could bear to look at him.',
  );
  carShot(s, car);
  yield* s.krishna('You fight him softly, Partha, because he is the grandsire, and the army is dying of your softness. Break his guard and go at him.');
  s.endScene(1.3);

  // --- the guard
  s.rouse(line);
  s.rouse(ours);
  s.march(ours, 62, 0);
  for (const c of guard) c.brain = 'skirmish';
  bhishma.brain = 'skirmish';
  bhishma.holdFire = false;
  s.objective("Break through Bhishma's guard");
  s.hint(
    say(
      'Press [2] for the Vāyavyāstra: its gale throws men down and sweeps arrows out of the air. [Q] returns to plain arrows.',
      'The second mark on the arrow belt is the Vāyavyāstra: its gale throws men down and sweeps arrows out of the air.',
    ),
  );
  s.spawn(
    (function* (): Script {
      yield* s.wait(16);
      s.hint(null);
    })(),
  );
  yield* s.until(
    () => {
      const men = s.left(1);
      let cars = 0;
      for (const c of guard) if (c.alive) cars++;
      const parts: string[] = [];
      if (men > 0) parts.push(`${men} men`);
      if (cars > 0) parts.push(cars === 1 ? '1 chariot' : `${cars} chariots`);
      s.detail(parts.length > 0 ? `${parts.join('  ·  ')} left` : '');
      return men + cars === 0;
    },
    () => {
      s.slay(1);
      for (const c of guard) s.destroy(c);
    },
  );
  s.hint(null);

  // --- at Bhishma himself
  let glanced = 0;
  s.on('arrowHit', (e) => {
    if (e.byPlayer && e.target === bhishma) glanced++;
  });
  bhishma.fireInterval = 3;
  const tag = s.tag(bhishma, 'Bhishma', 4.6);
  s.objective('Strike at Bhishma');
  s.bark('Krishna', 'The way to him is open. Now, Partha.', 5);
  {
    let t = 0;
    let told = false;
    while (glanced < 5 && t < 40) {
      const dt = yield;
      if (g.hold) continue;
      t += dt;
      if (!told && glanced >= 2) {
        told = true;
        s.bark('Krishna', 'Your arrows fall from him like rain from a rock.', 5);
      }
      if (s.auto && t > 0.4) glanced = 5;
    }
  }
  s.unmark(tag);
  s.objective(null);
  s.hush();

  // --- Krishna breaks his word, almost
  s.truce();
  s.music('silence');
  s.beginScene();
  const cx = clamp(p.x, -200, 110);
  const cz = clamp(p.z, -150, 150);
  faceOff(s, bhishma, cx, cz, 40);
  s.shot(cx + 31, 2.8, cz + 7, cx + 40.4, 2.45, cz, 34);
  yield* s.say(
    'Sanjaya',
    'The arrows of Arjuna fell from the grandsire like rain from a rock, and the army of the Pandavas broke and ran. Then Krishna threw down the reins. He leapt from the car with the whip in his hand and ran at Bhishma on foot.',
  );
  bhishma.warriorPose = (pose) => poseNamaste(pose, 1);
  yield* s.say(
    'Bhishma',
    'Come, come, lotus-eyed one. God of gods, I bow to you. Throw me down today in this great battle: killed by you, I win every good there is.',
  );
  s.shot(cx + 6, 2.5, cz + 3.4, cx - 0.4, 2.15, cz, 34);
  yield* s.say('Sanjaya', 'Arjuna ran after him and caught him in both arms, and at the tenth step he stopped him.');
  yield* s.say(
    'Arjuna',
    'Turn back, Kesava. You swore you would not fight in this war: do not let men call you false for my sake. By my weapons and by the truth, I swear it. I will bring the grandsire down.',
  );
  yield* s.fadeOut(1.2);

  // --- the ninth night, in the camp of the Kurus
  s.sky('dusk');
  s.music('calm');
  bhishma.warriorPose = null;
  bhishma.teleport(300, 8, WEST);
  s.squad({ side: Side.Kaurava, x: 292, z: -2, n: 6, kinds: 'spear', cols: 3, yaw: WEST, passive: true });
  s.shot(283, 4.2, 22, 301, 2.3, 7, 40);
  yield* s.fadeIn(1.5);
  yield* s.say(
    'Sanjaya',
    'That night the five brothers and Krishna put off their armour and their weapons and walked into the camp of the Kurus, to the tent of the grandsire. And they asked him how he might be killed.',
  );
  yield* s.say(
    'Bhishma',
    'While I stand with my bow in my hand, the gods themselves with Indra could not overcome me. But I will not loose an arrow at one who was born a woman, and Shikhandi was. Put Shikhandi before you, Arjuna, and strike me from behind him. I give you leave.',
  );
  yield* s.say(
    'Arjuna',
    "When I was a child I climbed onto his knee, dusty from play, and called him father. 'I am not your father, child,' he said. 'I am your father's father.' How shall I strike him?",
  );
  yield* s.verse('feverGone');
  yield* s.fadeOut(1.5);
}

// --- 2. Shikhandi before you (the tenth day) ------------------------------------------------

function* shikhandi(s: Story): Script {
  const g = s.game;
  const p = g.player;
  /** How close to Shikhandi's car Arjuna must keep. */
  const NEAR = 22;

  s.sky('afternoon');
  s.music('boss');
  const car = s.mounted(-26, 2, EAST);
  s.beginScene();

  const shik = s.chariot({
    style: CAR_PANCHALA,
    side: Side.Pandava,
    x: -8,
    z: -8,
    yaw: EAST,
    horse: HORSE_COLORS.bay,
    warrior: LOOK_SHIKHANDI,
    hp: 400,
    brain: 'none',
    orbit: 21,
    range: 70,
    fireInterval: 1.7,
    arrowDamage: 2,
    cruise: 5.2,
  });
  shik.invulnerable = true;
  shik.targetable = false;
  shik.holdFire = true;

  const bhishma = s.chariot({
    style: CAR_BHISHMA,
    side: Side.Kaurava,
    x: 62,
    z: 0,
    yaw: WEST,
    horse: HORSE_COLORS.white,
    warrior: LOOK_BHISHMA,
    hp: 1000,
    brain: 'none',
    orbit: 34,
    range: 92,
    fireInterval: 2.6,
    volley: 5,
    arrowDamage: 7,
    cruise: 4.4,
    spread: 0.04,
  });
  bhishma.mortal = false;
  bhishma.holdFire = true;
  bhishma.fallVariant = 0;
  bhishma.fallLift = 0.34;
  // "He fell down from his car with his head to the east."
  bhishma.fallYaw = WEST;
  // The arrows that end it are Arjuna's.
  const struck = bhishma.onArrow.bind(bhishma);
  bhishma.onArrow = (hit, game) => (!hit.byPlayer && bhishma.hp < 70 ? HitResult.Blocked : struck(hit, game));
  let fallen = false;
  bhishma.onDefeat = () => {
    fallen = true;
  };

  const ours = [
    ...s.squad({ side: Side.Pandava, x: -40, z: -26, n: 8, kinds: ['spear', 'sword'], cols: 4, passive: true }),
    ...s.squad({ side: Side.Pandava, x: -40, z: 28, n: 8, kinds: ['sword', 'archer'], cols: 4, passive: true }),
  ];
  const theirs = [
    ...s.squad({ side: Side.Kaurava, x: 84, z: -24, n: 8, kinds: ['spear', 'sword'], cols: 4, squad: 2, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: 84, z: 26, n: 8, kinds: ['sword', 'archer'], cols: 4, squad: 2, passive: true }),
  ];

  yield* s.titleCard(META, 'Shikhandi Before You');
  s.shot(shik.x - 8, 2.5, shik.z - 5.5, shik.x + 6, 2.2, shik.z + 2.5, 38);
  yield* s.fadeIn(1.5);
  yield* s.say('Sanjaya', 'On the tenth day Shikhandi of the Panchalas drove out before the car of Arjuna, and Arjuna came on behind.');
  carShot(s, car);
  yield* s.krishna(
    'Keep beside Shikhandi, Partha. The grandsire will not shoot where Shikhandi stands. Away from that car, nothing you loose will touch him, and all that he looses will find you.',
  );
  yield* s.verse('uncut');
  s.endScene(1.3);

  // --- the duel
  s.rouse(ours);
  s.rouse(theirs);
  s.march(ours, 40, 0);
  s.march(theirs, -40, 0);
  shik.brain = 'skirmish';
  shik.fixedTarget = bhishma;
  shik.holdFire = false;
  bhishma.brain = 'skirmish';
  bhishma.fixedTarget = p;
  const stopBar = bossBar(s, 'Bhishma', 'भीष्म', bhishma, 'bhishma');
  const tag = s.tag(shik, 'Shikhandi', 4.4);
  s.objective('Bring down the grandsire', 'Fight from beside Shikhandi');

  let wasNear: boolean | null = null;
  let ringT = 0;
  let waveT = 26;
  let autoT = 0;
  let spoke = false;
  while (!fallen) {
    const dt = yield;
    if (g.hold) continue;
    const near = Math.hypot(p.x - shik.x, p.z - shik.z) < NEAR;
    bhishma.holdFire = near;
    bhishma.invulnerable = !near;
    if (near !== wasNear) {
      wasNear = near;
      s.hint(
        near
          ? 'Bhishma has lowered his bow. Loose!'
          : 'Too far from Shikhandi: Bhishma shoots, and your arrows cannot touch him. Drive back inside the ring.',
      );
      ringT = 0;
    }
    ringT -= dt;
    if (ringT <= 0) {
      ringT = near ? 1.6 : 0.8;
      g.fx.ring(shik.x, heightAt(shik.x, shik.z), shik.z, NEAR, near ? PAL.gold : 0xffffff, 1.1, near ? 0.3 : 0.65);
    }
    if (!spoke && bhishma.hp < bhishma.maxHp * 0.5) {
      spoke = true;
      s.bark('Bhishma', 'These arrows that come in one long line and bite like the cold of winter: these are Arjuna\'s arrows. These are not Shikhandi\'s.', 7);
    }
    // fresh men come up to cover the grandsire
    waveT -= dt;
    if (waveT <= 0) {
      waveT = 24;
      if (s.left(2) < 7) {
        const a = Math.atan2(bhishma.x - p.x, bhishma.z - p.z) + (Math.random() < 0.5 ? 0.5 : -0.5);
        const wx = clamp(bhishma.x + Math.sin(a) * 30, -310, 310);
        const wz = clamp(bhishma.z + Math.cos(a) * 30, -215, 215);
        s.squad({ side: Side.Kaurava, x: wx, z: wz, n: 6, kinds: ['sword', 'spear', 'archer'], cols: 3, squad: 2, yaw: a + Math.PI, goalX: p.x, goalZ: p.z });
      }
    }
    if (s.auto) {
      autoT += dt;
      if (autoT > 0.4) s.destroy(bhishma);
    }
  }
  stopBar();
  s.unmark(tag);
  s.objective(null);
  s.hint(null);
  s.hush();

  // --- he falls
  s.truce();
  s.music('lament');
  yield* s.wait(0.5);
  s.beginScene();
  bhishma.destroy(g, true);
  g.keepWreck(bhishma);
  bhishma.fallSpot(_v);
  const bx = _v.x;
  const bz = _v.z;
  // every view of him is taken from the open side, with the wreck behind
  const by = besideWreck(bhishma, bx, bz);
  s.scenery(arrowBed(bx, bz, 1.35, 30, 1010));
  const [w1x, w1z] = by(7, 4.5);
  s.shot(w1x, 2.4, w1z, bx, 0.7, bz, 38);
  yield* s.wait(1.4);
  s.sky('sunset');
  yield* s.say(
    'Sanjaya',
    'A little before sunset he fell from his car with his head to the east. So thick did the arrows stand in him that his body did not touch the earth.',
  );
  yield* s.say('Sanjaya', 'The fighting stopped. The warriors of both hosts laid down their arms and came and stood around him.');
  const [w2x, w2z] = by(3.6, -2.6);
  s.shot(w2x, 1.5, w2z, bx, 0.6, bz, 34);
  yield* s.say('Bhishma', 'My head hangs down. Give me a pillow.');
  yield* s.say(
    'Sanjaya',
    "The kings ran and brought pillows, soft and fine. The grandsire laughed. 'These do not belong on a hero's bed. Arjuna, my child, give me a pillow fit for where I lie.'",
  );

  // --- the pillow
  const [kx, kz] = by(17, 7);
  car.teleport(kx, kz, Math.atan2(bx - kx, bz - kz));
  const [sx, sz] = by(8.5, 2.5);
  s.place(sx, sz, Math.atan2(bx - sx, bz - sz));
  s.rules({ astras: false, roll: false, strike: false, conch: false, mount: false, dismount: false, drive: false });
  p.select(null);
  s.endScene(1.4);
  let phase = 1;
  let pillow = 0;
  let water: { x: number; z: number } | null = null;
  s.on('arrowLanded', (e) => {
    if (!e.byPlayer) return;
    const d = Math.hypot(e.x - bx, e.z - bz);
    if (phase === 1 && d < 3.6) pillow++;
    else if (phase === 2 && d < 5.5) {
      if (e.draw >= 0.9) water = { x: e.x, z: e.z };
      else s.toast('Draw Gandiva to the full');
    }
  });
  const mark = s.marker(bx, bz, 'The grandsire', { pillar: false, lift: 2.2 });
  s.objective("Give the grandsire a warrior's pillow", '0 / 3');
  s.hint('Loose three arrows into the earth beneath his head.');
  yield* s.until(
    () => {
      s.detail(`${Math.min(3, pillow)} / 3`);
      return pillow >= 3;
    },
    () => {
      pillow = 3;
    },
  );
  g.audio.bell();
  phase = 0;
  s.objective(null);
  s.hint(null);
  s.beginScene();
  s.shot(w2x, 1.5, w2z, bx, 0.6, bz, 34);
  yield* s.say(
    'Bhishma',
    'This is a pillow that becomes my bed. So should a kshatriya sleep on the field. I shall lie here until the sun turns north.',
  );
  yield* s.say('Bhishma', 'My body burns with these arrows, and my mouth is dry. Give me water, Arjuna.');
  s.endScene(1.2);

  // --- the water
  const [springX, springZ] = by(1.7, 0.6);
  phase = 2;
  s.objective('Bring water out of the earth for him');
  s.hint('Draw Gandiva to the full and strike the ground at his side.');
  yield* s.until(
    () => water !== null,
    () => {
      water = { x: springX, z: springZ };
    },
  );
  phase = 0;
  s.unmark(mark);
  s.objective(null);
  s.hint(null);
  const spring = water ?? { x: springX, z: springZ };
  const wy = heightAt(spring.x, spring.z);
  s.scenery(groundDisc(spring.x, spring.z, 1.5, PAL.water, 0.5));
  g.audio.hiss(spring.x, spring.z);
  s.spawn(
    (function* (): Script {
      let t = 0;
      let next = 0;
      while (t < 7) {
        const dt = yield;
        if (g.hold) continue;
        t += dt;
        next -= dt;
        if (next <= 0) {
          next = 0.06;
          g.fx.splash(spring.x, wy, spring.z, 5, 8.5, 0.18);
        }
      }
    })(),
  );
  s.beginScene();
  const [w3x, w3z] = by(6.5, -4);
  s.shot(w3x, 1.8, w3z, (bx + spring.x) / 2, 0.9, (bz + spring.z) / 2, 36);
  yield* s.say(
    'Sanjaya',
    "Arjuna set the weapon of Parjanya, the rain, to his string and pierced the earth close beside the grandsire. A jet of water rose, cool and pure and sweet, and Bhishma drank.",
  );
  yield* s.verse('comeAndGo');
  yield* s.verse('garments');
  yield* s.say('Sanjaya', 'Fifty-eight nights he would lie there, waiting for the sun to turn north. And on the eleventh day Drona took command.');
  yield* s.fadeOut(1.6);
}

export const CHAPTER_2: ChapterDef = {
  stages: [
    { name: "The Grandsire's Storm", run: storm },
    { name: 'Shikhandi Before You', run: shikhandi },
  ],
};
