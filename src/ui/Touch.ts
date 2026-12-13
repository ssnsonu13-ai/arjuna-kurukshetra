/**
 * On-screen controls for phones and tablets: a thumb-stick that appears where
 * the left thumb lands, a look area on the right, and a cluster of buttons
 * around a large bow button. Holding the bow button draws and steadies the
 * aim; sliding the same thumb turns the view; lifting it looses.
 */
import type { Action } from '../core/Input';
import type { Game } from '../core/Game';
import { el, icon } from './dom';

const STICK_RADIUS = 56;
const SPRINT_AT = 0.93;
/** Finger pixels to look pixels. */
const LOOK_GAIN = 2.3;
const AIM_GAIN = 1.5;

const ICONS: Record<string, string> = {
  bow: '<path d="M9 4c9 4 9 20 0 24" /><path d="M9 4v24" opacity=".55" /><path d="M5 16h21M26 16l-5-4M26 16l-5 4" />',
  roll: '<path d="M24 16a8 8 0 1 1-3-6.2" /><path d="M21.5 4.5v5.5h-5.5" />',
  strike: '<path d="M6 26 24 8" /><path d="M24 8c-4 0-7 1-9 3M24 8c0 4-1 7-3 9" />',
  jump: '<path d="M16 26V8M16 8l-6 6M16 8l6 6" /><path d="M8 27h16" opacity=".55" />',
  pause: '<path d="M11 7v18M21 7v18" />',
};

