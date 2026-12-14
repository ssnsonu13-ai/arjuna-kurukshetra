/**
 * Chapter III. Saṁśaptaka: the twelfth day. The sworn men of Trigarta draw
 * Arjuna off to the south of the field, and when he has broken them he must
 * turn back for Bhagadatta and the elephant Supratika (Drona Parva).
 */
import { poseBlessing } from '../art/anim';
import { LOOK_BHAGADATTA } from '../art/figures';
import { PAL } from '../art/palette';
import { clamp, lerp } from '../core/math';
import { Side } from '../entities/types';
import type { UnitKind } from '../entities/Units';
import type { Marker } from '../world/Markers';
import { heightAt } from '../world/terrain';
import type { ChapterDef } from './Campaign';
import { CAR_TRIGARTA, EAST, NORTH, SOUTH, WEST, bossBar, carShot } from './common';
import { CHAPTER_META } from './meta';
import type { Script, Story } from './Story';

const META = CHAPTER_META[2]!;

// --- 1. The oath of the Trigartas ------------------------------------------------------------

function* oath(s: Story): Script {
  const g = s.game;
  const p = g.player;
  const say = (keys: string, thumbs: string): string => (g.input.touch ? thumbs : keys);
  /** The ground they have chosen, well south of the two hosts. */
  const fx = 0;
  const fz = 168;

  s.sky('morning');
  s.music('march');
  const car = s.mounted(fx - 46, fz - 44, SOUTH + 0.8);
  s.beginScene();

  /** A body of the sworn men, in the colours of Trigarta. */
  const sworn = (x: number, z: number, n: number, kinds: UnitKind | readonly UnitKind[], squad: number, passive = false) =>
    s.squad({
      side: Side.Kaurava,
      x,
      z,
      n,
      kinds,
      cols: kinds === 'rider' ? 4 : Math.ceil(n / 2),
      squad,
      tint: 'trigarta',
      yaw: Math.atan2(p.x - x, p.z - z),
      aggro: 90,
      passive,
    });

  const first = [...sworn(fx + 6, fz + 12, 8, ['spear', 'sword'], 1, true), ...sworn(fx - 16, fz + 22, 8, ['sword', 'spear'], 1, true), ...sworn(fx + 2, fz + 34, 5, 'archer', 1, true)];
  const ours = s.squad({ side: Side.Pandava, x: fx - 62, z: fz - 50, n: 8, kinds: ['spear', 'sword', 'archer'], cols: 4, yaw: SOUTH + 0.8, passive: true });

  yield* s.titleCard(META, 'The Oath of the Trigartas');
  s.shot(fx + 22, 3.2, fz + 2, fx - 6, 1.8, fz + 22, 40);
  yield* s.fadeIn(1.5);
  yield* s.say(
    'Sanjaya',
    'Before the battle of the twelfth day Susharma of Trigarta and his brothers put on garments of kusha grass and swore before the fire: we shall kill Arjuna, or we shall not come back. They are called the Samsaptakas, the sworn.',
  );
  carShot(s, car);
  yield* s.say('Arjuna', 'They have called me out, and it is my vow never to refuse a challenge. Satyajit will guard the king. Drive south, Krishna.');
  yield* s.verse('resolved');
  s.endScene(1.3);

  // --- the first of them
  s.music('battle');
  s.rouse(first);
  s.rouse(ours);
  s.objective('Break the sworn men of Trigarta');
  s.hint(
    say(
      'Press [4] for the Tvāṣṭrāstra: men caught in it take each other for Arjuna. [3], the Vāruṇāstra, throws them down in a flood.',
      'The Tvāṣṭrāstra on the arrow belt makes men take each other for Arjuna. The Vāruṇāstra throws them down in a flood.',
    ),
  );
  s.spawn(
    (function* (): Script {
      yield* s.wait(18);
      s.hint(null);
    })(),
  );
  yield* s.rout(1, 'of the sworn');
  s.hint(null);

  // --- riders, and a chariot
  yield* s.wait(1);
  s.bark('Krishna', 'They do not break, Partha. More are coming, from the west.', 5);
  const wx = clamp(p.x - 78, -300, 300);
  sworn(wx, p.z - 10, 6, 'rider', 2);
  sworn(wx - 10, p.z + 22, 9, ['sword', 'spear'], 2);
  const lead = s.car(Side.Kaurava, CAR_TRIGARTA, wx - 6, p.z + 4, EAST, { hp: 150, fireInterval: 3, tint: 'trigarta' });
  const leadTag = s.tag(lead, 'Chariot', 4.2);
  s.objective('Break the second wave');
  yield* s.until(
    () => {
      const n = s.left(2) + (lead.alive ? 1 : 0);
      s.detail(n > 0 ? `${n} left` : '');
      return n === 0;
    },
    () => {
      s.slay(2);
      s.destroy(lead);
    },
  );
  s.unmark(leadTag);
  s.objective(null);
  yield* s.wait(0.8);
  yield* s.verse('evenness');

  // --- all that are left, from three sides
  s.bark('Sanjaya', 'Then those that remained came on from every side at once, shouting his name.', 6);
  const cx = p.x;
  const cz = clamp(p.z, -150, 170);
  sworn(clamp(cx - 70, -310, 310), cz, 8, ['spear', 'sword'], 3);
  sworn(cx, cz + 58, 8, ['sword', 'spear'], 3);
  sworn(clamp(cx + 70, -310, 310), cz, 8, ['spear', 'sword'], 3);
  sworn(cx + 30, cz + 62, 6, 'archer', 3);
  const cars = [
    s.car(Side.Kaurava, CAR_TRIGARTA, clamp(cx + 84, -315, 315), cz + 14, WEST, { hp: 150, fireInterval: 3, tint: 'trigarta' }),
    s.car(Side.Kaurava, CAR_TRIGARTA, clamp(cx - 84, -315, 315), cz + 20, EAST, { hp: 150, fireInterval: 3, orbitDir: -1, tint: 'trigarta' }),
  ];
  const carTags: (Marker | null)[] = cars.map((c) => s.tag(c, 'Chariot', 4.2));
  s.objective('Scatter the last of the Samsaptakas');
  yield* s.until(
    () => {
      let n = s.left(3);
      cars.forEach((c, i) => {
        if (c.alive) n++;
        else if (carTags[i]) {
          s.unmark(carTags[i]!);
          carTags[i] = null;
        }
      });
      s.detail(n > 0 ? `${n} left` : '');
      return n === 0;
    },
    () => {
      s.slay(3);
      for (const c of cars) s.destroy(c);
    },
  );
  for (const t of carTags) s.unmark(t);

  // --- word from the centre
  s.objective(null);
  s.truce();
  s.music('march');
  yield* s.wait(1);
  s.beginScene();
  carShot(s, car, 1);
  g.audio.trumpet(p.x, p.z - 80);
  yield* s.krishna('Listen: an elephant, to the north. That is no common beast.');
  yield* s.say(
    'Sanjaya',
    'While Arjuna fought in the south, Bhagadatta of Pragjyotisha rode down on the centre on his elephant Supratika. He broke the car of Bhima, and the host of the Pandavas ran before him.',
  );
  yield* s.say('Arjuna', 'Then the sworn men must wait for me. Turn the horses, Krishna.');
  yield* s.fadeOut(1.3);
}

