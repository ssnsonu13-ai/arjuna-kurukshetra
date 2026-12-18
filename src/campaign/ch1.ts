/**
 * Chapter I. Viṣāda: the camp before sunrise, where the hero learns his hands
 * again, and the hour between the two armies in which the Gita is spoken.
 */
import { poseBlessing, poseDespair } from '../art/anim';
import { CHARIOT_KAURAVA } from '../art/chariot';
import { LOOK_BHISHMA } from '../art/figures';
import { HORSE_COLORS } from '../art/horse';
import { lerp } from '../core/math';
import type { Chariot } from '../entities/Chariot';
import { Side } from '../entities/types';
import { PLACES } from '../world/Battlefield';
import type { Marker } from '../world/Markers';
import { heightAt } from '../world/terrain';
import type { ChapterDef } from './Campaign';
import { CAR_BHISHMA, CAR_DRONA, EAST, LOOK_DRONA, NORTH, SOUTH, WEST } from './common';
import { CHAPTER_META } from './meta';
import type { Script, Story } from './Story';

const META = CHAPTER_META[0]!;

// --- 1. The camp at dawn ---------------------------------------------------------------

function* camp(s: Story): Script {
  const g = s.game;
  const p = g.player;
  /** Pick the wording for the hands the player is using. */
  const say = (keys: string, thumbs: string): string => (g.input.touch ? thumbs : keys);
  const at = PLACES.campStart;
  const carAt = PLACES.campChariot;

  s.sky('dawn');
  s.music('calm');
  s.place(at.x, at.z, at.yaw);
  s.rules({ shoot: false, astras: false, roll: false, strike: false, conch: false, mount: false, dismount: false, drive: false });
  const car = s.arjunaCar(carAt.x, carAt.z, carAt.yaw);

  // The camp is awake: a guard along the road, men at the fires.
  s.squad({ side: Side.Pandava, x: carAt.x + 16, z: carAt.z - 9, n: 10, kinds: ['spear', 'sword'], cols: 5, yaw: SOUTH, passive: true });
  s.squad({ side: Side.Pandava, x: carAt.x + 16, z: carAt.z + 13, n: 10, kinds: ['spear', 'sword'], cols: 5, yaw: NORTH, passive: true });
  s.squad({ side: Side.Pandava, x: -297, z: -17, n: 3, kinds: 'sword', cols: 3, yaw: WEST, gap: 1.6, passive: true });
  s.squad({ side: Side.Pandava, x: -313, z: 68, n: 4, kinds: ['archer', 'spear'], cols: 2, yaw: EAST, gap: 1.7, passive: true });

  // The practice ground.
  const straw = PLACES.targets.map((t) => s.mark('straw', t.x, t.z, WEST));
  const bird = s.mark('bird', PLACES.birdMast.x, PLACES.birdMast.z, WEST, PLACES.birdMast.h);
  const post = s.mark('post', PLACES.post.x, PLACES.post.z);
  const sf = PLACES.strawField;
  for (const [dx, dz] of [
    [0, 0],
    [2.6, 1.4],
    [-2.2, 2.0],
    [1.0, -2.6],
    [-2.8, -1.6],
    [3.4, -1.8],
  ] as const) {
    s.mark('straw', sf.x + dx, sf.z + dz, WEST + dx * 0.1);
  }

  // --- the opening
  yield* s.titleCard(META, 'The Camp at Dawn');
  s.beginScene();
  s.spawn(s.fadeIn(2.4));
  yield* s.pan([-236, 15, -64, -292, 2, -8], [-252, 9, 44, -300, 2, 8], 9, 46);
  yield* s.verse('field');
  yield* s.say('Sanjaya', 'Seven armies stood with the sons of Pandu on that plain, O king, and eleven with your son. Eighteen days it lasted.');
  s.shot(at.x + 6.5, 1.7, at.z + 3.4, at.x, 1.45, at.z, 38);
  yield* s.say('Krishna', 'You are awake before the sun, Partha. Good. Loosen your arm before we drive out: the practice ground is to the south.');
  s.endScene(1.4);

  // --- walking
  s.objective('Walk to the practice ground');
  s.hint(
    say(
      '[W] [A] [S] [D] to walk  ·  move the mouse to look  ·  hold [Shift] to run',
      'The left thumb walks  ·  drag on the right to look',
    ),
  );
  yield* s.reach(PLACES.range.x, PLACES.range.z, 5, 'Practice ground');

  // --- the bow
  s.rules({ shoot: true });
  s.objective('Put an arrow in each straw man', '0 / 3');
  s.hint(
    say(
      'Hold [LMB] to draw Gandiva, and let go to loose. A longer draw sends the arrow flatter and harder.',
      'Hold the bow button to draw, slide to aim, and let go to loose. A longer draw flies flatter and harder.',
    ),
  );
  const tags: (Marker | null)[] = straw.map((m) => s.tag(m, '', 2.7));
  yield* s.until(
    () => {
      let n = 0;
      straw.forEach((m, i) => {
        if (m.arrows === 0) return;
        n++;
        if (tags[i]) {
          s.unmark(tags[i]!);
          tags[i] = null;
        }
      });
      s.detail(`${n} / 3`);
      return n === 3;
    },
    () => {
      const next = straw.find((m) => m.arrows === 0);
      if (next) next.arrows++;
    },
  );
  g.audio.bell();

  // --- Drona's bird
  s.objective(null);
  s.hint(null);
  yield* s.say('Krishna', "Do you remember Drona's wooden bird? Your brothers saw the tree, the branch, the sky. What did you see?");
  yield* s.say('Arjuna', 'Only the head of the bird.');
  s.objective("Strike Drona's bird on its mast");
  s.hint(
    say(
      'Hold [RMB] to steady your aim. The ring closes as you draw; loose when it is whole.',
      'Keep the bow button held to steady your aim. Loose when the ring is whole.',
    ),
  );
  const birdTag = s.tag(bird, 'The bird', 1.7);
  yield* s.until(
    () => bird.arrows > 0,
    () => {
      bird.arrows++;
    },
  );
  s.unmark(birdTag);
  g.audio.bell();

  // --- rolling
  s.rules({ roll: true });
  s.objective('Roll, as you would under a flight of arrows');
  s.hint(
    say(
      'Press [C] while moving to roll. For a moment nothing can touch you.',
      'Tap the roll button while moving. For a moment nothing can touch you.',
    ),
  );
  let rolled = false;
  s.on('roll', () => {
    rolled = true;
  });
  yield* s.until(
    () => rolled,
    () => {
      rolled = true;
    },
  );

  // --- the stave of the bow
  s.rules({ strike: true });
  s.objective('Strike the wrestling post twice with the stave of the bow', '0 / 2');
  s.hint(
    say(
      'Press [V] to strike when a foe is too close to draw on.',
      'Tap the strike button when a foe is too close to draw on.',
    ),
  );
  const postTag = s.tag(post, 'The post', 2.5);
  yield* s.until(
    () => {
      s.detail(`${Math.min(2, post.blows)} / 2`);
      return post.blows >= 2;
    },
    () => {
      post.blows = 2;
    },
  );
  s.unmark(postTag);

  // --- the first astra
  s.rules({ astras: true });
  s.objective(null);
  s.hint(null);
  yield* s.say('Krishna', 'Now the weapon Drona handed down to you. Call the fire into the arrow.');
  s.objective('Burn the straw men with the Āgneya');
  s.hint(
    say(
      'Press [1] for the Āgneyāstra, then draw deep and loose. Astras spend _tejas_, the blue bar. [Q] returns to plain arrows.',
      'Tap the flame on the arrow belt, then draw deep and loose. Astras spend _tejas_, the blue bar.',
    ),
  );
  const strawTag = s.marker(sf.x, sf.z, 'Straw men');
  let burned = false;
  s.on('astra', (e) => {
    if (e.byPlayer && e.id === 'agneya' && Math.hypot(e.x - sf.x, e.z - sf.z) < 11) burned = true;
  });
  yield* s.until(
    () => burned,
    () => g.astras.detonate(g, 'agneya', sf.x, heightAt(sf.x, sf.z), sf.z, true, Side.Pandava),
  );
  s.unmark(strawTag);
  yield* s.wait(1.6);
  p.select(null);

  // --- the chariot
  s.objective(null);
  s.hint(null);
  s.music('march');
  g.audio.trumpet(p.x + 60, p.z);
  yield* s.say('Krishna', 'Listen. Bhishma has blown his conch, and the whole Kuru host has answered him. It is time. Come to the chariot.');
  s.rules({ mount: true });
  s.objective('Go to the chariot, where Krishna waits');
  s.hint(say('Press [F] beside the chariot to mount.', 'Tap the prompt beside the chariot to mount.'));
  const carTag = s.marker(car.x, car.z, 'The chariot');
  yield* s.until(
    () => p.mounted,
    () => p.mount(g),
  );
  s.unmark(carTag);
  s.objective(null);
  s.hint(null);
  yield* s.wait(0.6);
  yield* s.verse('whiteHorses');

  // --- Devadatta
  s.rules({ conch: true });
  s.objective('Sound Devadatta');
  s.hint(
    say(
      'Press [R] to blow the conch. Its roar scatters the men around you and gives back a little tejas.',
      'Tap the conch button. Its roar scatters the men around you and gives back a little tejas.',
    ),
  );
  let blown = false;
  s.on('conch', () => {
    blown = true;
  });
  yield* s.until(
    () => blown,
    () => {
      blown = true;
    },
  );
  s.objective(null);
  s.hint(null);
  yield* s.wait(s.auto ? 0.1 : 2.6);
  yield* s.verse('conches');

  // --- out between the armies
  yield* s.say('Arjuna', 'Let me look at them, Krishna: at the men I must fight when this war begins.');
  yield* s.verse('between');
  s.rules({ drive: true });
  const mid = PLACES.midfield;
  s.objective('Drive out between the two armies');
  s.hint(
    say(
      '[W] drives on, [S] reins in, [A] [D] turn the team. Hold [Shift] to gallop. You can shoot from the car.',
      'Push the left stick forward to drive and sideways to turn. You can shoot from the car.',
    ),
  );
  // the vanguard is moving up as they pass
  const van = [
    ...s.squad({ side: Side.Pandava, x: -196, z: -34, n: 12, kinds: ['spear', 'sword'], cols: 6 }),
    ...s.squad({ side: Side.Pandava, x: -196, z: 34, n: 12, kinds: ['sword', 'archer'], cols: 6 }),
  ];
  s.march(van, 150, 0);
  s.spawn(
    (function* (): Script {
      yield* s.until(() => p.x > -200);
      s.hint(null);
      yield* s.until(() => p.x > -150);
      s.bark('Krishna', 'Seven armies behind us, Partha, and eleven before. Look well.', 6);
      yield* s.until(() => p.x > -40);
      s.bark('Sanjaya', 'And Hrishikesha drove that best of chariots out, and drew rein between the two hosts.', 6);
    })(),
  );
  yield* s.reach(mid.x, mid.z, 14, 'Between the armies');
  s.objective(null);
  s.hint(null);
  yield* s.fadeOut(1.3);
}

