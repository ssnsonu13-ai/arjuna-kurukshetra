/**
 * Chapter IV. Jayadratha-vadha: the fourteenth day. Arjuna has sworn that the
 * king of the Sindhus dies before the sun sets, and Drona has put the whole
 * Kuru host in the way (Drona Parva).
 */
import { CHARIOT_KAURAVA } from '../art/chariot';
import { LOOK_JAYADRATHA } from '../art/figures';
import { HORSE_COLORS } from '../art/horse';
import { clamp, clamp01 } from '../core/math';
import { Side } from '../entities/types';
import type { Marker } from '../world/Markers';
import { heightAt } from '../world/terrain';
import type { ChoiceDef } from '../ui/Hud';
import type { ChapterDef } from './Campaign';
import { CAR_DRONA, CAR_JAYADRATHA, EAST, LOOK_DRONA, Prop, WEST, arrowRing, carShot, finalShot, groundDisc } from './common';
import { CHAPTER_META } from './meta';
import type { Script, Story } from './Story';

const META = CHAPTER_META[3]!;

/** The fighting day, in seconds of play, as the gauge shows it. */
const DAY = 660;
/** What must be left of it when the horses are watered, and when they are yoked again. */
const AT_LAKE = 330;
const AFTER_LAKE = 240;

interface DayClock {
  /** Seconds to sunset. */
  left: number;
  running: boolean;
}

/**
 * The sun of the fourteenth day. While it runs the gauge counts down and the
 * light changes; when no more than `floor` seconds are left the stage is lost.
 */
function dayClock(s: Story, from: number, floor: number, failTitle: string, failText: string): DayClock {
  const g = s.game;
  const c: DayClock = { left: from, running: false };
  const paint = (): void => {
    const f = clamp01(c.left / DAY);
    g.hud.setSun(f, Math.max(0, c.left));
    if (f > 0.5) g.sky.blend('morning', 'afternoon', (1 - f) * 2);
    else g.sky.blend('afternoon', 'sunset', Math.min(0.84, (0.5 - f) * 2));
  };
  paint();
  s.spawn(
    (function* (): Script {
      for (;;) {
        const dt = yield;
        if (!c.running || g.hold || s.failed) continue;
        c.left -= dt;
        paint();
        if (c.left <= floor) {
          c.running = false;
          s.fail(failTitle, failText);
        }
      }
    })(),
  );
  return c;
}

/** The choice at the lake is remembered under this id: 0, the lake; 1, pressing on. */
const LAKE = 'lake';
const MAKE_THE_LAKE = 0;
const PRESS_ON = 1;
/** How much of their speed spent horses can give. */
const SPENT_PACE = 0.6;
/** Spent horses cannot carry him out of the arrows' way: blows on the car land this much harder. */
const SPENT_EXPOSED = 1.4;

const LAKE_CHOICE: ChoiceDef = {
  kicker: 'Krishna asks',
  question: 'The horses are spent, and the sun is past its height. Do we stop here, in the midst of the host, or press on?',
  options: [
    {
      title: 'Make the lake',
      icon: 'varuna',
      text: 'Step down, make water with the Vāruṇāstra, and hold the host off on foot while the horses drink. It costs daylight; the horses come back whole.',
      note: 'As the Mahabharata tells it. The epic names no weapon; the Vāruṇāstra is the game’s.',
    },
    {
      title: 'Press on',
      icon: 'arrow',
      text: 'Keep the daylight and drive on as you are. The horses will carry you to the end, but at little more than half their pace, and too slowly to take you out of the arrows’ way.',
      note: 'Not in the Mahabharata: Arjuna stopped. This road is the game’s own.',
    },
  ],
};

/** True when the player chose to drive on without watering the horses. */
function pressedOn(s: Story): boolean {
  return s.game.choice(LAKE) === PRESS_ON;
}

/** A little more daylight for one who has already fallen here. */
function mercy(s: Story): number {
  return Math.min(3, s.game.stats.falls) * 45;
}

// --- 1. The vow ----------------------------------------------------------------------------------

