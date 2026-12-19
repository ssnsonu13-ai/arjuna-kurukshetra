/**
 * The hub. Owns the renderer, the world and every system, runs the frame, and
 * moves between the title, the play, the pause and the outcome screens.
 */
import { flushTally } from './tally';
import { count } from './count';
import { PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { HorseRenderer } from '../art/horse';
import { Birds } from '../world/Birds';
import { installGrade } from './grade';
import { BlobShadows, SoldierRenderer } from '../art/soldiers';
import { Audio } from '../audio/Audio';
import { Campaign } from '../campaign/Campaign';
import { CHAPTERS } from '../campaign/chapters';
import type { Fail } from '../campaign/Story';
import { COUNSEL, verse } from '../campaign/verses';
import { TEJAS_MAX, TEJAS_PER_KILL } from '../combat/astras';
import { accuracy } from '../combat/damage';
import { Arrows } from '../entities/Arrows';
import { Astras } from '../entities/Astras';
import { Chariot } from '../entities/Chariot';
import { Elephant } from '../entities/Elephant';
import { Standard } from '../entities/Fixtures';
import { Fx } from '../entities/Fx';
import { Player } from '../entities/Player';
import { HitResult, Side, type Actor } from '../entities/types';
import { Units, type Unit } from '../entities/Units';
import { Hud } from '../ui/Hud';
import { Menus } from '../ui/Menus';
import { Touch } from '../ui/Touch';
import { Battlefield, PLACES } from '../world/Battlefield';
import { Flora } from '../world/Flora';
import { HeroRig } from '../art/rig';
import { setSculptDetail } from '../art/body';
import { Markers } from '../world/Markers';
import { Sky } from '../world/Sky';
import { CameraRig, type Followed } from './CameraRig';
import { Emitter } from './events';
import type { GameEvents } from './gameEvents';
import { Input } from './Input';
import { clamp, clamp01 } from './math';
import { pixelRatioFor, resolveQuality, type QualitySpec } from './quality';
import {
  browserStorage,
  CHAPTER_COUNT,
  completeChapter,
  eraseProgress,
  loadSave,
  writeSave,
  type Quality,
  type SaveData,
  type StorageLike,
} from './save';

export type GameState = 'title' | 'play' | 'paused' | 'over';

export interface Stats {
  /** Plain arrows loosed, and those that struck. */
  shots: number;
  hits: number;
  kills: number;
  /** Times Arjuna has fallen in this chapter. */
  falls: number;
  /** Seconds played in this chapter. */
  seconds: number;
}

/** What the hero may do at the moment; the tutorial opens these one by one. */
export interface Rules {
  shoot: boolean;
  astras: boolean;
  roll: boolean;
  strike: boolean;
  conch: boolean;
  mount: boolean;
  dismount: boolean;
  drive: boolean;
  jump: boolean;
}

export interface Prompt {
  text: string;
  run: () => void;
}

function allRules(): Rules {
  return { shoot: true, astras: true, roll: true, strike: true, conch: true, mount: true, dismount: true, drive: true, jump: true };
}

const BASE_ARCHER_ERROR = 0.03;
/** Wrecks and fallen beasts are cleared away once there are more than this many. */
const MAX_WRECKS = 7;

export class Game {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(60, 1, 0.12, 2400);
  readonly spec: QualitySpec;
  readonly sky: Sky;
  readonly field: Battlefield;
  readonly input: Input;
  readonly rig: CameraRig;
  readonly fx: Fx;
  readonly arrows: Arrows;
  readonly units: Units;
  readonly soldiers: SoldierRenderer;
  readonly horses: HorseRenderer;
  readonly blobs: BlobShadows;
  readonly actors: Actor[] = [];
  readonly player: Player;
  readonly astras: Astras;
  readonly audio = new Audio();
  readonly events = new Emitter<GameEvents>();
  readonly markers: Markers;
  readonly flora: Flora;
  private readonly birds: Birds;
  readonly hud: Hud;
  readonly menus: Menus;
  readonly touch: Touch;
  readonly campaign: Campaign;

  /** Arjuna's chariot, when the stage has one. */
  car: Chariot | null = null;
  save: SaveData;
  state: GameState = 'title';
  readonly stats: Stats = { shots: 0, hits: 0, kills: 0, falls: 0, seconds: 0 };
  /** Eased a little each time Arjuna falls, so that no one is stuck for long. */
  readonly balance = { enemyDamage: 1, archerError: BASE_ARCHER_ERROR };
  readonly rules: Rules = allRules();
  /** World time in seconds; stands still while the world is held. */
  time = 0;
  /** Who has a line on the screen, and until when (world time): figures may gesture as they speak. */
  speaking = '';
  speakingUntil = 0;
  /** World seconds simulated by the last tick (0 when paused or held), for animation blends. */
  renderDt = 0;
  /** The player's hands are on the controls. */
  controlsLive = false;
  /** Objective markers are shown. */
  hudLive = false;
  /** A card is up: the world waits. */
  hold = false;
  /** A choice card is up: the mouse is free to pick a road, and letting it go does not pause. */
  choosing = false;
  /** What [F] would do right now. */
  prompt: Prompt | null = null;
  /** `pick`: in self-play, the road taken at a choice (-1: the one the story would take). */
  readonly debug = { auto: false, pick: -1 };
  /**
   * The cheat is on: every chapter is open, and the pause menu offers to win the chapter in play.
   * Turned on by adding ?cheat to the address, or by typing "gandiva" on the title screen.
   */
  cheat = false;

  private readonly storage: StorageLike | null;
  private readonly follow: Followed = { x: 0, y: 0, z: 0, mounted: false };
  private readonly deadAt = new Map<Actor, number>();
  private last = 0;
  private manual = false;
  private touchMode = false;
  private sweepT = 0;
  private counselAt = Math.floor(Math.random() * COUNSEL.length);
  private lost = false;

  constructor(readonly canvas: HTMLCanvasElement, private readonly ui: HTMLElement) {
    this.storage = browserStorage();
    this.save = loadSave(this.storage);
    const params = new URLSearchParams(location.search);
    const forced = params.get('quality');
    const setting: Quality =
      forced === 'low' || forced === 'medium' || forced === 'high' ? forced : this.save.settings.quality;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.spec = resolveQuality(setting, {
      coarsePointer: coarse,
      cores: nav.hardwareConcurrency || 4,
      memory: nav.deviceMemory ?? 0,
    });
    const spec = this.spec;
    // phones and the low setting get figures sculpted on a coarser grid: fewer triangles, the same shapes
    setSculptDetail(spec.level === 'low' || coarse ? 'coarse' : 'fine');

    this.renderer = new WebGLRenderer({ canvas, antialias: spec.antialias, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = spec.shadows;
    this.renderer.shadowMap.type = PCFShadowMap;
    installGrade(this.renderer);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.pause();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
    });

    this.sky = new Sky(this.scene, spec.shadows, spec.shadowSize, spec.level === 'low');
    this.field = new Battlefield(this.scene, spec);
    this.flora = new Flora(this.scene, spec);
    this.birds = new Birds(this.scene, spec.level === 'low' ? 8 : spec.level === 'medium' ? 14 : 21);
    this.soldiers = new SoldierRenderer(this.scene, spec.unitCap + 120);
    this.horses = new HorseRenderer(this.scene, 150);
    this.blobs = new BlobShadows(this.scene, spec.unitCap + 260);
    this.fx = new Fx(this.scene, spec.particleCap);
    this.arrows = new Arrows(this.scene, 520);
    this.units = new Units(spec.unitCap);
    this.astras = new Astras(this.scene);
    this.markers = new Markers(this.scene);
    this.input = new Input(canvas);
    this.input.touch = coarse;
    this.rig = new CameraRig(this.camera);
    this.player = new Player(this);

    this.hud = new Hud(ui, this);
    this.touch = new Touch(ui, this);
    this.menus = new Menus(ui, this);
    this.campaign = new Campaign(this);

    this.wire();
    this.applySettings(false);
    this.resize();
    this.toTitle();
  }

  // --- wiring --------------------------------------------------------------------

  private wire(): void {
    const inp = this.input;
    inp.attach();
    inp.onGesture = () => this.audio.unlock();
    inp.onLockChange = (locked) => {
      if (!locked && this.state === 'play' && !this.choosing) this.pause();
    };
    // A click or a tap moves a story scene on.
    this.canvas.addEventListener('pointerdown', () => {
      this.audio.unlock();
      if (this.state === 'play' && (this.player.frozen || this.hold)) inp.press('confirm');
    });
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.state === 'play') this.pause();
        this.audio.setPaused(true);
      } else if (this.state !== 'paused') this.audio.setPaused(false);
    });

    const ev = this.events;
    ev.on('arrowHit', (e) => {
      if (!e.byPlayer) return;
      if (e.result === HitResult.Kill) return; // the kill event marks it
      this.hud.hitMarker(e.result === HitResult.Blocked ? 'block' : e.result === HitResult.Critical ? 'crit' : 'hit');
      this.audio.tick(false);
    });
    ev.on('kill', (e) => {
      if (!e.byPlayer || e.side !== Side.Kaurava) return;
      this.hud.hitMarker('kill');
      this.audio.tick(true);
    });
    ev.on('hurt', (e) => this.hud.damage(e.amount));
  }

  private readonly resize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(pixelRatioFor(w, h, window.devicePixelRatio || 1, this.spec.pixelBudget));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  // --- services for the world ------------------------------------------------------

  /** A soldier, a chariot, an elephant or a standard has fallen. */
  noteKill(side: Side, byPlayer: boolean, x: number, y: number, z: number, unit: Unit | null, actor: Actor | null): void {
    if (actor) this.deadAt.set(actor, this.time);
    if (byPlayer && side === Side.Kaurava && !(actor instanceof Standard)) {
      this.stats.kills++;
      const p = this.player;
      p.tejas = Math.min(TEJAS_MAX, p.tejas + TEJAS_PER_KILL);
    }
    this.events.emit('kill', { unit, actor, side, byPlayer, x, y, z });
  }

  /** Shake the view for something that happened at a place; it fades with distance. */
  shake(amount: number, x: number, z: number): void {
    const c = this.camera.position;
    const k = clamp01(1 - Math.hypot(x - c.x, z - c.z) / 70);
    if (k > 0) this.rig.shake(amount * k);
  }

  /** Offer an action on [F] for this frame. The first offer of a frame wins. */
  offer(text: string, run: () => void): void {
    if (!this.prompt) this.prompt = { text, run };
  }

  toast(text: string): void {
    this.hud.toast(text);
  }

  /** Empty the field for a new stage. */
  resetWorld(): void {
    for (const a of this.actors) a.dispose(this);
    this.actors.length = 0;
    this.deadAt.clear();
    this.car = null;
    this.units.clear();
    this.arrows.clear();
    this.fx.clear();
    this.astras.clear();
    this.markers.clear();
    this.hud.reset();
    this.hud.setFade(0);
    Object.assign(this.rules, allRules());
    this.hold = false;
    // a card left up by a stage that was abandoned (the title, a restart, the cheat) asks nothing now
    this.choosing = false;
    this.prompt = null;
    this.rig.clearShot(0);
    this.player.reset(PLACES.campStart.x, PLACES.campStart.z, PLACES.campStart.yaw);
    this.player.setDiadem(true);
    this.player.select(null);
    this.rig.face(PLACES.campStart.yaw);
    this.input.release();
  }

  /** This fallen thing is part of the story: never clear it away. */
  keepWreck(a: Actor): void {
    this.deadAt.delete(a);
  }

  /** Take a wreck or anything else off the field. */
  removeActor(a: Actor): void {
    const i = this.actors.indexOf(a);
    if (i < 0) return;
    this.actors.splice(i, 1);
    this.deadAt.delete(a);
    if (this.car === a) this.car = null;
    a.dispose(this);
  }

  // --- moving between screens --------------------------------------------------------

  get chapterLabel(): string {
    return this.campaign.label;
  }

  toTitle(): void {
    this.state = 'title';
    this.input.capture = false;
    this.input.exitLock();
    this.canvas.classList.remove('playing');
    this.campaign.startTitle();
    this.hud.show(false);
    this.menus.showTitle();
    this.audio.setPaused(false);
  }

  startChapter(chapter: number, stage: number): void {
    this.audio.unlock();
    if (stage === 0 || chapter !== this.campaign.chapter) {
      const s = this.stats;
      s.shots = s.hits = s.kills = s.falls = s.seconds = 0;
    }
    this.balance.enemyDamage = 1;
    this.balance.archerError = BASE_ARCHER_ERROR;
    this.campaign.start(chapter, stage);
    this.checkpoint(this.campaign.chapter, this.campaign.stage);
    count(`chapter-${this.campaign.chapter + 1}-${stage === 0 ? 'started' : 'resumed'}`);
    this.enterPlay();
  }

  /** Begin the current stage again from its checkpoint. */
  restartStage(): void {
    this.campaign.start(this.campaign.chapter, this.campaign.stage);
    this.enterPlay();
  }

  /** Go back to an earlier checkpoint of the chapter in play (to choose a road again), keeping the chapter's tally. */
  restartAt(stage: number): void {
    const chapter = this.campaign.chapter;
    this.campaign.start(chapter, stage);
    this.checkpoint(chapter, this.campaign.stage);
    this.enterPlay();
  }

  /** The road taken at the choice `id`, or null when it has not been put to the player. */
  choice(id: string): number | null {
    return this.save.choices[id] ?? null;
  }

  setChoice(id: string, index: number | null): void {
    const next = { ...this.save.choices };
    if (index === null) delete next[id];
    else next[id] = index;
    this.save.choices = next;
    this.persist();
  }

  private enterPlay(): void {
    this.state = 'play';
    this.menus.hide();
    this.hud.show(true);
    this.input.release();
    this.input.capture = true;
    this.input.requestLock();
    this.canvas.classList.add('playing');
    this.audio.setPaused(false);
  }

  pause(): void {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.input.capture = false;
    this.input.release();
    this.touch.release();
    this.input.exitLock();
    this.canvas.classList.remove('playing');
    this.audio.setPaused(true);
    this.menus.showPause();
  }

  resume(): void {
    if (this.state !== 'paused' || this.lost) return;
    this.state = 'play';
    this.menus.hide();
    this.input.capture = true;
    this.input.requestLock();
    this.canvas.classList.add('playing');
    this.audio.setPaused(false);
  }

  private leavePlay(): void {
    this.state = 'over';
    this.hud.show(false);
    this.input.capture = false;
    this.input.release();
    this.touch.release();
    this.input.exitLock();
    this.canvas.classList.remove('playing');
  }

  /** Remember where to resume. */
  checkpoint(chapter: number, stage: number): void {
    this.save.chapter = chapter;
    this.save.stage = stage;
    this.save.unlocked = Math.max(this.save.unlocked, chapter);
    this.persist();
  }

  /** Arjuna has fallen, or the stage was lost some other way. */
  onFallen(fail: Fail | null): void {
    this.stats.falls++;
    // Ease the fight a little each time.
    this.balance.enemyDamage = Math.max(0.5, this.balance.enemyDamage * 0.86);
    this.balance.archerError = Math.min(0.065, this.balance.archerError * 1.14);
    this.leavePlay();
    this.audio.fall();
    this.audio.setMood('lament');
    const id = COUNSEL[this.counselAt % COUNSEL.length]!;
    this.counselAt++;
    this.menus.showFallen({
      title: fail?.title ?? 'Arjuna has fallen',
      text: fail?.text ?? 'The arrows found him. But the charioteer has not let go of the reins.',
      verse: verse(id),
      retreat: CHAPTERS[this.campaign.chapter]?.retreat?.(this, this.campaign.stage) ?? null,
    });
  }

  /** Open every chapter, for this visit; the chapters reached stay open after it. */
  enableCheat(): void {
    if (this.cheat) return;
    this.cheat = true;
    this.save.unlocked = CHAPTER_COUNT - 1;
    this.persist();
    this.audio.ui('select');
    // the screen up now is drawn again, so it shows what the cheat changed
    if (this.menus.current === 'title') this.menus.showTitle();
    else if (this.menus.current === 'chapters') this.menus.showChapters();
    else if (this.menus.current === 'pause') this.menus.showPause();
  }

  /** The cheat's other half: the chapter in play is won at once, and the next one opened. No record is kept of it. */
  winChapter(): void {
    if (!this.cheat || (this.state !== 'play' && this.state !== 'paused')) return;
    this.audio.setPaused(false);
    this.onChapterDone(this.campaign.chapter, true);
  }

  onChapterDone(index: number, cheated = false): void {
    const s = this.stats;
    const acc = accuracy(s.hits, s.shots);
    const records = this.save.records;
    this.save = completeChapter(this.save, index, Math.round(s.seconds), acc);
    flushTally();
    if (!cheated) count(`chapter-${index + 1}-finished`);
    // a chapter won by the cheat sets no best time
    if (cheated) this.save.records = records;
    this.persist();
    this.leavePlay();
    this.audio.gong();
    this.audio.setMood('calm');
    const note = CHAPTERS[index]?.doneNote?.(this) ?? null;
    this.menus.showChapterDone({ index, seconds: Math.round(s.seconds), accuracy: acc, kills: s.kills, falls: s.falls, note });
  }

  showEnding(): void {
    this.menus.showEnding();
  }

  // --- settings and the save -----------------------------------------------------------

  applySettings(write = true): void {
    const st = this.save.settings;
    this.audio.setSfx(st.sfx);
    this.audio.setMusic(st.music);
    this.rig.shakeEnabled = st.shake;
    if (write) this.persist();
  }

  eraseProgress(): void {
    this.save = eraseProgress(this.save);
    this.persist();
  }

  private persist(): void {
    writeSave(this.storage, this.save);
  }

  private toggleMute(): void {
    const st = this.save.settings;
    const on = !(st.music || st.sfx);
    st.music = on;
    st.sfx = on;
    this.applySettings();
    this.toast(on ? 'Sound on' : 'Sound off');
  }

  // --- the frame -------------------------------------------------------------------------

  start(): void {
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.manual || this.lost) return;
    this.tick(dt);
    this.draw();
  };

  /** Advance everything by `dt` seconds. */
  tick(dt: number): void {
    const inp = this.input;
    inp.poll();
    this.prompt = null;
    if (inp.touch !== this.touchMode) {
      this.touchMode = inp.touch;
      this.ui.classList.toggle('is-touch', inp.touch);
    }

    if (inp.took('mute')) this.toggleMute();
    if (inp.took('pause')) {
      if (this.state === 'play') this.pause();
      else this.menus.back();
    }
    if (this.menus.open && inp.took('confirm')) this.menus.confirm();

    if (this.state === 'paused') {
      this.renderDt = 0;
      this.controlsLive = false;
      inp.endFrame();
      return;
    }

    const playing = this.state === 'play';
    const p = this.player;
    this.controlsLive = playing && !this.hold;
    this.hudLive = playing && !p.frozen;
    const wdt = this.hold ? 0 : dt;
    this.renderDt = wdt;
    this.time += wdt;
    if (playing && wdt > 0 && this.campaign.active && p.alive) this.stats.seconds += wdt;

    if (this.controlsLive && !p.frozen && p.alive) {
      const st = this.save.settings;
      this.rig.addLook(inp.lookX, inp.lookY, st.sensitivity, st.invertY);
    }

    this.campaign.update(dt);

    if (wdt > 0) {
      const actors = this.actors;
      for (let i = 0; i < actors.length; i++) actors[i]!.update(wdt, this);
      this.separate();
      p.update(wdt, this);

      const car = this.car;
      const f = this.follow;
      f.x = p.x;
      f.z = p.z;
      f.mounted = p.mounted;
      f.y = p.mounted && car ? car.y : p.y;
      const focusing = this.controlsLive && !p.frozen && p.alive && inp.focus && this.rules.shoot;
      this.rig.update(wdt, f, focusing, clamp01((p.moving - 6.5) / 9));
      this.camera.updateMatrixWorld();
      p.aim(wdt, this);

      this.units.update(wdt, this);
      this.arrows.update(wdt, this);
      this.astras.update(wdt, this);
      this.fx.update(wdt);
      this.sweep(wdt);
    }

    // (the world's update above is what fills `prompt`; the compiler cannot see that)
    const offered = this.prompt as Prompt | null;
    if (offered && this.controlsLive && inp.took('act')) offered.run();

    const cam = this.camera.position;
    this.audio.setListener(cam.x, cam.z, this.rig.yaw);
    this.audio.setRide(playing && p.mounted && this.car ? Math.abs(this.car.speed) : 0);
    this.audio.update(dt);
    this.touch.update();
    this.hud.update(dt);
    inp.endFrame();
  }

  /** Keep the heavy things from standing inside one another. */
  private separate(): void {
    const a = this.actors;
    for (let i = 0; i < a.length; i++) {
      const A = a[i]!;
      if (!A.alive || !A.solid) continue;
      const moveA = A instanceof Chariot || A instanceof Elephant;
      for (let j = i + 1; j < a.length; j++) {
        const B = a[j]!;
        if (!B.alive || !B.solid) continue;
        const moveB = B instanceof Chariot || B instanceof Elephant;
        if (!moveA && !moveB) continue;
        const dx = B.x - A.x;
        const dz = B.z - A.z;
        const min = A.radius + B.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = min - d;
        const nx = dx / d;
        const nz = dz / d;
        const shareA = moveA ? (moveB ? 0.5 : 1) : 0;
        const shareB = moveB ? (moveA ? 0.5 : 1) : 0;
        A.x -= nx * push * shareA;
        A.z -= nz * push * shareA;
        B.x += nx * push * shareB;
        B.z += nz * push * shareB;
      }
    }
  }

  /** Clear away the oldest wrecks when the field is littered with them. */
  private sweep(dt: number): void {
    this.sweepT -= dt;
    if (this.sweepT > 0) return;
    this.sweepT = 4;
    if (this.deadAt.size <= MAX_WRECKS) return;
    const cam = this.camera.position;
    let oldest: Actor | null = null;
    let at = Infinity;
    for (const [a, t] of this.deadAt) {
      if (a.alive || this.time - t < 20) continue;
      // not while the player is looking right at it
      if (Math.hypot(a.x - cam.x, a.z - cam.z) < 30) continue;
      if (t < at) {
        at = t;
        oldest = a;
      }
    }
    if (oldest) this.removeActor(oldest);
  }

  /** Draw the frame. */
  draw(): void {
    const eye = this.camera.matrixWorld.elements;
    this.soldiers.begin(eye[12]!, eye[14]!, -eye[8]!, -eye[10]!);
    this.horses.begin(this.camera.position.x, this.camera.position.z, this.time);
    this.blobs.begin();
    this.units.render(this);
    const actors = this.actors;
    for (let i = 0; i < actors.length; i++) actors[i]!.render(this);
    this.player.render(this);
    HeroRig.stepAll(this.renderDt, this.time);
    this.soldiers.end();
    this.horses.end();
    this.blobs.end();
    this.arrows.render();
    this.markers.update(this.time, this.camera.position.x, this.camera.position.z);
    this.field.update(this.time, this.sky.skyColor);
    this.birds.update(this.time, this.sky.fogColor, this.sky.fog.density);

    const p = this.player;
    if (this.rig.inShot) {
      const l = this.rig.shotLook;
      this.sky.follow(l.x, l.y, l.z);
    } else this.sky.follow(p.x, p.y, p.z);
    this.sky.setTime(this.time);
    const cam = this.camera.position;
    this.flora.update(
      this.time,
      cam.x,
      cam.z,
      p.x,
      p.z,
      this.sky.sun.color,
      this.sky.elevation,
      this.renderer.domElement.height / 720,
    );
    this.fx.setView(this.renderer.domElement.height, this.camera.fov, this.sky.fogColor, this.sky.fog.density);
    this.renderer.render(this.scene, this.camera);
    // pose blends must not run twice if a frame is drawn again without a tick
    this.renderDt = 0;
  }

  // --- for the automated tests -------------------------------------------------------------

  /** Turn the view so that the crosshair lies on a point in the world. */
  aimAt(x: number, y: number, z: number): void {
    const rig = this.rig;
    for (let i = 0; i < 8; i++) {
      const o = rig.origin;
      const dx = x - o.x;
      const dy = y - o.y;
      const dz = z - o.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      rig.yaw = Math.atan2(dx, dz);
      rig.pitch = Math.asin(clamp(dy / len, -1, 1));
      rig.update(0, this.follow, false, 0);
    }
    this.camera.updateMatrixWorld();
  }

  /** A line is spoken: by whom, and for how many seconds ('' to hush). */
  talking(who: string, seconds: number): void {
    this.speaking = who;
    this.speakingUntil = this.time + seconds;
  }

  debugApi(): Record<string, unknown> {
    return {
      game: this,
      /** Stop the clock: the test steps the game itself. */
      manual: (on: boolean): void => {
        this.manual = on;
      },
      step: (dt = 1 / 60, n = 1, draw = false): void => {
        for (let i = 0; i < n; i++) this.tick(dt);
        if (draw) this.draw();
      },
      /** Let the stages play themselves, with the hero beyond harm. */
      auto: (on: boolean): void => {
        this.debug.auto = on;
        this.player.god = on;
      },
      aimAt: (x: number, y: number, z: number): void => this.aimAt(x, y, z),
      /** In self-play, take this road at the next choice (-1: the story's own). */
      pick: (index: number): void => {
        this.debug.pick = index;
      },
      snapshot: (): Record<string, unknown> => {
        const p = this.player;
        return {
          state: this.state,
          screen: this.menus.current,
          chapter: this.campaign.chapter,
          stage: this.campaign.stage,
          stageName: this.campaign.stageName,
          hold: this.hold,
          choosing: this.choosing,
          choices: { ...this.save.choices },
          alive: p.alive,
          mounted: p.mounted,
          frozen: p.frozen,
          hp: p.hp,
          tejas: p.tejas,
          x: p.x,
          y: p.y,
          z: p.z,
          draw: p.draw,
          stats: { ...this.stats },
          units: [this.units.alive[0], this.units.alive[1]],
          actors: this.actors.length,
          arrows: [this.arrows.flying[0], this.arrows.flying[1]],
          unlocked: this.save.unlocked,
          finished: this.save.finished,
        };
      },
    };
  }
}
