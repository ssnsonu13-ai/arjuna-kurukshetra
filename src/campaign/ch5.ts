/**
 * Chapter V. Karṇa-vadha: the seventeenth day. The two bowmen meet; the
 * serpent arrow takes Indra's diadem; the earth takes the wheel of Karna's
 * car (Karna Parva).
 */
import { Vector3 } from 'three';
import { LOOK_KARNA, LOOK_SHALYA } from '../art/figures';
import { HORSE_COLORS } from '../art/horse';
import { VIJAYA } from '../art/weapons';
import { clamp } from '../core/math';
import type { Chariot } from '../entities/Chariot';
import { Side } from '../entities/types';
import { heightAt } from '../world/terrain';
import type { ChapterDef } from './Campaign';
import { CAR_KARNA, EAST, WEST, besideWreck, bossBar, carShot, enemyAstra, faceOff, finalShot, poseHalt, poseHeave } from './common';
import { CHAPTER_META } from './meta';
import type { Script, Story } from './Story';

const META = CHAPTER_META[4]!;
const _v = new Vector3();

/** Karna, with Shalya of Madra at the reins. */
function karnaCar(s: Story, x: number, z: number): Chariot {
  const karna = s.chariot({
    style: CAR_KARNA,
    side: Side.Kaurava,
    x,
    z,
    yaw: WEST,
    horse: HORSE_COLORS.white,
    driver: LOOK_SHALYA,
    warrior: LOOK_KARNA,
    bow: VIJAYA,
    hp: 1500,
    brain: 'none',
    orbit: 32,
    range: 92,
    fireInterval: 2.6,
    volley: 3,
    arrowDamage: 6,
    cruise: 9.5,
    spread: 0.036,
  });
  karna.mortal = false;
  karna.holdFire = true;
  return karna;
}

/** The two hosts, drawn back to watch. */
function watchers(s: Story, x: number, z: number): void {
  s.squad({ side: Side.Pandava, x: x - 74, z: z - 24, n: 10, kinds: ['spear', 'sword'], cols: 5, passive: true });
  s.squad({ side: Side.Pandava, x: x - 74, z: z + 26, n: 10, kinds: ['sword', 'archer'], cols: 5, passive: true });
  s.squad({ side: Side.Kaurava, x: x + 74, z: z - 24, n: 10, kinds: ['spear', 'sword'], cols: 5, passive: true });
  s.squad({ side: Side.Kaurava, x: x + 74, z: z + 26, n: 10, kinds: ['sword', 'archer'], cols: 5, passive: true });
}

/**
 * Karna's greater weapons, loosed for as long as `on()` holds: fire called
 * down where Arjuna is going, and now and then a whole storm of arrows.
 */
function* karnaAstras(s: Story, karna: Chariot, on: () => boolean, every: number): Script {
  const g = s.game;
  const p = g.player;
  let fireT = every * 0.6;
  let stormT = every * 1.2;
  let warned = 0;
  while (on()) {
    const dt = yield;
    if (g.hold || p.frozen || !karna.alive || karna.holdFire) continue;
    fireT -= dt;
    stormT -= dt;
    if (fireT <= 0) {
      fireT = every * (0.85 + Math.random() * 0.3);
      // where he will be in a moment, if he holds his course
      const tx = clamp(p.x + p.vx * 0.8, -320, 320);
      const tz = clamp(p.z + p.vz * 0.8, -225, 225);
      enemyAstra(s, karna, 'agneya', tx, tz, 0xff8a3c);
      g.fx.ring(tx, heightAt(tx, tz), tz, 7, 0xff8a3c, 1, 0.75);
      if (warned < 2) {
        warned++;
        s.bark('Krishna', warned === 1 ? 'He calls down fire. Keep the horses moving!' : 'Fire again. The Vāruṇa drowns it, Partha.', 4.5);
      }
    }
    if (stormT <= 0) {
      stormT = every * (1.3 + Math.random() * 0.4);
      karna.fireAt(p, g, 9, 6);
      if (warned === 2) {
        warned++;
        s.bark('Krishna', 'A storm of arrows: the Vāyavya will sweep it from the air.', 4.5);
      }
    }
  }
}