function* vow(s: Story): Script {
  const g = s.game;
  const p = g.player;
  // a chapter begun again puts the question again
  g.setChoice(LAKE, null);

  s.sky('dusk');
  s.music('lament');
  const car = s.mounted(-232, 6, EAST);
  s.beginScene();

  // The teacher, before the first of his three arrays.
  const drona = s.chariot({
    style: CAR_DRONA,
    side: Side.Kaurava,
    x: -150,
    z: 2,
    yaw: WEST,
    horse: HORSE_COLORS.red,
    warrior: LOOK_DRONA,
    hp: 800,
    brain: 'none',
    orbit: 30,
    range: 70,
    fireInterval: 3.1,
    volley: 3,
    arrowDamage: 6,
    cruise: 8,
  });
  drona.invulnerable = true;
  drona.holdFire = true;
  const cart = [
    ...s.squad({ side: Side.Kaurava, x: -138, z: -30, n: 8, kinds: ['spear', 'sword'], cols: 4, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: -138, z: 34, n: 8, kinds: ['sword', 'spear'], cols: 4, squad: 1, passive: true }),
  ];
  const ours = [
    ...s.squad({ side: Side.Pandava, x: -250, z: -18, n: 8, kinds: ['spear', 'sword'], cols: 4, passive: true }),
    ...s.squad({ side: Side.Pandava, x: -250, z: 30, n: 8, kinds: ['sword', 'archer'], cols: 4, passive: true }),
  ];

  yield* s.titleCard(META, 'The Vow');
  // the night before, in camp
  s.shot(-268, 7, 52, -302, 2, 6, 42);
  yield* s.fadeIn(1.6);
  yield* s.say(
    'Sanjaya',
    'On the thirteenth day, while the sworn men kept Arjuna in the south, Drona drew up the host in the array of the wheel. Of those who were left, only the boy Abhimanyu knew the way into it. He did not know the way out.',
  );
  yield* s.say(
    'Sanjaya',
    'Jayadratha, king of the Sindhus, held the gap behind him against his four uncles. Six great bowmen closed round the boy; and when his bow was cut and his car was broken, they killed him.',
  );
  yield* s.say(
    'Arjuna',
    'Hear me, all of you. Tomorrow I shall kill Jayadratha. If the sun goes down on him alive, I shall walk into the burning fire.',
  );
  yield* s.fadeOut(1.2);

  // the fourteenth morning
  s.music('march');
  const day = dayClock(s, DAY + mercy(s), AT_LAKE, 'The day is lost', 'Too much of the day is gone, and Jayadratha is still far off behind the host. The vow cannot be kept.');
  carShot(s, car);
  yield* s.fadeIn(1.2);
  yield* s.krishna(
    'Drona has set the whole host between you and one man: the cart, and behind it the lotus, and inside the lotus the needle. Jayadratha stands behind them all, at the side of the needle. We have until the sun goes down.',
  );
  yield* s.verse('instrument');
  s.endScene(1.3);

  // --- the teacher
  s.music('battle');
  s.rouse(cart);
  s.rouse(ours);
  s.march(ours, 70, 0);
  drona.brain = 'skirmish';
  drona.holdFire = false;
  day.running = true;
  s.objective('Do not stay to fight your teacher: drive on past Drona');
  s.hint('No arrow of yours will bring Drona down today, and the sun will not wait. Go round him.');
  const past = s.marker(-92, 0, 'Past Drona');
  yield* s.until(
    () => p.x > -100 || s.near(-92, 0, 16),
    () => s.teleport(-90, 0),
  );
  if (s.failed) return;
  s.unmark(past);
  s.hint(null);
  drona.brain = 'none';
  drona.holdFire = true;
  drona.target = null;
  drona.driveTo(-236, -70, 9);
  s.spawn(
    (function* (): Script {
      s.bark('Drona', 'Where are you going, Partha? Is it not your rule never to leave a foe unbeaten?', 5);
      yield* s.wait(5);
      s.bark('Arjuna', 'You are my teacher, not my foe.', 4);
      yield* s.until(() => !drona.driving);
      g.removeActor(drona);
    })(),
  );

  // --- the second line: chariots and horse
  const cars = [
    s.car(Side.Kaurava, CHARIOT_KAURAVA, -14, -30, WEST, { hp: 130, fireInterval: 3.2 }),
    s.car(Side.Kaurava, CHARIOT_KAURAVA, -14, 32, WEST, { hp: 130, fireInterval: 3.2, orbitDir: -1 }),
  ];
  s.squad({ side: Side.Kaurava, x: -30, z: 0, n: 12, kinds: ['spear', 'sword'], cols: 6, squad: 2 });
  s.squad({ side: Side.Kaurava, x: -8, z: 4, n: 6, kinds: 'rider', cols: 3, squad: 2 });
  const carTags: (Marker | null)[] = cars.map((c) => s.tag(c, 'Chariot', 4.2));
  s.objective('Break the second line');
  yield* s.until(
    () => {
      let n = s.left(2);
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
      s.slay(2);
      for (const c of cars) s.destroy(c);
    },
  );
  for (const t of carTags) s.unmark(t);
  if (s.failed) return;

  // --- the elephants
  const beasts = [
    s.elephant({ side: Side.Kaurava, x: 96, z: -24, yaw: WEST, hp: 340 }),
    s.elephant({ side: Side.Kaurava, x: 100, z: 26, yaw: WEST, hp: 340 }),
  ];
  s.squad({ side: Side.Kaurava, x: 112, z: 0, n: 8, kinds: 'archer', cols: 4, squad: 3 });
  const beastTags: (Marker | null)[] = beasts.map((b) => s.tag(b, 'Elephant', b.height + 1));
  s.objective('Break the elephants of the third line');
  s.bark('Krishna', 'Elephants. The globes of the brow, Partha, or fire.', 5);
  yield* s.until(
    () => {
      let n = s.left(3);
      beasts.forEach((b, i) => {
        if (b.alive) n++;
        else if (beastTags[i]) {
          s.unmark(beastTags[i]!);
          beastTags[i] = null;
        }
      });
      s.detail(n > 0 ? `${n} left` : '');
      return n === 0;
    },
    () => {
      s.slay(3);
      for (const b of beasts) s.destroy(b);
    },
  );
  for (const t of beastTags) s.unmark(t);
  if (s.failed) return;

  // --- the horses give out
  s.objective('Drive on, to the east');
  yield* s.reach(176, 8, 15, 'Onward');
  if (s.failed) return;
  day.running = false;
  s.objective(null);
  s.truce();
  s.beginScene();
  s.shot(p.x + 7.5, 1.9, p.z + 5.5, p.x + 1.5, 1.4, p.z, 36);
  yield* s.krishna('The horses are spent, Partha. They are full of arrows, and they have had no water since dawn. They cannot go on like this.');
  yield* s.fadeOut(1.3);
}

