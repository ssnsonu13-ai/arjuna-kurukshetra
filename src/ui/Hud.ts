/**
 * The heads-up display, built from plain DOM over the canvas: vitals, the
 * arrow belt, the crosshair with its draw ring, objectives and markers,
 * dialogue, and the cards on which verses of the Gita are shown.
 */
import { Vector3 } from 'three';
import { citation, type Verse } from '../campaign/verses';
import { TEJAS_MAX } from '../combat/astras';
import type { Game } from '../core/Game';
import { clamp, clamp01, formatClock } from '../core/math';
import { CHAKRA_SVG, el, icon, setRich } from './dom';
import { chapterArt, warmFaces, dress, face, SPEAKER_FACE, type PortraitId } from './paintings';

/** One road offered on a choice card. */
export interface ChoiceOption {
  /** Two or three words: what the player does. */
  title: string;
  /** What it costs and what it brings. */
  text: string;
  /** An icon name from `dom.ts`. */
  icon: string;
  /** Where the road stands against the source, in one line. */
  note: string;
}

/** A moment where the story asks the player which way to go. The world waits until one is chosen. */
export interface ChoiceDef {
  /** Who is asking, or where. */
  kicker: string;
  question: string;
  options: readonly ChoiceOption[];
}

interface Toast {
  node: HTMLElement;
  t: number;
}

const RING = 2 * Math.PI * 20;
/** Two markers closer on the screen than this (pixels) would print their words over one another. */
const MARKER_CROWD_X = 58;
const MARKER_CROWD_Y = 30;
const _v = new Vector3();

export class Hud {
  readonly root: HTMLElement;
  /** A verse card is up and waits to be dismissed. */
  cardUp = false;

  private readonly play: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly objText: HTMLElement;
  private readonly objDetail: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly outTimers = new Map<HTMLElement, number[]>();
  private readonly hpFill: HTMLElement;
  private readonly hpBar: HTMLElement;
  private readonly tejasFill: HTMLElement;
  /** The life just lost, shown pale behind the bar and draining after it. */
  private readonly hpLag: HTMLElement;
  private readonly hpNum: HTMLElement;
  private readonly tejasNum: HTMLElement;
  private lagHp = 1;
  private lagHold = 0;
  private shownHp = -1;
  private shownTejas = -1;
  private readonly conchPip: HTMLElement;
  private readonly slots: HTMLElement;
  private slotNodes: HTMLElement[] = [];
  private slotSig = '';
  private readonly cross: HTMLElement;
  private readonly crossRing: SVGCircleElement;
  private readonly crossTicks: SVGLineElement[] = [];
  private readonly crossHit: SVGGElement;
  private hitT = 0;
  private readonly boss: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossFace: HTMLImageElement;
  private readonly bossFill: HTMLElement;
  private readonly meter: HTMLElement;
  private readonly meterLabel: HTMLElement;
  private readonly meterFill: HTMLElement;
  private readonly sun: HTMLElement;
  private readonly sunDisc: HTMLElement;
  private readonly sunText: HTMLElement;
  private readonly sayBox: HTMLElement;
  private readonly sayFace: HTMLImageElement;
  private readonly sayWho: HTMLElement;
  private readonly sayText: HTMLElement;
  private readonly promptBox: HTMLElement;
  private promptText = '';
  private readonly toastBox: HTMLElement;
  private readonly toasts: Toast[] = [];
  private readonly markerBox: HTMLElement;
  private readonly markerNodes: HTMLElement[] = [];
  /** Where each marker was last drawn, to keep the words of two markers from overprinting. */
  private readonly markerSpots: { x: number; y: number; d: number; on: boolean }[] = [];
  private readonly vignette: HTMLElement;
  private vig = 0;
  private readonly fadeNode: HTMLElement;
  private readonly bars: HTMLElement;
  private readonly verseCard: HTMLElement;
  private readonly choiceCard: HTMLElement;
  private choiceKeys: ((e: KeyboardEvent) => void) | null = null;
  private readonly titleCard: HTMLElement;
  private readonly titleArt: HTMLImageElement;
  private readonly titleWords: HTMLElement;
  private scene = false;
  private lastDraw = -1;