// --- 1. The two bowmen ---------------------------------------------------------------------------

function* bowmen(s: Story): Script {
  const g = s.game;
  const p = g.player;

  s.sky('noon');
  s.music('silence');
  const car = s.mounted(-22, 0, EAST);
  s.beginScene();
  const karna = karnaCar(s, 22, 0);
  watchers(s, 0, 0);
  let down = false;
  karna.onDefeat = () => {
    down = true;
  };

  yield* s.titleCard(META, 'The Two Bowmen');
  s.shot(0, 3.4, 41, 0, 1.6, 0, 40);
  yield* s.fadeIn(1.6);
  yield* s.say(
    'Sanjaya',
    'On the seventeenth day they met at last: Karna, with Shalya, king of Madra, at his reins, and Arjuna, with Krishna at his. The two hosts drew back to watch; and it is said that the gods themselves took sides in the sky.',
  );
  carShot(s, karna, 1);
  yield* s.say('Karna', 'All my days, Shalya, I have wished for one thing: that I should kill Arjuna, or Arjuna should kill me. Today it shall be so.');
  carShot(s, car);
  yield* s.verse('alike');
  s.endScene(1.3);

  // --- arrow for arrow
  s.music('boss');
  karna.brain = 'skirmish';
  karna.fixedTarget = p;
  karna.holdFire = false;
  const stopBar = bossBar(s, 'Karna', 'कर्ण', karna, 'karna');
  const tag = s.tag(karna, 'Karna', 4.6);
  s.objective('Fight Karna');
  s.hint('He is your equal with the bow. Aim above the rail of his car, and do not stand still.');
  s.spawn(
    (function* (): Script {
      yield* s.wait(12);
      s.hint(null);
    })(),
  );
  yield* s.until(
    () => down || karna.hp <= karna.maxHp * 0.66,
    () => {
      karna.hp = karna.maxHp * 0.65;
    },
  );
  s.hint(null);

  // --- the weapons of the gods
  s.bark('Sanjaya', 'Then the two of them called up the weapons of the gods, and the sky was covered.', 6);
  karna.fireInterval = 2.3;
  s.spawn(karnaAstras(s, karna, () => !down && karna.hp > karna.maxHp * 0.33, 10));
  s.squad({ side: Side.Kaurava, x: clamp(karna.x + 40, -310, 310), z: clamp(karna.z, -210, 210), n: 8, kinds: ['sword', 'spear'], cols: 4, squad: 2, goalX: p.x, goalZ: p.z, aggro: 80 });
  yield* s.until(
    () => down || karna.hp <= karna.maxHp * 0.33,
    () => {
      karna.hp = karna.maxHp * 0.32;
    },
  );
  stopBar();
  s.unmark(tag);
  s.objective(null);
  s.hush();

  // --- the serpent arrow
  s.truce();
  karna.invulnerable = true;
  s.music('silence');
  s.beginScene();
  const cx = clamp(p.x, -220, 180);
  const cz = clamp(p.z, -170, 170);
  faceOff(s, karna, cx, cz, 44);
  const kx = cx + 44;
  carShot(s, karna, 1);
  yield* s.say(
    'Sanjaya',
    'Then Karna took out the arrow he had kept for this one day through many years, lying in sandal dust in a quiver of gold: the serpent-mouthed. And in it, unknown to him, lay the naga Ashvasena, whose mother Arjuna had killed when the Khandava forest burned.',
  );
  yield* s.say('Shalya', 'That arrow will not take off his head, Karna. Look well, and fix another that will.');
  yield* s.say('Karna', 'Karna does not aim an arrow twice.');
  // side on, from the north: the whole car and its team, and the arrow coming in from the right
  s.shot(cx + 1.6, 2.5, cz - 10.5, cx + 1.2, 1.1, cz, 36);
  // Krishna presses the car into the earth; the arrow passes over.
  {
    const oy = heightAt(kx, cz) + 2.75;
    g.arrows.spawn(kx - 1.6, oy, cz, -1, 0, 0, 62, {
      side: Side.Kaurava,
      byPlayer: false,
      damage: 0,
      draw: 1,
      gravity: 0,
      trail: true,
      color: 0x7dff9a,
      uncounted: true,
    });
    g.audio.astraLoose();
    g.audio.hiss(kx, cz);
    let t = 0;
    const span = s.auto ? 0.05 : 0.45;
    while (t < span) {
      t += yield;
      car.sink = 0.44 * Math.min(1, t / span);
      car.teleport(cx, cz, EAST);
    }
    g.shake(0.5, cx, cz);
    g.fx.puff(cx, heightAt(cx, cz), cz, 18, 1.6, 2.4, 2.2);
    yield* s.wait(s.auto ? 0.05 : 0.3);
    p.setDiadem(false);
    car.local(0, 2.75, -0.38, _v);
    g.fx.sparks(_v.x, _v.y, _v.z, 34, 0xffd24a, 9);
    g.fx.sparks(_v.x, _v.y, _v.z, 16, 0x7dff9a, 6);
    g.audio.clang(cx, cz);
    g.arrows.clear();
  }
  yield* s.say(
    'Sanjaya',
    'Krishna pressed the car down with his feet, and it sank a cubit into the earth, and the white horses fell to their knees. The arrow passed over. It struck the diadem that Indra had given, and burned it from the head of Arjuna.',
  );
  carShot(s, car);
  yield* s.say(
    'Sanjaya',
    "Arjuna bound up his hair with a white cloth. And the serpent came back to Karna, and said: loose me again. 'Karna does not win by the strength of another,' he said, 'and does not set one arrow twice to his string.' And as it flew at him, Arjuna cut the serpent in pieces.",
  );
  {
    let t = 0;
    const span = s.auto ? 0.05 : 0.8;
    while (t < span) {
      t += yield;
      car.sink = 0.44 * (1 - Math.min(1, t / span));
      car.teleport(cx, cz, EAST);
    }
    car.sink = 0;
  }
  yield* s.fadeOut(1.4);
}