// --- 2. A lake in the midst of war -----------------------------------------------------------------

function* lake(s: Story): Script {
  const g = s.game;
  const p = g.player;
  const say = (keys: string, thumbs: string): string => (g.input.touch ? thumbs : keys);
  const DRINK = AT_LAKE - AFTER_LAKE;

  s.music('battle');
  const car = s.mounted(176, 8, EAST);
  const day = dayClock(s, AT_LAKE, -1, '', '');
  s.rules({ drive: false, mount: false });
  s.beginScene();
  /** Where the water will be. */
  const lx = car.x - 1;
  const lz = car.z + 15;

  yield* s.titleCard(META, 'A Lake in the Midst of War');
  s.shot(car.x + 8, 2.6, car.z - 5, car.x, 1.8, car.z + 3, 40);
  yield* s.fadeIn(1.4);
  const road = yield* s.choose(LAKE, LAKE_CHOICE, MAKE_THE_LAKE);
  if (road === PRESS_ON) {
    yield* s.say('Arjuna', 'There is no time. Drive on, Krishna, as they are.');
    yield* s.krishna('As you say. They will give you what they have left.');
    yield* s.fadeOut(1.2);
    return;
  }
  yield* s.say('Arjuna', 'Then unyoke them here, in the midst of the host. I shall keep all of them from you on foot until the horses have drunk.');
  yield* s.krishna('Step down, Partha. There is no water here for them: you will have to make it.');
  s.endScene(1.2);

  // --- down from the car
  s.objective('Step down from the chariot');
  s.hint(say('Press [F] while the car stands still.', 'Tap the prompt while the car stands still.'));
  yield* s.until(
    () => !p.mounted,
    () => p.dismount(g),
  );

  // --- the lake
  s.objective('Strike the earth with the Vāruṇāstra, and make a lake');
  s.hint(say('Press [3] for the Vāruṇāstra, then draw deep and loose at the marked ground.', 'Choose the Vāruṇāstra on the arrow belt, then draw deep and loose at the marked ground.'));
  const spot = s.marker(lx, lz, 'Here');
  let made = false;
  s.on('astra', (e) => {
    if (e.byPlayer && e.id === 'varuna' && Math.hypot(e.x - lx, e.z - lz) < 14) made = true;
  });
  yield* s.until(
    () => made,
    () => g.astras.detonate(g, 'varuna', lx, heightAt(lx, lz), lz, true, Side.Pandava),
  );
  s.unmark(spot);
  s.scenery(groundDisc(lx, lz, 8.5, 0x4f9fcf, 0.74));
  s.scenery(arrowRing(lx, lz, 11.5, 26, 414));
  car.unyoked = true;
  // The team, loose at the water's edge.
  const horses = s.add(
    new Prop(lx, lz, (game) => {
      for (let i = 0; i < 4; i++) {
        const a = -2.2 + i * 0.5;
        const hx = lx + Math.sin(a) * 9.4;
        const hz = lz + Math.cos(a) * 9.4;
        const hy = heightAt(hx, hz);
        const yaw = Math.atan2(lx - hx, lz - hz);
        game.horses.add(hx, hy, hz, yaw, i * 1.7, 0, HORSE_COLORS.white, 1, 0.16, i * 4.1);
        game.blobs.add(hx, hy, hz, 0.95, 1.7, yaw);
      }
    }),
  );
  g.audio.bell();
  s.objective(null);
  s.hint(null);
  yield* s.say(
    'Sanjaya',
    'Arjuna struck the earth with an arrow, and there was a lake there, clear, with swans on it; and he built about it a hall of arrows, pillars and roof and all. And Krishna laughed and said, Well done.',
    6,
  );

  // --- holding the host off, on foot
  s.objective('Keep the host from the horses while they drink');
  s.hint(say('You are on foot: roll with [C] under their arrows, and strike with [V] when they close.', 'You are on foot: roll under their arrows, and strike when they close.'));
  s.spawn(
    (function* (): Script {
      yield* s.wait(12);
      s.hint(null);
    })(),
  );
  day.running = true;
  const waves: readonly (() => void)[] = [
    () => s.squad({ side: Side.Kaurava, x: lx + 64, z: lz - 6, n: 7, kinds: ['sword', 'spear'], cols: 4, squad: 1, aggro: 90 }),
    () => {
      s.squad({ side: Side.Kaurava, x: lx + 8, z: lz - 70, n: 5, kinds: ['spear', 'sword'], cols: 3, squad: 1, yaw: 0, aggro: 90 });
      s.squad({ side: Side.Kaurava, x: lx + 62, z: lz + 20, n: 4, kinds: 'archer', cols: 4, squad: 1, aggro: 90 });
    },
    () => s.squad({ side: Side.Kaurava, x: lx + 78, z: lz + 4, n: 5, kinds: 'rider', cols: 5, squad: 1, aggro: 110 }),
    () => {
      s.squad({ side: Side.Kaurava, x: lx - 4, z: lz + 66, n: 6, kinds: ['sword', 'spear'], cols: 3, squad: 1, yaw: Math.PI, aggro: 90 });
      s.squad({ side: Side.Kaurava, x: lx + 60, z: lz - 24, n: 4, kinds: 'archer', cols: 4, squad: 1, aggro: 90 });
    },
    () => s.squad({ side: Side.Kaurava, x: lx + 66, z: lz + 2, n: 8, kinds: ['spear', 'sword', 'archer'], cols: 4, squad: 1, aggro: 90 }),
  ];
  {
    let next = 0;
    let t = 2;
    let cheated = false;
    while (day.left > AFTER_LAKE) {
      const dt = yield;
      if (g.hold) continue;
      g.hud.setMeter('The horses drink', 1 - (day.left - AFTER_LAKE) / DRINK);
      t -= dt;
      if (t <= 0 && next < waves.length && s.left(1) < 12) {
        waves[next]!();
        next++;
        t = 17;
      }
      if (s.auto && !cheated) {
        cheated = true;
        day.left = AFTER_LAKE + 0.3;
      }
    }
  }
  day.running = false;
  g.hud.setMeter(null);

  // --- yoked again
  car.unyoked = false;
  g.removeActor(horses);
  s.rules({ mount: true });
  s.bark('Krishna', 'They have drunk, and the arrows are out of them. Come up, Partha!', 6);
  s.objective('Mount the chariot');
  const carTag = s.marker(car.x, car.z, 'The chariot');
  yield* s.until(
    () => p.mounted,
    () => p.mount(g),
  );
  s.unmark(carTag);
  s.objective(null);
  s.hush();
  yield* s.fadeOut(1.2);
}