  constructor(parent: HTMLElement, private readonly game: Game) {
    this.root = el('div', 'hud', '', parent);
    this.markerBox = el('div', 'markers', '', this.root);
    this.vignette = el('div', 'vignette', '', this.root);
    this.bars = el('div', 'bars', '', this.root);
    el('div', 'bar-top', '', this.bars);
    el('div', 'bar-bottom', '', this.bars);

    this.play = el('div', 'hud-play', '', this.root);

    // --- objective ---
    this.objective = el('div', 'objective hidden', '', this.root);
    const glyph = el('div', 'obj-glyph', '', this.objective);
    glyph.innerHTML = CHAKRA_SVG;
    const objBody = el('div', 'obj-body', '', this.objective);
    this.objText = el('div', 'obj-text', '', objBody);
    this.objDetail = el('div', 'obj-detail', '', objBody);
    this.hint = el('div', 'hint hidden', '', this.root);

    // --- vitals ---
    const vitals = el('div', 'vitals', '', this.play);
    const emblem = el('div', 'emblem', '', vitals);
    emblem.innerHTML = icon('gandiva');
    emblem.title = 'Gāṇḍīva';
    this.hpBar = el('div', 'vital prana', '', vitals);
    el('span', 'vital-cap', 'प्राण · Prāṇa', this.hpBar).lang = 'sa';
    const hpTrack = el('div', 'vital-track', '', this.hpBar);
    this.hpLag = el('div', 'vital-lag', '', hpTrack);
    this.hpFill = el('div', 'vital-fill', '', hpTrack);
    this.hpNum = el('span', 'vital-num', '100', this.hpBar);
    const tj = el('div', 'vital tejas', '', vitals);
    el('span', 'vital-cap', 'तेजस् · Tejas', tj).lang = 'sa';
    this.tejasFill = el('div', 'vital-fill', '', el('div', 'vital-track', '', tj));
    this.tejasNum = el('span', 'vital-num', '', tj);
    this.conchPip = el('div', 'conch-pip', '', vitals);
    this.conchPip.innerHTML = icon('conch');
    this.conchPip.title = 'Devadatta, the conch';

    // --- the belt of arrows ---
    this.slots = el('div', 'slots', '', this.play);

    // --- crosshair ---
    this.cross = el('div', 'crosshair', '', this.play);
    this.cross.innerHTML =
      '<svg viewBox="-40 -40 80 80" aria-hidden="true">' +
      '<circle class="c-bg" r="20"/>' +
      `<circle class="c-ring" r="20" stroke-dasharray="${RING.toFixed(2)}" stroke-dashoffset="${RING.toFixed(2)}" transform="rotate(-90)"/>` +
      '<circle class="c-dot" r="1.7"/>' +
      '<line class="c-tick" x1="0" y1="-30" x2="0" y2="-36"/><line class="c-tick" x1="30" y1="0" x2="36" y2="0"/>' +
      '<line class="c-tick" x1="0" y1="30" x2="0" y2="36"/><line class="c-tick" x1="-30" y1="0" x2="-36" y2="0"/>' +
      '<g class="c-hit"><path d="M-13-13-6-6M13-13 6-6M-13 13-6 6M13 13 6 6"/></g>' +
      '</svg>';
    this.crossRing = this.cross.querySelector('.c-ring') as SVGCircleElement;
    this.cross.querySelectorAll('.c-tick').forEach((n) => this.crossTicks.push(n as SVGLineElement));
    this.crossHit = this.cross.querySelector('.c-hit') as SVGGElement;

    // --- boss, meter, sun ---
    this.boss = el('div', 'boss hidden', '', this.root);
    this.bossName = el('div', 'boss-name', '', this.boss);
    this.bossFace = el('img', 'boss-face hidden', '', this.bossName);
    this.bossFace.alt = '';
    this.bossFace.decoding = 'async';
    this.bossFill = el('div', 'boss-fill', '', el('div', 'boss-track', '', this.boss));
    this.meter = el('div', 'meter hidden', '', this.root);
    this.meterLabel = el('div', 'meter-label', '', this.meter);
    this.meterFill = el('div', 'meter-fill', '', el('div', 'meter-track', '', this.meter));
    this.sun = el('div', 'sun hidden', '', this.root);
    const sky = el('div', 'sun-sky', '', this.sun);
    this.sunDisc = el('div', 'sun-disc', '', sky);
    el('div', 'sun-horizon', '', sky);
    this.sunText = el('div', 'sun-text', '', this.sun);

    // --- speech, prompts, toasts ---
    this.sayBox = el('div', 'say hidden', '', this.root);
    this.sayFace = el('img', 'say-face hidden', '', this.sayBox);
    this.sayFace.alt = '';
    this.sayFace.decoding = 'async';
    const said = el('div', 'say-words', '', this.sayBox);
    this.sayWho = el('div', 'say-who', '', said);
    this.sayText = el('div', 'say-text', '', said);
    this.promptBox = el('button', 'prompt hidden', '', this.root);
    this.promptBox.addEventListener('click', () => this.game.input.press('act'));
    this.toastBox = el('div', 'toasts', '', this.root);

    // --- cards ---
    this.titleCard = el('div', 'chapter-card hidden', '', this.root);
    this.titleArt = el('img', 'cc-art', '', this.titleCard);
    this.titleArt.alt = '';
    this.titleWords = el('div', 'cc-words', '', this.titleCard);
    this.verseCard = el('div', 'verse hidden', '', this.root);
    this.verseCard.addEventListener('click', () => this.game.input.press('confirm'));
    this.choiceCard = el('div', 'choice hidden', '', this.root);
    this.choiceCard.setAttribute('role', 'dialog');
    this.choiceCard.setAttribute('aria-modal', 'true');
    this.fadeNode = el('div', 'fade', '', this.root);
  }