// --- 2. The wheel -------------------------------------------------------------------------------------

function* wheel(s: Story): Script {
  const g = s.game;
  const p = g.player;

  s.sky('afternoon');
  s.music('boss');
  p.setDiadem(false);
  const car = s.mounted(-24, 0, EAST);
  s.beginScene();
  const karna = karnaCar(s, 24, 0);
  karna.hp = karna.maxHp * 0.4;
  karna.fireInterval = 2.1;
  karna.volley = 4;
  watchers(s, 0, 0);
  let down = false;
  karna.onDefeat = () => {
    down = true;
  };

  yield* s.titleCard(META, 'The Wheel');
  carShot(s, car);
  yield* s.fadeIn(1.4);
  yield* s.krishna('He is tired, Partha, and wounded, and so are you. Give him no rest.');
  s.endScene(1.3);

  // --- the last of the duel
  karna.brain = 'skirmish';
  karna.fixedTarget = p;
  karna.holdFire = false;
  const stopBar = bossBar(s, 'Karna', 'कर्ण', karna, 'karna');
  const tag = s.tag(karna, 'Karna', 4.6);
  s.objective('Bring Karna down');
  s.spawn(karnaAstras(s, karna, () => !down, 8.5));
  s.squad({ side: Side.Kaurava, x: 70, z: 6, n: 8, kinds: ['spear', 'sword', 'archer'], cols: 4, squad: 2, goalX: 0, goalZ: 0, aggro: 80 });
  yield* s.until(
    () => down,
    () => s.destroy(karna),
  );
  stopBar();
  s.unmark(tag);
  s.objective(null);
  s.hush();

  // --- the earth takes the wheel
  s.truce();
  s.music('silence');
  s.beginScene();
  const cx = clamp(p.x, -220, 190);
  const cz = clamp(p.z, -170, 170);
  faceOff(s, karna, cx, cz, 36);
  const kx = cx + 36;
  // his left wheel is toward the south; it goes down
  karna.sink = 0.3;
  karna.tilt = -0.24;
  karna.teleport(kx, cz, WEST);
  karna.warriorSpot = { x: 1.9, z: 0.15, yaw: -Math.PI / 2 };
  karna.warriorPose = poseHeave;
  // From behind the car, on the side of the sunken wheel: Karna in profile at the wheel, his
  // team beyond him, and far off in the west the car of Arjuna.
  const heaveShot = (): void => s.shot(kx + 4.8, 1.35, cz + 4.4, kx - 0.4, 1.0, cz + 1.5, 36);
  g.fx.puff(kx, heightAt(kx, cz), cz + 1.2, 16, 1.2, 1.8, 2);
  g.audio.thud(kx, cz, 1);
  heaveShot();
  yield* s.say(
    'Sanjaya',
    "Then the earth took the left wheel of Karna's car, as a brahmin had once cursed that it would in the hour of his greatest need. And the weapon of Brahma would not come to his mind, as Rama of the Axe, his teacher, had cursed. He leapt down, and set his arms to the wheel.",
  );
  // he turns to Arjuna, in the west, with a hand raised
  karna.warriorSpot = { x: 1.9, z: 0.15, yaw: 0.3 };
  karna.warriorPose = (pose) => poseHalt(pose);
  s.shot(kx - 5.0, 1.6, cz + 5.4, kx - 0.1, 1.45, cz + 1.9, 30);
  yield* s.say(
    'Karna',
    'Wait, Partha. Only a moment, until I lift this wheel. You are brave, and you know the law: a warrior on his car does not shoot a man who stands on the ground.',
  );
  carShot(s, car, 1, 30);
  yield* s.krishna(
    'It is well, son of Radha, that you remember the law now. Where was it when Draupadi was dragged before the assembly in a single cloth? Where was it when so many great warriors ringed the boy Abhimanyu, and killed him?',
  );
  karna.warriorSpot = { x: 1.9, z: 0.15, yaw: -Math.PI / 2 };
  karna.warriorPose = poseHeave;
  heaveShot();
  yield* s.say('Sanjaya', 'Karna hung his head in shame, and made no answer. He took up his bow and fought on; and then he went down once more to the wheel.');
  yield* s.verse('whenever');
  yield* s.verse('ageAfterAge');
  carShot(s, car, 1, 30);
  yield* s.krishna('Take the Añjalika, Partha. Before he mounts again.');
  g.rig.face(EAST);
  s.endScene(0.9);

  // --- the Anjalika
  s.rules({ drive: false, dismount: false, astras: false });
  p.select(null);
  const mark = s.tag(karna, 'Karna', 4.2);
  s.objective('Draw the Añjalika to the full, and loose');
  s.hint('Hold the draw until the ring is whole.');
  yield* finalShot(s, karna);
  s.unmark(mark);
  s.objective(null);
  s.hint(null);

  // --- the light goes into the sun
  s.beginScene();
  s.music('lament');
  karna.warriorSpot = null;
  karna.warriorPose = null;
  karna.fallVariant = 0;
  karna.destroy(g, true);
  g.keepWreck(karna);
  s.sky('sunset');
  karna.fallSpot(_v);
  const bx = _v.x;
  const bz = _v.z;
  const by = heightAt(bx, bz);
  const [vx, vz] = besideWreck(karna, bx, bz)(10, 8);
  s.spawn(
    (function* (): Script {
      let t = 0;
      let next = 0;
      while (t < 9) {
        const dt = yield;
        if (g.hold) continue;
        t += dt;
        next -= dt;
        if (next <= 0) {
          next = 0.12;
          g.fx.column(bx, by + 0.5 + t * 2.2, bz, 0xffe9a0, 6, 5);
        }
      }
    })(),
  );
  s.shot(vx, 1.6, vz, bx, 6.5, bz, 46);
  yield* s.say(
    'Sanjaya',
    'The head of Karna fell as the sun falls, red, behind the hills of the west. And those who stood there saw a light go up out of his body and enter the sun.',
  );
  yield* s.say(
    'Sanjaya',
    'On the eighteenth day the war was over. Of the eighteen armies that had come to Kurukshetra, hardly a man went home.',
  );
  s.music('calm');
  carShot(s, car, -1, 32, 8, 5);
  yield* s.say('Sanjaya', 'But this, O king, is what I believe.');
  yield* s.verse('whereKrishna');
  yield* s.fadeOut(2.2);
}

export const CHAPTER_5: ChapterDef = {
  stages: [
    { name: 'The Two Bowmen', run: bowmen },
    { name: 'The Wheel', run: wheel },
  ],
};