// --- 2. Supratika -----------------------------------------------------------------------------

function* supratika(s: Story): Script {
  const g = s.game;
  const say = (keys: string, thumbs: string): string => (g.input.touch ? thumbs : keys);

  s.sky('noon');
  s.music('boss');
  const car = s.mounted(-58, 44, NORTH - 0.9);
  s.beginScene();

  const boss = s.elephant({
    side: Side.Kaurava,
    x: 34,
    z: -6,
    yaw: WEST,
    hp: 1500,
    cloth: 0x2f6a4a,
    trim: PAL.gold,
    rider: LOOK_BHAGADATTA,
    fireInterval: 2.8,
    arrowDamage: 8,
    walk: 3.6,
    charge: 8.4,
  });
  boss.mortal = false;
  // "Capable of bearing every weapon and even the touch of fire."
  boss.steadfast = true;
  boss.idle = true;
  boss.holdFire = true;
  let spent = false;
  boss.onDefeat = () => {
    spent = true;
  };
  const escort = [
    s.elephant({ side: Side.Kaurava, x: 52, z: -30, yaw: WEST, hp: 360 }),
    s.elephant({ side: Side.Kaurava, x: 54, z: 22, yaw: WEST, hp: 360 }),
  ];
  for (const e of escort) {
    e.idle = true;
    e.holdFire = true;
  }
  const foot = [
    ...s.squad({ side: Side.Kaurava, x: 44, z: -16, n: 8, kinds: ['spear', 'sword'], cols: 4, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: 46, z: 10, n: 6, kinds: 'archer', cols: 3, squad: 1, passive: true }),
  ];
  const ours = [
    ...s.squad({ side: Side.Pandava, x: -8, z: -18, n: 10, kinds: ['spear', 'sword'], cols: 5, passive: true }),
    ...s.squad({ side: Side.Pandava, x: -10, z: 16, n: 10, kinds: ['sword', 'archer'], cols: 5, passive: true }),
  ];

  yield* s.titleCard(META, 'Supratika');
  s.shot(boss.x - 15, 2.2, boss.z + 9, boss.x, 3.6, boss.z, 42);
  yield* s.fadeIn(1.5);
  yield* s.say(
    'Sanjaya',
    'Bhagadatta was a friend of Indra, and an old friend of Pandu, and no one living fought better from the back of an elephant. And Supratika came on like a hill that walks.',
  );
  carShot(s, car);
  yield* s.krishna(
    'An elephant is weakest at the two globes of its brow: put your arrows there, from the front. Fire and the voice of Devadatta will madden the beasts that follow him; Supratika fears neither.',
  );
  s.endScene(1.3);

  // --- the elephant division
  for (const e of [boss, ...escort]) {
    e.idle = false;
    e.holdFire = false;
  }
  s.rouse(foot);
  s.rouse(ours);
  const stopBar = bossBar(s, 'Bhagadatta on Supratika', 'भगदत्त', boss, 'bhagadatta');
  const tag = s.tag(boss, 'Supratika', boss.height + 1.2);
  s.objective('Bring down Supratika');
  s.hint(
    say(
      'Keep the car moving: an elephant turns slowly. The Āgneyāstra [1] or the conch [R] will send the lesser beasts running through their own men.',
      'Keep the car moving: an elephant turns slowly. The Āgneyāstra or the conch will send the lesser beasts running through their own men.',
    ),
  );
  s.spawn(
    (function* (): Script {
      yield* s.wait(18);
      s.hint(null);
    })(),
  );
  yield* s.until(
    () => spent || boss.hp <= boss.maxHp * 0.4,
    () => {
      boss.hp = boss.maxHp * 0.39;
    },
  );
  s.hint(null);
  s.objective(null);
  s.hush();

  // --- the Vaishnava weapon
  s.truce();
  s.music('silence');
  boss.invulnerable = true;
  s.beginScene();
  // Set the two apart on a clear line for what follows.
  const ex = clamp(boss.x, -250, 250);
  const ez = clamp(boss.z, -180, 180);
  const ax = ex - 34;
  car.teleport(ax, ez, EAST);
  boss.x = ex;
  boss.z = ez;
  boss.yaw = WEST;
  boss.riderPose = (pose) => {
    // the goad flung overarm
    pose.rFlex = 2.3;
    pose.rAbd = 0.3;
    pose.rElbow = 0.4;
    pose.lean = 0.12;
  };
  s.shot(ex - 12, 3.0, ez + 7, ex, 4.4, ez, 40);
  yield* s.say(
    'Sanjaya',
    'Then Bhagadatta, pierced through and through, spoke the words of power over his elephant-hook, and it became the weapon of Vishnu, which nothing that lives can turn. He flung it at the breast of Arjuna.',
  );
  // It crosses the field as a light.
  {
    const y0 = heightAt(ex, ez) + 5.4;
    const y1 = heightAt(ax, ez) + 2.6;
    let t = 0;
    const span = s.auto ? 0.1 : 1.5;
    g.audio.astraLoose();
    while (t < span) {
      t += yield;
      const k = Math.min(1, t / span);
      const x = lerp(ex - 1.2, ax + 0.5, k);
      const y = lerp(y0, y1, k) + Math.sin(k * Math.PI) * 1.6;
      g.fx.mote(x, y, ez, 0xfff2b0, 1.5, 0.5, 0.9);
      g.fx.mote(x, y, ez, PAL.spirit, 2.6, 0.3, 0.4);
    }
  }
  let k = 0;
  car.driverPose = (pose) => {
    poseBlessing(pose, 0);
    // he rises and takes it on his breast
    pose.y = 0.28 * k;
    pose.lean = -0.14 * k;
    pose.lAbd = 0.95 * k;
    pose.rAbd = 0.95 * k;
    pose.lFlex = 0.2 * k;
    pose.rFlex = 0.2 * k;
    pose.headPitch = -0.2 * k;
  };
  s.spawn(
    (function* (): Script {
      while (k < 1) k = Math.min(1, k + (yield) * 3);
    })(),
  );
  carShot(s, car, -1, 30, 3.2, 5.6);
  g.fx.ring(ax, heightAt(ax, ez), ez, 9, 0xfff2b0, 1.2, 0.8);
  g.fx.column(ax, heightAt(ax, ez) + 1.4, ez + 0.4, 0xfff2b0, 3, 26);
  g.audio.bell();
  g.shake(0.4, ax, ez);
  boss.riderPose = null;
  yield* s.say(
    'Sanjaya',
    'And Krishna rose, and covered Arjuna, and took that weapon on his own breast. And on his breast it became a garland of flowers.',
  );
  yield* s.say('Arjuna', 'You said you would drive my horses and not fight, Kesava. You have not kept your word. While I stand with a bow in my hand, you should not do this.');
  yield* s.krishna(
    'Hear a secret, Partha. Long ago the Earth asked this weapon of me for her son Naraka, and from Naraka it came to this king. No one in the three worlds but I could have borne it. He has thrown it away now. Kill him.',
  );
  yield* s.verse('refuge');
  car.driverPose = null;
  boss.invulnerable = false;
  boss.mortal = true;
  boss.hp = Math.max(boss.hp, boss.maxHp * 0.34);
  boss.idle = false;
  boss.holdFire = false;
  for (const e of escort) {
    if (!e.alive) continue;
    e.idle = false;
    e.holdFire = false;
  }
  for (const u of g.units.list) {
    if (!u.alive || !u.passive) continue;
    u.passive = false;
    u.targetable = true;
  }
  s.music('boss');
  s.endScene(1.3);

  // --- the end of it
  s.objective('Finish it: Supratika, between the globes of the brow');
  yield* s.until(
    () => !boss.alive,
    () => s.destroy(boss),
  );
  stopBar();
  s.unmark(tag);
  s.objective(null);
  s.truce();
  s.music('lament');
  yield* s.wait(1.6);
  s.beginScene();
  s.shot(boss.x - 13, 3.4, boss.z + 10, boss.x, 1.6, boss.z, 42);
  yield* s.say(
    'Sanjaya',
    "A long arrow went in between the frontal globes of Supratika up to the feathers, as a snake goes into an ant-hill, and the great beast sank on its tusks and died. And with a crescent-headed arrow Arjuna pierced the heart of the king, his father's friend.",
  );
  s.sky('sunset');
  yield* s.say(
    'Sanjaya',
    'So ended the twelfth day. Drona had sworn to take Yudhishthira alive, and he had not taken him. And on the thirteenth, when the sworn men had drawn Arjuna away once more, the boy Abhimanyu went into the wheel alone.',
  );
  yield* s.fadeOut(1.6);
}

export const CHAPTER_3: ChapterDef = {
  stages: [
    { name: 'The Oath of the Trigartas', run: oath },
    { name: 'Supratika', run: supratika },
  ],
};
