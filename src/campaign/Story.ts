/**
 * The vocabulary the chapter scripts are written in.
 *
 * A stage is a generator function: it runs a little each frame and `yield`s
 * wherever it must wait (for a line to be read, a squad to fall, the player to
 * reach a place). `Story` supplies the waits, the screen furniture and the
 * helpers that put soldiers, chariots and markers on the field.
 */
import type { Object3D } from 'three';
import type { ChariotStyle } from '../art/chariot';
import { CHARIOT_ARJUNA } from '../art/chariot';
import type { EmblemId } from '../art/emblems';
import { LOOK_KRISHNA } from '../art/figures';
import { HORSE_COLORS } from '../art/horse';
import type { TintId } from '../art/soldiers';
import type { MusicMood } from '../audio/Audio';
import type { Game, Rules } from '../core/Game';
import type { GameEvents } from '../core/gameEvents';
import { clamp01 } from '../core/math';
import { Chariot, type ChariotOpts } from '../entities/Chariot';
import { Elephant, type ElephantOpts } from '../entities/Elephant';
import { Mark, Standard, type MarkKind } from '../entities/Fixtures';
import { Side, type Actor, type Hittable } from '../entities/types';
import { disposeTree } from '../entities/util';
import type { Unit, UnitKind } from '../entities/Units';
import type { ChoiceDef } from '../ui/Hud';
import type { Marker } from '../world/Markers';
import type { MoodId } from '../world/Sky';
import { heightAt } from '../world/terrain';
import type { ChapterMeta } from './meta';
import { verse, type VerseId } from './verses';

/** A stage script. Each `yield` waits one frame and returns the seconds that passed. */
export type Script = Generator<void, void, number>;

export interface SquadOpts {
  side: Side;
  x: number;
  z: number;
  n: number;
  /** One kind, or a pattern that is repeated along the ranks. */
  kinds: UnitKind | readonly UnitKind[];
  /** Label for counting the group. */
  squad?: number;
  /** Facing of the formation; by default toward the enemy's side of the field. */
  yaw?: number;
  /** Files abreast. */
  cols?: number;
  /** Metres between men. */
  gap?: number;
  /** March the whole formation to this point. */
  goalX?: number;
  goalZ?: number;
  tint?: TintId;
  aggro?: number;
  hp?: number;
  passive?: boolean;
}

export interface CarOpts extends ChariotOpts {
  brain?: 'skirmish' | 'none';
  orbit?: number;
  orbitDir?: number;
  range?: number;
  fireInterval?: number;
  volley?: number;
  arrowDamage?: number;
  cruise?: number;
  spread?: number;
}

export interface Fail {
  title: string;
  text: string;
}

const KRISHNA = 'Krishna';

export class Story {
  /** Set when the stage is lost by something other than Arjuna's fall. */
  failed: Fail | null = null;
  /** Seconds since the stage began. */
  elapsed = 0;
  private readonly offs: (() => void)[] = [];
  private readonly side: Script[] = [];
  private fadeA = 1;
  private barkT = 0;
  private inScene = false;

  constructor(readonly game: Game) {}

  // --- the runner's side -------------------------------------------------------