// --- 2. Between the two armies ------------------------------------------------------------

function* between(s: Story): Script {
  const g = s.game;
  const p = g.player;
  const mid = PLACES.midfield;

  s.sky('morning');
  s.music('silence');
  const car = s.mounted(mid.x, mid.z, EAST);
  s.beginScene();

  // The front of the Kuru host, a bowshot away: the grandsire and the teacher before it.
  const front = mid.x + 74;
  const still = { brain: 'none' as const, hp: 400 };
  const bhishma = s.chariot({
    style: CAR_BHISHMA,
    side: Side.Kaurava,
    x: front,
    z: mid.z - 7,
    yaw: WEST,
    horse: HORSE_COLORS.white,
    warrior: LOOK_BHISHMA,
    ...still,
  });
  const drona = s.chariot({
    style: CAR_DRONA,
    side: Side.Kaurava,
    x: front,
    z: mid.z + 9,
    yaw: WEST,
    horse: HORSE_COLORS.red,
    warrior: LOOK_DRONA,
    ...still,
  });
  for (const c of [bhishma, drona]) {
    c.invulnerable = true;
    c.targetable = false;
    c.holdFire = true;
  }
  const kuru = [
    ...s.squad({ side: Side.Kaurava, x: front + 13, z: mid.z - 26, n: 12, kinds: ['spear', 'sword'], cols: 6, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: front + 13, z: mid.z + 27, n: 12, kinds: ['sword', 'spear'], cols: 6, squad: 1, passive: true }),
    ...s.squad({ side: Side.Kaurava, x: front + 24, z: mid.z, n: 8, kinds: 'archer', cols: 8, squad: 1, passive: true }),
  ];
  const ours = [
    ...s.squad({ side: Side.Pandava, x: mid.x - 30, z: mid.z - 22, n: 10, kinds: ['spear', 'sword'], cols: 5, passive: true }),
    ...s.squad({ side: Side.Pandava, x: mid.x - 30, z: mid.z + 22, n: 10, kinds: ['sword', 'archer'], cols: 5, passive: true }),
  ];

  // --- the song
  let sunk = 0;
  let sinkTo = 0;
  let pray = 0;
  let prayTo = 0;
  let bless = 0;
  let blessTo = 0;
  s.spawn(
    (function* (): Script {
      for (;;) {
        const k = 1 - Math.exp(-2.4 * (yield));
        sunk += (sinkTo - sunk) * k;
        pray += (prayTo - pray) * k;
        bless += (blessTo - bless) * k;
      }
    })(),
  );
  p.poseOverride = (pose, t) => {
    poseDespair(pose, t, sunk);
    if (pray > 0.01) {
      // the hands come together over the bowed breast
      pose.lFlex = lerp(pose.lFlex, 0.75, pray);
      pose.rFlex = lerp(pose.rFlex, 0.75, pray);
      pose.lYaw = -0.5 * pray;
      pose.rYaw = 0.5 * pray;
      pose.lElbow = lerp(pose.lElbow, 2.0, pray);
      pose.rElbow = lerp(pose.rElbow, 2.0, pray);
      pose.headPitch = lerp(pose.headPitch, 0.2, pray);
    }
  };
  // he sinks to his knees on the chariot's floor (motion capture, where it has loaded)
  p.sceneClip = { name: 'kneel', k: () => sunk };
  car.driverPose = (pose) => {
    poseBlessing(pose, bless);
    pose.torsoYaw = 0.9 * bless;
    pose.headYaw = 0.5 * bless;
  };

  s.shot(mid.x - 10, 3.4, mid.z + 5.5, front, 2.2, mid.z, 44);
  yield* s.fadeIn(1.6);
  yield* s.say('Krishna', 'Partha, behold these Kurus, assembled.');
  yield* s.pan([front - 17, 2.3, mid.z - 30, front + 4, 2.0, mid.z - 8], [front - 17, 2.3, mid.z + 28, front + 4, 2.0, mid.z + 10], 9, 40);
  yield* s.say('Sanjaya', 'There Arjuna saw, standing in both armies, fathers and grandfathers, teachers, uncles, brothers, sons and friends.');
  s.shot(mid.x + 5.2, 2.5, mid.z + 3.2, mid.x - 0.4, 2.15, mid.z, 34);
  yield* s.say('Arjuna', 'The grandsire, who held me on his knee. Drona, who put this bow in my hands. Krishna, my limbs give way, and my mouth is dry.');
  yield* s.verse('gandivaSlips');
  p.bowDropped = true;
  g.audio.thud(p.x, p.z, 0.7);
  sinkTo = 1;
  yield* s.wait(2.2);
  yield* s.verse('sinksDown');

  s.shot(mid.x + 6.4, 2.2, mid.z - 3.6, mid.x + 0.2, 2.0, mid.z, 32);
  blessTo = 1;
  yield* s.wait(0.8);
  yield* s.verse('arise');
  yield* s.say('Arjuna', 'How shall I loose arrows at Bhishma and Drona, who are worthy of my worship? I do not know which is better: that we should conquer them, or they us.');
  prayTo = 1;
  yield* s.verse('disciple');
  yield* s.pan([mid.x - 13, 5.2, mid.z - 15, mid.x, 1.8, mid.z], [mid.x + 14, 3.2, mid.z - 12, mid.x, 1.8, mid.z], 12, 40);
  yield* s.verse('unborn');
  yield* s.verse('ownDuty');
  yield* s.verse('action');
  s.shot(mid.x + 5.2, 2.5, mid.z + 3.2, mid.x - 0.4, 2.15, mid.z, 34);
  yield* s.say('Sanjaya', 'So, between the two armies, the Lord spoke the Song; and when it was ended, Arjuna took up his bow.');
  sinkTo = 0;
  prayTo = 0;
  blessTo = 0;
  yield* s.wait(1.5);
  p.bowDropped = false;
  yield* s.verse('doubtsGone');

  // --- the first day
  s.shot(mid.x - 10, 3.4, mid.z - 5.5, front, 2.2, mid.z, 44);
  g.audio.conch();
  s.music('battle');
  yield* s.wait(s.auto ? 0.1 : 2.2);
  yield* s.verse('tumult');
  car.driverPose = null;
  s.endScene(1.4);

  // The commanders fall back behind their line, and the line comes on.
  const retire = (c: Chariot, z: number): void => {
    c.driveTo(290, z, 9);
    s.spawn(
      (function* (): Script {
        yield* s.until(() => !c.driving || c.x > 270);
        g.removeActor(c);
      })(),
    );
  };
  retire(bhishma, -70);
  retire(drona, 70);
  s.rouse(kuru);
  s.rouse(ours);
  s.march(kuru, -(front - mid.x) + 22, 0);
  s.march(ours, 46, 0);

  s.objective('Break the Kaurava vanguard');
  s.hint('From the car you can ride men down at the gallop. The men of the vanguard wear crimson; your own wear saffron.');
  s.spawn(
    (function* (): Script {
      yield* s.wait(14);
      s.hint(null);
    })(),
  );
  yield* s.rout(1, 'of the vanguard');
  s.hint(null);

  // Their standards
  const standards = [
    s.standard(mid.x + 112, mid.z - 36, Side.Kaurava, 'kaurava'),
    s.standard(mid.x + 124, mid.z, Side.Kaurava, 'kaurava'),
    s.standard(mid.x + 112, mid.z + 36, Side.Kaurava, 'kaurava'),
  ];
  const flagTags: (Marker | null)[] = standards.map((f) => s.tag(f, 'Standard', 7.2));
  for (const f of standards) {
    s.squad({ side: Side.Kaurava, x: f.x + 3, z: f.z, n: 6, kinds: ['spear', 'archer', 'sword'], cols: 3, squad: 2 });
  }
  s.objective('Bring down the three standards of their line', '');
  s.bark('Krishna', 'Men fight under their standard and lose heart when it falls. Cut them down, Partha.', 6);
  yield* s.until(
    () => {
      let n = 0;
      standards.forEach((f, i) => {
        if (f.alive) n++;
        else if (flagTags[i]) {
          s.unmark(flagTags[i]!);
          flagTags[i] = null;
        }
      });
      s.detail(n > 0 ? `${n} standing` : '');
      return n === 0;
    },
    () => {
      for (const f of standards) s.destroy(f);
    },
  );

  // Two chariot-warriors come out to stop him
  const cars = [
    s.car(Side.Kaurava, CHARIOT_KAURAVA, mid.x + 190, mid.z - 30, WEST, { hp: 110, fireInterval: 3.2 }),
    s.car(Side.Kaurava, CHARIOT_KAURAVA, mid.x + 190, mid.z + 30, WEST, { hp: 110, fireInterval: 3.2, orbitDir: -1 }),
  ];
  const carTags: (Marker | null)[] = cars.map((c) => s.tag(c, 'Chariot', 4.2));
  s.objective('Overturn the two chariots sent against you');
  s.bark('Krishna', 'Chariot-warriors. Aim high, above the rail of the car.', 6);
  yield* s.until(
    () => {
      let n = 0;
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
      for (const c of cars) s.destroy(c);
    },
  );

  // --- evening
  s.objective(null);
  s.truce();
  s.music('calm');
  yield* s.wait(1.2);
  s.beginScene();
  s.sky('sunset');
  s.shot(p.x - 12, 4, p.z + 9, p.x + 30, 3, p.z - 6, 46);
  yield* s.say('Sanjaya', 'So the first day ended. For ten days Bhishma, son of Ganga, held the Kuru host together, and no one could stand before him.');
  yield* s.fadeOut(1.5);
}

export const CHAPTER_1: ChapterDef = {
  stages: [
    { name: 'The Camp at Dawn', run: camp },
    { name: 'Between the Two Armies', run: between },
  ],
};
