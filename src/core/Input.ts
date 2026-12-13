/**
 * Keyboard, mouse and (through ui/Touch.ts) touch input, reduced to one small
 * state object that the game reads once a frame.
 */

/** Things that happen once per press. */
export type Action =
  | 'jump'
  | 'roll'
  | 'strike'
  | 'conch'
  | 'act'
  | 'pause'
  | 'mute'
  | 'plain'
  | 'astraNext'
  | 'astraPrev'
  | 'confirm';

const KEY_ACTIONS: Readonly<Record<string, Action>> = {
  Space: 'jump',
  KeyC: 'roll',
  KeyV: 'strike',
  KeyR: 'conch',
  KeyF: 'act',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyQ: 'plain',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
};

/** Keys the page must not act on while the game has focus. */
const SWALLOW = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export class Input {
  /** Strafe, -1 (left) .. 1 (right). */
  moveX = 0;
  /** Advance, -1 (back) .. 1 (forward). */
  moveZ = 0;
  /** Look movement accumulated since the last frame, in pixels. */
  lookX = 0;
  lookY = 0;
  /** The bow-string is being held back. */
  draw = false;
  /** Steady aim (zoom). */
  focus = false;
  sprint = false;
  /** Astra slot chosen this frame (0-based), or -1. */
  slot = -1;
  /** True when the mouse is captured by the canvas. */
  locked = false;
  /** Pointer lock is refused here (sandboxed frame): steer with the free mouse instead. */
  freeLook = false;
  /** A finger has touched the screen: show the touch controls. */
  touch = false;
  /** The game is being played: a click on the view should capture the mouse again. */
  capture = false;

  onLockChange: ((locked: boolean) => void) | null = null;
  onGesture: (() => void) | null = null;

  private readonly keys = new Set<string>();
  private readonly pressed = new Set<Action>();
  private stickX = 0;
  private stickZ = 0;
  private stickSprint = false;
  private mouseDraw = false;
  private mouseFocus = false;
  private touchDraw = false;
  private touchFocus = false;
  private attached = false;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    const w = window;
    w.addEventListener('keydown', this.onKeyDown);
    w.addEventListener('keyup', this.onKeyUp);
    w.addEventListener('blur', this.release);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    w.addEventListener('mouseup', this.onMouseUp);
    w.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', this.onLock);
    document.addEventListener('pointerlockerror', this.onLockError);
  }

  // --- reading ---------------------------------------------------------

  /** Refresh the held-state values. Call once at the start of a frame. */
  poll(): void {
    const k = this.keys;
    let x = 0;
    let z = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) z += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) z -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (x === 0 && z === 0) {
      x = this.stickX;
      z = this.stickZ;
    }
    this.moveX = x;
    this.moveZ = z;
    this.sprint = k.has('ShiftLeft') || k.has('ShiftRight') || this.stickSprint;
    this.draw = this.mouseDraw || this.touchDraw;
    this.focus = this.mouseFocus || this.touchFocus;
  }

  /** True once for each press of the action. */
  took(action: Action): boolean {
    return this.pressed.delete(action);
  }

  /** Forget everything that happened this frame. Call at the end of a frame. */
  endFrame(): void {
    this.pressed.clear();
    this.lookX = 0;
    this.lookY = 0;
    this.slot = -1;
  }

  // --- writing (touch controls, tests) -----------------------------------

  press(action: Action): void {
    this.pressed.add(action);
  }

  setStick(x: number, z: number, sprint = false): void {
    this.stickX = x;
    this.stickZ = z;
    this.stickSprint = sprint;
  }

  addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  setDraw(held: boolean): void {
    this.touchDraw = held;
  }

  setFocus(held: boolean): void {
    this.touchFocus = held;
  }

  chooseSlot(index: number): void {
    this.slot = index;
  }

  /** Let go of everything (window lost focus, game paused). */
  readonly release = (): void => {
    this.keys.clear();
    this.mouseDraw = false;
    this.mouseFocus = false;
    this.touchDraw = false;
    this.touchFocus = false;
    this.stickX = 0;
    this.stickZ = 0;
    this.stickSprint = false;
  };

  // --- pointer lock ------------------------------------------------------

  requestLock(): void {
    if (this.touch || this.locked) return;
    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => this.onLockError());
    } catch {
      this.onLockError();
    }
  }

  exitLock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private readonly onLock = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    if (locked === this.locked) return;
    this.locked = locked;
    if (locked) this.freeLook = false;
    else {
      this.mouseDraw = false;
      this.mouseFocus = false;
    }
    this.onLockChange?.(locked);
  };

  private readonly onLockError = (): void => {
    if (!this.locked) this.freeLook = true;
  };

  /** The mouse may drive the game: it is captured, or capture is unavailable. */
  private get mouseLive(): boolean {
    return this.locked || this.freeLook;
  }

  // --- DOM events ----------------------------------------------------------

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (SWALLOW.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.onGesture?.();
    this.keys.add(e.code);
    const action = KEY_ACTIONS[e.code];
    if (action) this.pressed.add(action);
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 5) this.slot = n - 1;
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    this.onGesture?.();
    if (this.capture && !this.locked && !this.touch) this.requestLock();
    if (!this.mouseLive) return;
    if (e.button === 0) this.mouseDraw = true;
    else if (e.button === 2) this.mouseFocus = true;
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDraw = false;
    else if (e.button === 2) this.mouseFocus = false;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.mouseLive) return;
    // A stray huge delta sometimes arrives right after the pointer is captured.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    this.lookX += e.movementX;
    this.lookY += e.movementY;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (e.deltaY > 0) this.pressed.add('astraNext');
    else if (e.deltaY < 0) this.pressed.add('astraPrev');
  };
}