function glyph(name: string): string {
  const body = ICONS[name];
  if (!body) return icon(name);
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export class Touch {
  readonly root: HTMLElement;
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly buttons = new Map<string, HTMLElement>();
  private stickId = -1;
  private stickX = 0;
  private stickY = 0;
  private lookId = -1;
  private lookX = 0;
  private lookY = 0;
  private bowId = -1;
  private bowX = 0;
  private bowY = 0;
  private shown = false;

  constructor(parent: HTMLElement, private readonly game: Game) {
    this.root = el('div', 'touch hidden', '', parent);
    const move = el('div', 't-move', '', this.root);
    const look = el('div', 't-look', '', this.root);
    this.base = el('div', 't-stick hidden', '', this.root);
    this.knob = el('div', 't-knob', '', this.base);

    move.addEventListener('pointerdown', (e) => this.stickDown(e));
    move.addEventListener('pointermove', (e) => this.stickMove(e));
    move.addEventListener('pointerup', (e) => this.stickUp(e));
    move.addEventListener('pointercancel', (e) => this.stickUp(e));

    look.addEventListener('pointerdown', (e) => {
      if (this.lookId !== -1) return;
      this.lookId = e.pointerId;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
      look.setPointerCapture(e.pointerId);
      this.game.audio.unlock();
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      this.game.input.addLook((e.clientX - this.lookX) * LOOK_GAIN, (e.clientY - this.lookY) * LOOK_GAIN);
      this.lookX = e.clientX;
      this.lookY = e.clientY;
    });
    const lookEnd = (e: PointerEvent): void => {
      if (e.pointerId === this.lookId) this.lookId = -1;
    };
    look.addEventListener('pointerup', lookEnd);
    look.addEventListener('pointercancel', lookEnd);

    const pad = el('div', 't-pad', '', this.root);
    const bow = this.makeButton(pad, 'bow', 'Draw the bow');
    bow.addEventListener('pointerdown', (e) => {
      if (this.bowId !== -1) return;
      e.preventDefault();
      this.bowId = e.pointerId;
      this.bowX = e.clientX;
      this.bowY = e.clientY;
      bow.setPointerCapture(e.pointerId);
      bow.classList.add('held');
      this.game.audio.unlock();
      this.game.input.setDraw(true);
      this.game.input.setFocus(true);
    });
    bow.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.bowId) return;
      this.game.input.addLook((e.clientX - this.bowX) * AIM_GAIN, (e.clientY - this.bowY) * AIM_GAIN);
      this.bowX = e.clientX;
      this.bowY = e.clientY;
    });
    const bowEnd = (e: PointerEvent): void => {
      if (e.pointerId !== this.bowId) return;
      this.bowId = -1;
      bow.classList.remove('held');
      this.game.input.setDraw(false);
      this.game.input.setFocus(false);
    };
    bow.addEventListener('pointerup', bowEnd);
    bow.addEventListener('pointercancel', bowEnd);

    this.tap(this.makeButton(pad, 'roll', 'Roll'), 'roll');
    this.tap(this.makeButton(pad, 'strike', 'Strike with the bow'), 'strike');
    this.tap(this.makeButton(pad, 'jump', 'Jump'), 'jump');
    this.tap(this.makeButton(pad, 'conch', 'Blow the conch'), 'conch');
    this.tap(this.makeButton(this.root, 'pause', 'Pause'), 'pause');

    // The first finger on the glass switches the game to touch controls.
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' && !this.game.input.touch) this.game.input.touch = true;
      },
      { capture: true, passive: true },
    );
    // No long-press menus, selection or double-tap zoom over the controls.
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }

  private makeButton(parent: HTMLElement, name: string, label: string): HTMLElement {
    const b = el('button', `t-btn t-${name}`, '', parent);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = glyph(name);
    this.buttons.set(name, b);
    return b;
  }

  private tap(button: HTMLElement, action: Action): void {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.audio.unlock();
      this.game.input.press(action);
      button.classList.add('held');
    });
    const up = (): void => button.classList.remove('held');
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  }

  // --- the stick ---------------------------------------------------------------

  private stickDown(e: PointerEvent): void {
    if (this.stickId !== -1) return;
    this.stickId = e.pointerId;
    this.stickX = e.clientX;
    this.stickY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.base.classList.remove('hidden');
    this.base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    this.knob.style.transform = 'translate(0px, 0px)';
    this.game.audio.unlock();
  }

  private stickMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    let dx = e.clientX - this.stickX;
    let dy = e.clientY - this.stickY;
    const d = Math.hypot(dx, dy);
    if (d > STICK_RADIUS) {
      dx = (dx / d) * STICK_RADIUS;
      dy = (dy / d) * STICK_RADIUS;
    }
    this.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    let x = dx / STICK_RADIUS;
    let z = -dy / STICK_RADIUS;
    const m = Math.hypot(x, z);
    // a small dead zone, then full speed quickly: thumbs are not precise
    if (m < 0.16) {
      x = 0;
      z = 0;
    } else {
      const k = Math.min(1, (m - 0.16) / 0.5) / m;
      x *= k;
      z *= k;
    }
    this.knob.classList.toggle('sprint', m >= SPRINT_AT);
    this.game.input.setStick(x, z, m >= SPRINT_AT);
  }

  private stickUp(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    this.stickId = -1;
    this.base.classList.add('hidden');
    this.game.input.setStick(0, 0, false);
  }

  /** Drop every held control (pause, a scene taking over). */
  release(): void {
    this.stickId = -1;
    this.lookId = -1;
    this.bowId = -1;
    this.base.classList.add('hidden');
    this.buttons.get('bow')?.classList.remove('held');
    this.game.input.setStick(0, 0, false);
    this.game.input.setDraw(false);
    this.game.input.setFocus(false);
  }

  /** Show the controls that the moment allows. */
  update(): void {
    const g = this.game;
    const on = g.input.touch && g.controlsLive && !g.player.frozen && g.player.alive;
    if (on !== this.shown) {
      this.shown = on;
      this.root.classList.toggle('hidden', !on);
      if (!on) this.release();
    }
    if (!on) return;
    const r = g.rules;
    const foot = !g.player.mounted;
    this.buttons.get('bow')?.classList.toggle('hidden', !r.shoot);
    this.buttons.get('roll')?.classList.toggle('hidden', !(r.roll && foot));
    this.buttons.get('strike')?.classList.toggle('hidden', !(r.strike && foot));
    this.buttons.get('jump')?.classList.toggle('hidden', !(r.jump && foot));
    const conch = this.buttons.get('conch');
    if (conch) {
      conch.classList.toggle('hidden', !r.conch);
      conch.classList.toggle('cooling', g.player.conchCooldown > 0);
    }
  }
}