  /** Advance the background scripts and the timers. Called once a frame by the campaign. */
  update(dt: number): void {
    this.elapsed += dt;
    if (this.barkT > 0) {
      this.barkT -= dt;
      if (this.barkT <= 0 && !this.inScene) this.game.hud.clearSay();
    }
    for (let i = this.side.length - 1; i >= 0; i--) {
      if (this.side[i]!.next(dt).done) this.side.splice(i, 1);
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.side.length = 0;
  }

  /** The self-playing mode used by the automated tests. */
  get auto(): boolean {
    return this.game.debug.auto;
  }

  // --- waiting -----------------------------------------------------------------

  *wait(seconds: number): Script {
    let t = 0;
    while (t < seconds) t += yield;
  }

  /**
   * Wait until `test` holds. In the self-playing mode `cheat` is applied after
   * a moment (and again every half second) so that the stage completes.
   */
  *until(test: () => boolean, cheat?: () => void, cheatAfter = 0.4): Script {
    let t = 0;
    let next = cheatAfter;
    while (!test()) {
      t += yield;
      if (this.failed) return;
      if (this.auto && cheat && t >= next) {
        next = t + 0.5;
        cheat();
      }
    }
  }

  /** Run a script alongside the main one for as long as the stage lasts. */
  spawn(script: Script): void {
    this.side.push(script);
  }

  on<K extends keyof GameEvents>(type: K, fn: (payload: GameEvents[K]) => void): void {
    this.offs.push(this.game.events.on(type, fn));
  }

  /** The reader has asked to move on (Enter, a click, a tap). */
  private skipped(): boolean {
    const inp = this.game.input;
    // read every key so that none is left pending
    const a = inp.took('confirm');
    const b = inp.took('act');
    return a || b;
  }

  // --- the screen ----------------------------------------------------------------

  *fadeOut(seconds = 0.9): Script {
    while (this.fadeA < 1) {
      this.fadeA = Math.min(1, this.fadeA + (yield) / Math.max(0.01, seconds));
      this.game.hud.setFade(this.fadeA);
    }
  }

  *fadeIn(seconds = 1.1): Script {
    while (this.fadeA > 0) {
      this.fadeA = Math.max(0, this.fadeA - (yield) / Math.max(0.01, seconds));
      this.game.hud.setFade(this.fadeA);
    }
  }

  /** Black at once (a stage begins behind it). */
  black(): void {
    this.fadeA = 1;
    this.game.hud.setFade(1);
  }

  /** The card that names a chapter and the day of the war. */
  *titleCard(meta: ChapterMeta, stageName: string): Script {
    const hud = this.game.hud;
    hud.setTitle({
      kicker: `Chapter ${meta.numeral}  ·  ${meta.day}`,
      title: meta.title,
      deva: meta.deva,
      sub: stageName,
      chapter: meta.index,
    });
    this.game.audio.gong();
    let t = 0;
    while (t < 3.8) {
      t += yield;
      if ((t > 0.6 && this.skipped()) || (this.auto && t > 0.1)) break;
    }
    hud.setTitle(null);
  }

  objective(text: string | null, detail = ''): void {
    this.game.hud.setObjective(text, detail);
    if (text) this.game.audio.ui('select');
  }

  detail(text: string): void {
    this.game.hud.setDetail(text);
  }

  hint(text: string | null): void {
    this.game.hud.setHint(text);
  }

  toast(text: string): void {
    this.game.hud.toast(text);
  }

  /** A line of speech that is read before the script goes on. */
  *say(who: string, text: string, seconds?: number): Script {
    this.barkT = 0;
    this.game.hud.say(who, text);
    // every line stays three seconds on the screen (Hud.flash), and the story waits as long, unless told otherwise
    const hold = seconds ?? 3;
    this.game.talking(who, hold + 0.3);
    let t = 0;
    while (t < hold) {
      t += yield;
      if ((t > 0.4 && this.skipped()) || (this.auto && t > 0.05)) break;
    }
  }

  *krishna(text: string, seconds?: number): Script {
    yield* this.say(KRISHNA, text, seconds);
  }

  /** A line called out in the middle of the fighting: it does not hold anything up. */
  bark(who: string, text: string, seconds = 5): void {
    this.game.hud.say(who, text);
    this.game.talking(who, Math.min(seconds, 3));
    this.barkT = seconds;
  }

  hush(): void {
    this.barkT = 0;
    this.game.hud.clearSay();
    this.game.talking('', 0);
  }

  /** Show a verse of the Gita. The world stands still until the card is dismissed. */
  *verse(id: VerseId): Script {
    const g = this.game;
    g.hold = true;
    g.touch.release();
    // the card stands alone: no line of talk showing through it
    this.hush();
    g.hud.setVerse(verse(id), g.input.touch ? 'Tap to go on' : 'Click, or press Enter, to go on');
    g.audio.bell();
    let t = 0;
    for (;;) {
      t += yield;
      if ((t > 0.5 && this.skipped()) || (this.auto && t > 0.05)) break;
    }
    g.hud.setVerse(null);
    g.hold = false;
  }

  /**
   * Ask the player which road to take, and remember the answer in the save under `id`.
   * The world stands still while the card is up, and the mouse is let go so the roads can be
   * clicked. In self-play the road is `game.debug.pick` when that is set, else `fallback`.
   * Evaluates to the index of the road taken.
   */
  *choose(id: string, def: ChoiceDef, fallback = 0): Generator<void, number, number> {
    const g = this.game;
    const inp = g.input;
    g.hold = true;
    g.choosing = true;
    g.touch.release();
    inp.release();
    this.hush();
    let picked = -1;
    let byMouse = false;
    g.hud.setChoice(def, (i, mouse) => {
      picked = i;
      byMouse = mouse;
      // a click or a key is a gesture: take the mouse back now, while the browser allows it
      // (if it refuses, the mouse aims without being captured, as after any refused capture)
      if (g.state === 'play') inp.requestLock();
    });
    g.audio.bell();
    // the mouse is free from the frame the card appears (self-play leaves the pointer alone; see below)
    if (!this.auto) {
      inp.capture = false;
      if (inp.locked) inp.exitLock();
    }
    let t = 0;
    for (;;) {
      t += yield;
      if (picked >= 0) break;
      if (this.auto) {
        // self-play has no hand on the mouse: leave the pointer as it is, or its release would land after
        // the choice and pause the game
        if (t <= 0.05) continue;
        const want = g.debug.pick;
        picked = want >= 0 && want < def.options.length ? want : fallback;
        break;
      }
      // while the card is up the mouse stays free, even after a pause and a resume
      inp.capture = false;
      if (inp.locked) inp.exitLock();
    }
    g.hud.setChoice(null);
    // nothing pressed while choosing carries over into play
    inp.took('confirm');
    inp.took('act');
    inp.slot = -1;
    inp.capture = g.state === 'play';
    if (!byMouse) inp.release();
    g.choosing = false;
    g.hold = false;
    g.setChoice(id, picked);
    return picked;
  }

  // --- story scenes -----------------------------------------------------------------

  /** Take the controls: letterbox, the hero safe from harm. */
  beginScene(): void {
    const g = this.game;
    const p = g.player;
    this.inScene = true;
    p.frozen = true;
    p.invulnerable = true;
    p.targetable = false;
    g.hud.setScene(true);
    g.touch.release();
    g.input.release();
  }

  endScene(blend = 1.2): void {
    const g = this.game;
    const p = g.player;
    this.inScene = false;
    p.frozen = false;
    p.invulnerable = false;
    p.targetable = true;
    p.poseOverride = null;
    p.sceneClip = null;
    g.hud.setScene(false);
    g.hud.clearSay();
    g.rig.clearShot(blend);
  }

  /** Cut (or glide, with `seconds`) to a fixed view. */
  shot(px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov = 46, seconds = 0): void {
    this.game.rig.setShot(px, heightAt(px, pz) + py, pz, lx, heightAt(lx, lz) + ly, lz, fov, seconds);
  }

  /** Glide the current view to a new one over `seconds`, then go on. */
  *pan(
    from: readonly [number, number, number, number, number, number],
    to: readonly [number, number, number, number, number, number],
    seconds: number,
    fov = 46,
  ): Script {
    const rig = this.game.rig;
    const y = (x: number, h: number, z: number): number => heightAt(x, z) + h;
    rig.setShot(from[0], y(from[0], from[1], from[2]), from[2], from[3], y(from[3], from[4], from[5]), from[5], fov, 0);
    let t = 0;
    while (t < seconds) {
      t += yield;
      const u = clamp01(t / seconds);
      const k = u * u * (3 - 2 * u);
      const px = from[0] + (to[0] - from[0]) * k;
      const pz = from[2] + (to[2] - from[2]) * k;
      const ph = from[1] + (to[1] - from[1]) * k;
      const lx = from[3] + (to[3] - from[3]) * k;
      const lz = from[5] + (to[5] - from[5]) * k;
      const lh = from[4] + (to[4] - from[4]) * k;
      rig.moveShot(px, y(px, ph, pz), pz, lx, y(lx, lh, lz), lz);
      // a click or tap ends the glide where it was going, as it moves on every other story beat
      if ((t > 0.6 && this.skipped()) || (this.auto && t > 0.05)) {
        rig.moveShot(to[0], y(to[0], to[1], to[2]), to[2], to[3], y(to[3], to[4], to[5]), to[5]);
        break;
      }
    }
  }

  sky(id: MoodId): void {
    this.game.sky.setMood(id);
  }

  music(mood: MusicMood): void {
    this.game.audio.setMood(mood);
  }

  rules(patch: Partial<Rules>): void {
    Object.assign(this.game.rules, patch);
  }

  // --- putting things on the field -----------------------------------------------------

  /** Stand Arjuna somewhere, facing `yaw`, with the view behind him. */
  place(x: number, z: number, yaw: number): void {
    const g = this.game;
    g.player.reset(x, z, yaw);
    g.rig.face(yaw);
  }

  /** Arjuna's own chariot, Krishna at the reins. */
  arjunaCar(x: number, z: number, yaw: number): Chariot {
    const g = this.game;
    const car = new Chariot(g, {
      style: CHARIOT_ARJUNA,
      side: Side.Pandava,
      x,
      z,
      yaw,
      horse: HORSE_COLORS.white,
      driver: LOOK_KRISHNA,
      warrior: 'none',
      playerCar: true,
    });
    g.actors.push(car);
    g.car = car;
    return car;
  }

  /** Begin the stage already standing in the chariot. */
  mounted(x: number, z: number, yaw: number): Chariot {
    const car = this.arjunaCar(x, z, yaw);
    this.place(x, z, yaw);
    this.game.player.mount(this.game);
    return car;
  }

  chariot(o: CarOpts): Chariot {
    const g = this.game;
    const c = new Chariot(g, o);
    c.brain = o.brain ?? 'skirmish';
    if (o.orbit !== undefined) c.orbit = o.orbit;
    if (o.orbitDir !== undefined) c.orbitDir = o.orbitDir;
    if (o.range !== undefined) c.range = o.range;
    if (o.fireInterval !== undefined) c.fireInterval = o.fireInterval;
    if (o.volley !== undefined) c.volley = o.volley;
    if (o.arrowDamage !== undefined) c.arrowDamage = o.arrowDamage;
    if (o.cruise !== undefined) c.cruise = o.cruise;
    if (o.spread !== undefined) c.spread = o.spread;
    g.actors.push(c);
    return c;
  }

  /** A chariot of the rank and file. */
  car(side: Side, style: ChariotStyle, x: number, z: number, yaw: number, extra: Partial<CarOpts> = {}): Chariot {
    return this.chariot({ style, side, x, z, yaw, ...extra });
  }

  elephant(o: ElephantOpts & { fireInterval?: number; arrowDamage?: number; walk?: number; charge?: number }): Elephant {
    const g = this.game;
    const e = new Elephant(g, o);
    if (o.fireInterval !== undefined) e.fireInterval = o.fireInterval;
    if (o.arrowDamage !== undefined) e.arrowDamage = o.arrowDamage;
    if (o.walk !== undefined) e.walk = o.walk;
    if (o.charge !== undefined) e.charge = o.charge;
    g.actors.push(e);
    return e;
  }

  standard(x: number, z: number, side: Side, emblem: EmblemId, hp?: number): Standard {
    const s = new Standard(this.game, x, z, side, emblem, hp);
    this.game.actors.push(s);
    return s;
  }

  mark(kind: MarkKind, x: number, z: number, yaw = 0, mast = 7): Mark {
    const m = new Mark(this.game, kind, x, z, yaw, mast);
    this.game.actors.push(m);
    return m;
  }

  /** Put any other actor on the field. */
  add<T extends Actor>(a: T): T {
    this.game.actors.push(a);
    return a;
  }

  /** A piece of scenery that belongs to this stage only; it is taken away when the stage ends. */
  scenery<T extends Object3D>(obj: T): T {
    const scene = this.game.scene;
    scene.add(obj);
    this.offs.push(() => {
      scene.remove(obj);
      disposeTree(obj);
    });
    return obj;
  }

  /** The fighting stops: every soldier stands where he is, the great warriors lower their bows. */
  truce(): void {
    const g = this.game;
    for (const u of g.units.list) {
      if (!u.alive) continue;
      u.passive = true;
      u.targetable = false;
      u.target = null;
    }
    for (const a of g.actors) {
      if (a instanceof Chariot && !a.playerCar) {
        a.brain = 'none';
        a.holdFire = true;
        a.target = null;
        a.stopDriving();
      } else if (a instanceof Elephant) {
        a.idle = true;
        a.holdFire = true;
      }
    }
    g.arrows.clear();
  }

  /** Draw up a body of men in ranks. Returns the soldiers that could be raised. */
  squad(o: SquadOpts): Unit[] {
    const units = this.game.units;
    const kinds = typeof o.kinds === 'string' ? [o.kinds] : o.kinds;
    const yaw = o.yaw ?? (o.side === Side.Pandava ? Math.PI / 2 : -Math.PI / 2);
    const mounted = kinds.every((k) => k === 'rider');
    const gap = o.gap ?? (mounted ? 3.4 : 1.9);
    const cols = Math.max(1, o.cols ?? Math.min(o.n, Math.ceil(Math.sqrt(o.n * 2))));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // the formation's left is +X when it faces +Z
    const lx = fz;
    const lz = -fx;
    const out: Unit[] = [];
    for (let i = 0; i < o.n; i++) {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, o.n - row * cols);
      const col = i % cols;
      const across = (col - (inRow - 1) / 2) * gap + (Math.random() - 0.5) * 0.35;
      const back = row * gap + (Math.random() - 0.5) * 0.35;
      const ox = lx * across - fx * back;
      const oz = lz * across - fz * back;
      const u = units.spawn({
        kind: kinds[(row + col) % kinds.length]!,
        side: o.side,
        x: o.x + ox,
        z: o.z + oz,
        yaw,
        tint: o.tint,
        squad: o.squad,
        goalX: o.goalX === undefined ? undefined : o.goalX + ox,
        goalZ: o.goalZ === undefined ? undefined : o.goalZ + oz,
        hp: o.hp,
        aggro: o.aggro,
        passive: o.passive,
      });
      if (u) out.push(u);
    }
    return out;
  }