  // --- whole-HUD state ------------------------------------------------------

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
  }

  /** Forget everything a stage put up. */
  reset(): void {
    this.setObjective(null);
    this.setHint(null);
    this.setBoss(null);
    this.setMeter(null);
    this.setSun(null);
    this.clearSay();
    this.setVerse(null);
    this.setChoice(null);
    this.setTitle(null);
    this.setScene(false);
    for (const t of this.toasts) t.node.remove();
    this.toasts.length = 0;
    this.vig = 0;
  }

  /** Story scenes: letterbox bars, and the fighting HUD put away. */
  setScene(on: boolean): void {
    this.scene = on;
    this.bars.classList.toggle('on', on);
    this.play.classList.toggle('hidden', on);
    this.objective.classList.toggle('dim', on);
  }

  /** 0 = clear, 1 = black. */
  setFade(alpha: number): void {
    this.fadeNode.style.opacity = String(clamp01(alpha));
    this.fadeNode.classList.toggle('solid', alpha > 0.98);
  }

  // --- objective --------------------------------------------------------------

  /** Show a box for three seconds, then fade it and take it off the field. */
  private flash(box: HTMLElement): void {
    this.unflash(box);
    box.classList.remove('fade', 'gone');
    this.outTimers.set(box, [
      window.setTimeout(() => box.classList.add('fade'), 3000),
      window.setTimeout(() => box.classList.add('gone'), 3400),
    ]);
  }

  private unflash(box: HTMLElement): void {
    for (const t of this.outTimers.get(box) ?? []) window.clearTimeout(t);
    this.outTimers.delete(box);
  }

  setObjective(text: string | null, detail = ''): void {
    this.objective.classList.toggle('hidden', !text);
    if (!text) {
      this.unflash(this.objective);
      delete this.objText.dataset.raw;
      return;
    }
    if (this.objText.dataset.raw !== text) {
      this.objText.dataset.raw = text;
      setRich(this.objText, text);
      // replay the little entrance
      this.objective.classList.remove('fresh');
      void this.objective.offsetWidth;
      this.objective.classList.add('fresh');
      this.flash(this.objective);
    }
    this.setDetail(detail);
  }

  /** The objective in play, for the pause menu: on the field it shows only for a moment. */
  currentObjective(): { text: string; detail: string } | null {
    const text = this.objText.dataset.raw;
    if (!text || this.objective.classList.contains('hidden')) return null;
    return { text, detail: this.objDetail.textContent ?? '' };
  }

  setDetail(detail: string): void {
    if (this.objDetail.textContent !== detail) this.objDetail.textContent = detail;
  }

  setHint(text: string | null): void {
    if (!text) {
      this.unflash(this.hint);
      this.hint.classList.add('hidden');
      delete this.hint.dataset.raw;
      return;
    }
    // a stage may set the same tip again; once shown and gone it stays gone
    if (this.hint.dataset.raw === text) return;
    this.hint.dataset.raw = text;
    setRich(this.hint, text);
    this.hint.classList.remove('hidden');
    this.flash(this.hint);
  }

  toast(text: string): void {
    // do not stack the same line
    if (this.toasts.some((t) => t.node.textContent === text && t.t > 0.6)) return;
    while (this.toasts.length >= 3) this.toasts.shift()!.node.remove();
    const node = el('div', 'toast', '', this.toastBox);
    setRich(node, text);
    this.toasts.push({ node, t: 2.8 });
  }

  // --- speech and cards ---------------------------------------------------------

  say(who: string, text: string): void {
    this.sayBox.classList.remove('hidden');
    this.sayWho.textContent = who;
    this.sayWho.classList.toggle('hidden', !who);
    this.wearFace(this.sayFace, SPEAKER_FACE[who]);
    setRich(this.sayText, text);
    this.sayBox.classList.remove('fresh');
    void this.sayBox.offsetWidth;
    this.sayBox.classList.add('fresh');
    this.flash(this.sayBox);
  }

  clearSay(): void {
    this.unflash(this.sayBox);
    this.sayBox.classList.add('hidden');
  }

  setVerse(v: Verse | null, hint = ''): void {
    this.cardUp = v !== null;
    this.verseCard.classList.toggle('hidden', !v);
    if (!v) return;
    this.verseCard.textContent = '';
    el('div', 'verse-ref', `${citation(v)}  ·  ${v.speaker}`, this.verseCard);
    const deva = el('div', 'verse-deva', v.deva, this.verseCard);
    deva.lang = 'sa';
    const iast = el('div', 'verse-iast', v.iast, this.verseCard);
    iast.lang = 'sa-Latn';
    el('div', 'verse-rule', '', this.verseCard);
    el('div', 'verse-en', v.en, this.verseCard);
    el('div', 'verse-next', hint, this.verseCard);
  }

  /**
   * Ask the player which way to go. `onPick` gets the index of the road taken, and whether it was
   * taken with the mouse (a click is a gesture the mouse can be captured again on). Keys: the
   * number of a road takes it; the arrows move between roads; Enter or Space takes the one in focus.
   * The number keys go no further while the card is up, so they choose no astra as well.
   */
  setChoice(def: ChoiceDef | null, onPick?: (index: number, byMouse: boolean) => void): void {
    if (this.choiceKeys) {
      window.removeEventListener('keydown', this.choiceKeys, true);
      this.choiceKeys = null;
    }
    this.choiceCard.classList.toggle('hidden', !def);
    this.choiceCard.textContent = '';
    if (!def) return;
    const touch = this.game.input.touch;
    let done = false;
    // Only a game in play takes a road: under the pause menu the card hears nothing, keys or clicks.
    const live = (): boolean => !done && this.game.state === 'play';
    const pick = (i: number, byMouse: boolean): void => {
      if (!live()) return;
      done = true;
      this.game.audio.ui('select');
      onPick?.(i, byMouse);
    };
    el('div', 'choice-kicker', def.kicker, this.choiceCard);
    const q = el('div', 'choice-q', def.question, this.choiceCard);
    q.id = 'choice-q';
    this.choiceCard.setAttribute('aria-labelledby', q.id);
    const row = el('div', 'choice-roads', '', this.choiceCard);
    const buttons: HTMLButtonElement[] = def.options.map((o, i) => {
      const b = el('button', 'choice-road', '', row);
      b.type = 'button';
      b.dataset.road = String(i);
      const head = el('span', 'road-head', '', b);
      if (!touch) el('kbd', 'road-key', String(i + 1), head);
      el('span', 'road-icon', '', head).innerHTML = icon(o.icon);
      el('span', 'road-title', o.title, head);
      el('span', 'road-text', o.text, b);
      el('span', 'road-note', o.note, b);
      // a click comes from the mouse when it has a pointer position; Enter and Space give none
      b.addEventListener('click', (e) => pick(i, !touch && e.detail > 0));
      b.addEventListener('pointerenter', () => this.game.audio.ui('move'));
      return b;
    });
    el('div', 'choice-hint', touch ? 'Tap the road you will take' : 'Press 1 or 2, or click the road you will take', this.choiceCard);
    const keys = (e: KeyboardEvent): void => {
      if (!live()) {
        // Under the pause menu a road may still have the focus. Enter or Space then belongs to the menu:
        // stop the browser from also pressing that road once the menu's Enter has resumed the game.
        const road = buttons.indexOf(document.activeElement as HTMLButtonElement) >= 0;
        if (!done && road && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault();
        return;
      }
      const n = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      let handled = true;
      if (n) {
        const i = Number(n[1]) - 1;
        if (i >= 0 && i < buttons.length && !e.repeat) pick(i, false);
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
        buttons[(at <= 0 ? buttons.length : at) - 1]?.focus();
        e.preventDefault();
      } else if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || e.code === 'Tab') {
        if (e.code === 'Tab' && e.shiftKey) buttons[(at <= 0 ? buttons.length : at) - 1]?.focus();
        else buttons[(at + 1) % buttons.length]?.focus();
        e.preventDefault();
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        // Enter takes the road that has the focus; with none (after a pause), it shows where the focus is first
        if (at < 0) buttons[0]?.focus({ preventScroll: true });
        else if (!e.repeat) pick(at, false);
        e.preventDefault();
      } else handled = false;
      // the game's own keys never see these while the card is up
      if (handled) e.stopPropagation();
    };
    this.choiceKeys = keys;
    window.addEventListener('keydown', keys, true);
    // the first road has the focus, so a keyboard player can see where Enter will go
    if (!touch) buttons[0]?.focus({ preventScroll: true });
  }

  /**
   * The card that opens a chapter. `chapter` is its number, counted from zero: that chapter's painting
   * stands behind the words, on the black the card is shown against, and comes up as the file arrives.
   */
  setTitle(card: { kicker: string; title: string; deva: string; sub: string; chapter?: number } | null): void {
    this.titleCard.classList.toggle('hidden', !card);
    this.titleCard.classList.remove('lit');
    const bare = (): void => {
      this.titleArt.removeAttribute('src');
      this.titleArt.removeAttribute('srcset');
    };
    // The card going away leaves its picture where it is: the same file is shown again when the chapter
    // ends, and taking it away now would cut short a fetch half done.
    if (!card) return;
    warmFaces();
    const art = card.chapter === undefined ? null : chapterArt(card.chapter);
    if (!art) bare();
    else {
      dress(this.titleArt, art, 'max(100vw, 177.78vh)', '');
      if (this.titleArt.complete) this.titleCard.classList.add('lit');
      else this.titleArt.addEventListener('load', () => this.titleCard.classList.add('lit'), { once: true });
    }
    this.titleWords.textContent = '';
    el('div', 'cc-kicker', card.kicker, this.titleWords);
    el('div', 'cc-deva', card.deva, this.titleWords).lang = 'sa';
    el('div', 'cc-title', card.title, this.titleWords);
    el('div', 'cc-sub', card.sub, this.titleWords);
  }

  /** Put a warrior's painted face on one of the small round pictures, or take it away again. */
  private wearFace(img: HTMLImageElement, id: PortraitId | undefined): void {
    const f = id ? face(id) : null;
    img.classList.toggle('hidden', !f);
    // A face no longer wanted is only hidden: taking its file away would cut short a fetch half done,
    // and the same face is often wanted again a moment later.
    if (!f) return;
    if (img.getAttribute('src') === f.src) return;
    img.srcset = f.srcset;
    img.src = f.src;
  }

  // --- story gauges -----------------------------------------------------------------

  setBoss(name: string | null, deva = '', painted?: PortraitId): void {
    this.boss.classList.toggle('hidden', !name);
    if (!name) return;
    this.bossName.textContent = '';
    this.bossName.appendChild(this.bossFace);
    this.wearFace(this.bossFace, painted);
    el('span', 'boss-latin', name, this.bossName);
    if (deva) el('span', 'boss-deva', deva, this.bossName).lang = 'sa';
  }

  setBossFrac(frac: number): void {
    this.bossFill.style.transform = `scaleX(${clamp01(frac).toFixed(3)})`;
  }

  setMeter(label: string | null, frac = 0): void {
    this.meter.classList.toggle('hidden', !label);
    if (!label) return;
    if (this.meterLabel.textContent !== label) this.meterLabel.textContent = label;
    this.meterFill.style.transform = `scaleX(${clamp01(frac).toFixed(3)})`;
  }

  /** The day's light: `frac` 1 = hours left, 0 = sunset. */
  setSun(frac: number | null, seconds = 0): void {
    this.sun.classList.toggle('hidden', frac === null);
    if (frac === null) return;
    const f = clamp01(frac);
    this.sunDisc.style.transform = `translate(${((1 - f) * 108).toFixed(1)}px, ${((1 - f) * (1 - f) * 26).toFixed(1)}px)`;
    this.sun.classList.toggle('late', f < 0.25);
    const text = `${formatClock(seconds)} to sunset`;
    if (this.sunText.textContent !== text) this.sunText.textContent = text;
  }

  // --- feedback ------------------------------------------------------------------------

  hitMarker(kind: 'hit' | 'crit' | 'kill' | 'block'): void {
    this.crossHit.setAttribute('class', `c-hit show ${kind}`);
    this.hitT = kind === 'kill' ? 0.3 : 0.16;
  }

  damage(amount: number): void {
    this.vig = Math.min(1, this.vig + 0.25 + amount * 0.02);
  }

  // --- per frame ------------------------------------------------------------------------

  update(dt: number): void {
    const game = this.game;
    const p = game.player;

    // vitals
    const hp = clamp01(p.hp / p.maxHp);
    this.hpFill.style.transform = `scaleX(${hp.toFixed(3)})`;
    this.hpBar.classList.toggle('low', hp < 0.3);
    // the lost life lingers for a moment, then drains down to the bar
    if (hp >= this.lagHp) {
      this.lagHp = hp;
      this.lagHold = 0;
    } else if (this.lagHold < 0.55) this.lagHold += dt;
    else this.lagHp = Math.max(hp, this.lagHp - dt * 0.6);
    this.hpLag.style.transform = `scaleX(${this.lagHp.toFixed(3)})`;
    const hpShown = Math.ceil(p.hp);
    if (hpShown !== this.shownHp) {
      this.shownHp = hpShown;
      this.hpNum.textContent = String(Math.max(0, hpShown));
    }
    const tejasShown = Math.floor(p.tejas);
    if (tejasShown !== this.shownTejas) {
      this.shownTejas = tejasShown;
      this.tejasNum.textContent = String(Math.max(0, tejasShown));
    }
    this.tejasFill.style.transform = `scaleX(${clamp01(p.tejas / TEJAS_MAX).toFixed(3)})`;
    this.conchPip.classList.toggle('ready', p.conchCooldown <= 0 && game.rules.conch);
    this.conchPip.classList.toggle('hidden', !game.rules.conch);

    // arrow belt
    const sig = game.rules.astras ? p.slots.map((s) => s.id).join(',') : '';
    if (sig !== this.slotSig) this.buildSlots(sig);
    for (let i = 0; i < this.slotNodes.length; i++) {
      const node = this.slotNodes[i]!;
      const idx = i - 1;
      node.classList.toggle('selected', p.slot === idx);
      if (idx >= 0) node.classList.toggle('poor', p.tejas < (p.slots[idx]?.cost ?? 0));
    }

    // crosshair
    const aiming = game.controlsLive && !p.frozen && p.alive && !this.scene && game.rules.shoot && !p.bowDropped;
    this.cross.classList.toggle('hidden', !aiming);
    if (aiming) {
      const d = p.draw;
      if (d !== this.lastDraw) {
        this.lastDraw = d;
        this.crossRing.setAttribute('stroke-dashoffset', (RING * (1 - d)).toFixed(2));
        const g = 30 - 14 * d;
        this.crossTicks[0]?.setAttribute('transform', `translate(0 ${30 - g})`);
        this.crossTicks[1]?.setAttribute('transform', `translate(${g - 30} 0)`);
        this.crossTicks[2]?.setAttribute('transform', `translate(0 ${g - 30})`);
        this.crossTicks[3]?.setAttribute('transform', `translate(${30 - g} 0)`);
      }
      this.cross.classList.toggle('full', d >= 0.999);
      this.cross.classList.toggle('drawing', p.drawing);
      this.cross.classList.toggle('on-foe', p.aimTarget !== null);
      const astra = p.slots[p.slot];
      this.cross.style.setProperty('--astra', astra ? astra.color : '#ffffff');
      this.cross.classList.toggle('astra', astra !== undefined);
    }
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) this.crossHit.setAttribute('class', 'c-hit');
    }

    // prompt
    const pr = game.prompt;
    const text = pr && game.controlsLive ? pr.text : '';
    if (text !== this.promptText) {
      this.promptText = text;
      this.promptBox.classList.toggle('hidden', !text);
      if (text) setRich(this.promptBox, game.input.touch ? text : `[F] ${text}`);
    }

    // toasts
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i]!;
      t.t -= dt;
      if (t.t <= 0.4) t.node.classList.add('out');
      if (t.t <= 0) {
        t.node.remove();
        this.toasts.splice(i, 1);
      }
    }

    // the red at the edge of sight
    this.vig = Math.max(0, this.vig - dt * 1.4);
    const low = p.alive && hp < 0.3 ? 0.22 + 0.12 * Math.sin(game.time * 6) : 0;
    const dead = p.alive ? 0 : 0.75;
    this.vignette.style.opacity = Math.max(this.vig, low, dead).toFixed(3);

    this.updateMarkers();
  }

  private buildSlots(sig: string): void {
    this.slotSig = sig;
    this.slots.textContent = '';
    this.slotNodes = [];
    const p = this.game.player;
    if (!sig) return;
    const add = (key: string, name: string, cost: string, glyph: string, color: string, pick: () => void): void => {
      const b = el('button', 'slot', '', this.slots);
      b.style.setProperty('--tint', color);
      el('span', 'slot-key', key, b);
      const g = el('span', 'slot-icon', '', b);
      g.innerHTML = icon(glyph);
      el('span', 'slot-name', name, b);
      if (cost) el('span', 'slot-cost', cost, b);
      b.addEventListener('click', (e) => {
        e.preventDefault();
        pick();
        b.blur();
      });
      this.slotNodes.push(b);
    };
    add('Q', 'Arrow', '', 'arrow', '#f3ead6', () => p.select(null));
    p.slots.forEach((s, i) => {
      add(String(i + 1), s.name, String(s.cost), s.id, s.color, () => p.select(p.astra === s.id ? null : s.id));
    });
  }

  /** Place a glyph over each objective marker, or pin it to the screen edge when it is out of view. */
  private updateMarkers(): void {
    const game = this.game;
    const list = game.markers.list;
    const cam = game.camera;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const padX = 46;
    const padTop = 96;
    const padBottom = 150;
    while (this.markerNodes.length < list.length) {
      const n = el('div', 'marker', '', this.markerBox);
      const g = el('div', 'm-glyph', '', n);
      g.innerHTML = CHAKRA_SVG;
      el('div', 'm-label', '', n);
      el('div', 'm-dist', '', n);
      this.markerNodes.push(n);
      this.markerSpots.push({ x: 0, y: 0, d: 0, on: false });
    }
    const spots = this.markerSpots;
    for (let i = 0; i < this.markerNodes.length; i++) {
      const node = this.markerNodes[i]!;
      const spot = spots[i]!;
      const m = list[i];
      spot.on = false;
      if (!m || !game.hudLive) {
        node.classList.add('hidden');
        continue;
      }
      _v.set(m.x, m.y + m.lift, m.z).applyMatrix4(cam.matrixWorldInverse);
      // camera space: +X is to the right, and the camera looks down -Z
      const behind = _v.z > -0.1;
      const right = _v.x >= 0;
      _v.applyMatrix4(cam.projectionMatrix);
      let sx = (_v.x * 0.5 + 0.5) * w;
      let sy = (-_v.y * 0.5 + 0.5) * h;
      if (behind) {
        // pin it to the side it lies on
        sx = right ? w - padX : padX;
        sy = h * 0.5;
      }
      const cx = clamp(sx, padX, w - padX);
      const cy = clamp(sy, padTop, h - padBottom);
      const off = behind || cx !== sx || cy !== sy;
      node.classList.remove('hidden');
      node.classList.toggle('off', off);
      node.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
      const label = node.children[1] as HTMLElement;
      const dist = node.children[2] as HTMLElement;
      if (label.textContent !== m.label) label.textContent = m.label;
      const d = Math.hypot(m.x - game.player.x, m.z - game.player.z);
      const dt = d < 6 ? '' : `${Math.round(d)} m`;
      if (dist.textContent !== dt) dist.textContent = dt;
      spot.x = cx;
      spot.y = cy;
      spot.d = d;
      spot.on = true;
    }
    // Where two markers fall on the same patch of the screen, only the nearer keeps its words.
    for (let i = 0; i < spots.length; i++) {
      const a = spots[i]!;
      if (!a.on) continue;
      let crowded = false;
      for (let j = 0; j < spots.length && !crowded; j++) {
        const b = spots[j]!;
        if (j === i || !b.on) continue;
        const nearer = b.d < a.d || (b.d === a.d && j < i);
        crowded = nearer && Math.abs(a.x - b.x) < MARKER_CROWD_X && Math.abs(a.y - b.y) < MARKER_CROWD_Y;
      }
      this.markerNodes[i]!.classList.toggle('crowded', crowded);
    }
  }
}