// --- 3. Before the sun sets ---------------------------------------------------------------------------

function* sunset(s: Story): Script {
  const g = s.game;
  const p = g.player;
  /** Where the king of the Sindhus waits. */
  const jx = 296;
  const jz = 0;

  s.music('boss');
  const car = s.mounted(176, 8, EAST);
  // Without the lake, the daylight the horses would have drunk is still in hand; the horses are not.
  const spent = pressedOn(s);
  if (spent) {
    car.pace = SPENT_PACE;
    car.exposed = SPENT_EXPOSED;
  }
  const day = dayClock(
    s,
    (spent ? AT_LAKE : AFTER_LAKE) + mercy(s),
    0,
    'The sun has set',
    spent
      ? 'The spent horses could not carry Arjuna through the guard in time, and the sun went down on Jayadratha alive.'
      : 'The sun went down on Jayadratha alive. Arjuna has sworn what he must now do.',
  );
  s.beginScene();

  const jay = s.chariot({
    style: CAR_JAYADRATHA,
    side: Side.Kaurava,
    x: jx,
    z: jz,
    yaw: WEST,
    horse: HORSE_COLORS.grey,
    warrior: LOOK_JAYADRATHA,
    hp: 300,
    brain: 'none',
  });
  jay.invulnerable = true;
  jay.targetable = false;
  jay.holdFire = true;
  const guards = [
    s.car(Side.Kaurava, CHARIOT_KAURAVA, 246, -30, WEST, { hp: 150, fireInterval: 2.9, brain: 'none' }),
    s.car(Side.Kaurava, CHARIOT_KAURAVA, 238, 0, WEST, { hp: 150, fireInterval: 2.9, brain: 'none', orbit: 30 }),
    s.car(Side.Kaurava, CHARIOT_KAURAVA, 246, 30, WEST, { hp: 150, fireInterval: 2.9, orbitDir: -1, brain: 'none' }),
  ];
  const men = [
    ...s.squad({ side: Side.Kaurava, x: 226, z: -14, n: 8, kinds: ['spear', 'sword'], cols: 4, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: 226, z: 16, n: 8, kinds: ['sword', 'spear'], cols: 4, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: 256, z: 0, n: 6, kinds: 'archer', cols: 6, squad: 1, passive: true }),
  ];
  const ours = s.squad({ side: Side.Pandava, x: 158, z: -14, n: 10, kinds: ['spear', 'sword', 'archer'], cols: 5, passive: true });

  yield* s.titleCard(META, 'Before the Sun Sets');
  s.shot(jx - 14, 3.2, jz + 9, jx, 2.4, jz, 38);
  yield* s.fadeIn(1.4);
  yield* s.say('Sanjaya', 'Behind the needle, with the great bowmen of the Kurus about him, stood the king of the Sindhus, and watched the sun.');
  carShot(s, car);
  yield* s.krishna(
    spent
      ? 'There, under the silver boar. The sun is past its height, Partha. Cut through his guard.'
      : 'There, under the silver boar. The sun is low, Partha. Cut through his guard.',
  );
  s.endScene(1.3);
  if (spent) s.bark('Krishna', 'The horses are giving all they have left, Partha, and it is not much. Fight from where they can take you.', 6);

  // --- the guard
  s.rouse(men);
  s.rouse(ours);
  s.march(ours, 50, 0);
  for (const c of guards) c.brain = 'skirmish';
  day.running = true;
  const tags: (Marker | null)[] = guards.map((c) => s.tag(c, 'Guard', 4.2));
  const boar = s.marker(jx, jz, 'Jayadratha', { lift: 5.4 });
  s.objective("Overturn the three chariots of Jayadratha's guard");
  yield* s.until(
    () => {
      let n = 0;
      guards.forEach((c, i) => {
        if (c.alive) n++;
        else if (tags[i]) {
          s.unmark(tags[i]!);
          tags[i] = null;
        }
      });
      s.detail(n > 0 ? `${n} left` : '');
      return n === 0;
    },
    () => {
      for (const c of guards) s.destroy(c);
    },
  );
  for (const t of tags) s.unmark(t);
  s.unmark(boar);
  if (s.failed) return;

  // --- the sun is hidden
  day.running = false;
  s.objective(null);
  s.hush();
  s.truce();
  s.music('silence');
  s.beginScene();
  g.hud.setSun(null);
  const stand = jx - 26;
  jay.driveTo(stand, jz, 6);
  s.shot(stand - 15, 2.6, jz + 8, stand, 2.5, jz, 36);
  {
    let t = 0;
    const span = s.auto ? 0.1 : 2.6;
    while (t < span) {
      t += yield;
      g.sky.blend('sunset', 'veil', clamp01(t / span));
    }
    g.sky.setMood('veil');
  }
  yield* s.say('Sanjaya', 'Then a darkness came over the field, and the sun was not to be seen.');
  jay.stopDriving();
  jay.warriorPose = (pose) => {
    // both arms flung up, the face lifted to the west
    pose.headPitch = -0.6;
    pose.lFlex = 2.5;
    pose.rFlex = 2.5;
    pose.lAbd = 0.45;
    pose.rAbd = 0.45;
    pose.lean = -0.1;
  };
  yield* s.say('Sanjaya', 'The warriors of the Kurus thought the sun had set, and were glad, for now Arjuna must go into the fire. They stood with their heads thrown back to look; and so did the king of the Sindhus.');
  // Arjuna's car, a bowshot off.
  const ax = clamp(jay.x - 56, -300, 300);
  car.teleport(ax, jz + 3, EAST);
  carShot(s, car);
  yield* s.krishna(
    'The sun has not set, Partha. I have hidden it. Look: he has come out from behind his guard with his face lifted to the west. Take his head. Now.',
  );
  yield* s.verse('alreadySlain');
  g.rig.face(EAST);
  s.endScene(0.8);
  s.rules({ drive: false, dismount: false, astras: false });
  p.select(null);
  const mark = s.tag(jay, 'Jayadratha', 4.6);
  s.objective('One arrow, drawn to the full, at Jayadratha');
  s.hint('Hold the draw until the ring is whole, then loose.');
  yield* finalShot(s, jay, {
    seconds: 16,
    meter: 'He is looking at the sky',
    failTitle: 'The sun has set',
    failText: 'Jayadratha saw the light come back and fled behind the host. When the sun went down, he was alive.',
  });
  s.unmark(mark);
  if (s.failed) return;

  // --- the head, and the father
  s.objective(null);
  s.hint(null);
  s.beginScene();
  const hy = heightAt(jay.x, jay.z) + 3.4;
  jay.destroy(g, true);
  g.keepWreck(jay);
  for (let i = 0; i < 7; i++) {
    const a = -0.5 + i * 0.07;
    g.arrows.spawn(jay.x, hy + i * 0.1, jay.z, Math.sin(a) * 0.9, 0.28, -Math.cos(a) * 0.9, 46 + i * 2, {
      side: Side.Pandava,
      byPlayer: false,
      damage: 0,
      draw: 1,
      gravity: 0,
      trail: true,
      color: 0xffe9a0,
      uncounted: true,
    });
  }
  s.shot(jay.x - 12, 2.2, jay.z + 9, jay.x + 4, 8, jay.z - 26, 46);
  yield* s.say(
    'Sanjaya',
    "Krishna had warned him. The father of this king had laid a curse: whoever let his son's head fall to the earth, his own head would burst in a hundred pieces. So the arrows of Arjuna took the head and carried it through the air, out beyond the field, and laid it in the lap of old Vriddhakshatra at his evening prayer.",
  );
  yield* s.say('Sanjaya', 'When the old king rose, it fell to the ground. And the curse was his own.');
  s.shot(car.x - 9, 3.2, car.z - 6, car.x + 40, 9, car.z + 2, 50);
  {
    let t = 0;
    const span = s.auto ? 0.1 : 3;
    while (t < span) {
      t += yield;
      g.sky.blend('veil', 'sunset', clamp01(t / span));
    }
    g.sky.setMood('sunset');
  }
  yield* s.say('Sanjaya', 'Then Krishna drew back the darkness; and the sun stood red upon the hills of the west, and had not set.');
  yield* s.verse('time');
  yield* s.fadeOut(1.6);
}

export const CHAPTER_4: ChapterDef = {
  stages: [
    { name: 'The Vow', run: vow },
    { name: 'A Lake in the Midst of War', run: lake },
    { name: 'Before the Sun Sets', run: sunset },
  ],
  // fallen on the road without water: offer the lake again
  retreat: (game, stage) =>
    stage === 2 && game.choice(LAKE) === PRESS_ON ? { label: 'Go back to the lake, and choose again', stage: 1 } : null,
  doneNote: (game) => {
    const road = game.choice(LAKE);
    if (road === PRESS_ON) return 'Your road: you pressed on with spent horses. In the Mahabharata, Arjuna stopped in the midst of the host and made the lake.';
    if (road === MAKE_THE_LAKE) return 'Your road: the lake, as the Mahabharata tells it.';
    return null;
  },
};