  /** Men of a tableau take up their arms. */
  rouse(units: readonly Unit[]): void {
    for (const u of units) {
      if (!u.alive) continue;
      u.passive = false;
      u.targetable = true;
    }
  }

  /** Send a body of men forward together, keeping their ranks. */
  march(units: readonly Unit[], dx: number, dz: number): void {
    for (const u of units) if (u.alive) u.orderTo(u.x + dx, u.z + dz);
  }

  marker(x: number, z: number, label = '', opts: { lift?: number; follow?: Marker['follow']; pillar?: boolean } = {}): Marker {
    return this.game.markers.add(x, z, label, opts);
  }

  /** A marker that rides on a foe. */
  tag(target: Hittable, label: string, lift?: number): Marker {
    return this.game.markers.add(target.x, target.z, label, {
      follow: target,
      pillar: false,
      lift: lift ?? target.height + 0.9,
    });
  }

  unmark(m: Marker | null): void {
    this.game.markers.remove(m);
  }

  // --- counting and common waits ---------------------------------------------------------

  /** Living Kaurava soldiers of a squad. */
  left(squad: number): number {
    return this.game.units.count(Side.Kaurava, squad);
  }

  near(x: number, z: number, r: number): boolean {
    const p = this.game.player;
    return Math.hypot(p.x - x, p.z - z) <= r;
  }

  /** Light a pillar at a place and wait for Arjuna to come to it. */
  *reach(x: number, z: number, r: number, label = ''): Script {
    const m = this.marker(x, z, label);
    yield* this.until(
      () => this.near(x, z, r),
      () => this.teleport(x, z),
    );
    this.unmark(m);
  }

  /** Wait for a squad to be destroyed, keeping the count on screen. */
  *rout(squad: number, noun = 'foes'): Script {
    yield* this.until(
      () => {
        const n = this.left(squad);
        this.detail(n > 0 ? `${n} ${noun} left` : '');
        return n === 0;
      },
      () => this.slay(squad),
    );
  }

  /** Wait until all of these have fallen. */
  *felled(actors: readonly Actor[], noun: string): Script {
    yield* this.until(
      () => {
        let n = 0;
        for (const a of actors) if (a.alive) n++;
        this.detail(n > 0 ? `${n} ${noun} left` : '');
        return n === 0;
      },
      () => {
        for (const a of actors) this.destroy(a);
      },
    );
  }

  // --- the self-playing mode's shortcuts -----------------------------------------------------

  /** Kill a Kaurava squad outright (or every Kaurava soldier, with -1). */
  slay(squad = -1): void {
    const g = this.game;
    for (const u of g.units.list) {
      if (u.alive && u.side === Side.Kaurava && !u.passive && (squad < 0 || u.squad === squad)) u.die(g, true);
    }
  }

  destroy(a: Actor): void {
    const g = this.game;
    if (!a.alive) return;
    if (a instanceof Chariot) {
      a.invulnerable = false;
      if (a.mortal) a.destroy(g, true);
      else a.onStrike(1e6, a.x, a.z, g, true);
    } else if (a instanceof Elephant) {
      a.invulnerable = false;
      if (a.mortal) a.fell(g, true);
      else a.onStrike(1e6, a.x, a.z, g, true);
    } else a.onStrike(1e6, a.x, a.z, g, true);
  }

  /** Put Arjuna (and the chariot, if he is in it) at a place. */
  teleport(x: number, z: number): void {
    const g = this.game;
    const p = g.player;
    if (p.mounted && g.car) g.car.teleport(x, z, g.car.yaw);
    else {
      p.x = x;
      p.z = z;
      p.y = heightAt(x, z);
    }
  }

  // --- losing -----------------------------------------------------------------------------

  /** End the stage as lost. The script should return straight after. */
  fail(title: string, text: string): void {
    if (!this.failed) this.failed = { title, text };
  }
}
