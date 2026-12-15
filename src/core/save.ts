/**
 * Progress and settings, kept in the browser's localStorage under one key.
 * Everything read back is sanitised field by field, so a save written by an
 * older build (or edited by hand) can never put the game into a broken state.
 */

export const SAVE_KEY = 'gandiva.save.v1';
export const CHAPTER_COUNT = 5;

export type Quality = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  /** Look sensitivity multiplier, 0.3 .. 3. */
  sensitivity: number;
  invertY: boolean;
  music: boolean;
  sfx: boolean;
  quality: Quality;
  /** Camera shake on impacts. */
  shake: boolean;
}

export interface ChapterRecord {
  /** Best completion time in seconds. */
  seconds: number;
  /** Best accuracy, 0..1 (arrows that struck a foe / arrows loosed). */
  accuracy: number;
}

export interface SaveData {
  v: 1;
  /** Highest chapter index the player may start (0-based). */
  unlocked: number;
  /** Chapter to resume. */
  chapter: number;
  /** Stage (checkpoint) inside that chapter to resume from. */
  stage: number;
  /** True once the whole war has been fought through. */
  finished: boolean;
  records: Record<string, ChapterRecord>;
  /**
   * The roads the player chose where the story offers one, by the choice's id
   * (for example `lake`), as the index of the option taken.
   */
  choices: Record<string, number>;
  settings: Settings;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultSettings(): Settings {
  return { sensitivity: 1, invertY: false, music: true, sfx: true, quality: 'auto', shake: true };
}

export function defaultSave(): SaveData {
  return {
    v: 1,
    unlocked: 0,
    chapter: 0,
    stage: 0,
    finished: false,
    records: {},
    choices: {},
    settings: defaultSettings(),
  };
}

/** A choice's id: short, lower case. Anything else in a save is dropped. */
const CHOICE_ID = /^[a-z][a-z0-9-]{0,31}$/;
/** No story offers more than this many choices, or more than this many options in one. */
const MAX_CHOICES = 16;
const MAX_OPTIONS = 8;

export function sanitizeChoices(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= MAX_CHOICES) break;
    if (!CHOICE_ID.test(id) || typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= MAX_OPTIONS) continue;
    out[id] = v;
  }
  return out;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function intIn(v: unknown, lo: number, hi: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, Math.floor(v)));
}

function numIn(v: unknown, lo: number, hi: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, v));
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

const QUALITIES: readonly Quality[] = ['auto', 'low', 'medium', 'high'];

export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isRecord(raw)) return d;
  const q = raw.quality;
  return {
    sensitivity: numIn(raw.sensitivity, 0.3, 3, d.sensitivity),
    invertY: bool(raw.invertY, d.invertY),
    music: bool(raw.music, d.music),
    sfx: bool(raw.sfx, d.sfx),
    quality: typeof q === 'string' && (QUALITIES as readonly string[]).includes(q) ? (q as Quality) : d.quality,
    shake: bool(raw.shake, d.shake),
  };
}

/** Turn anything (parsed JSON, null, garbage) into a valid save. */
export function sanitizeSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (!isRecord(raw) || raw.v !== 1) return d;
  const unlocked = intIn(raw.unlocked, 0, CHAPTER_COUNT - 1, 0);
  const chapter = intIn(raw.chapter, 0, unlocked, 0);
  const records: Record<string, ChapterRecord> = {};
  if (isRecord(raw.records)) {
    for (let i = 0; i < CHAPTER_COUNT; i++) {
      const r = raw.records[String(i)];
      if (isRecord(r)) {
        records[String(i)] = {
          seconds: numIn(r.seconds, 0, 86400, 0),
          accuracy: numIn(r.accuracy, 0, 1, 0),
        };
      }
    }
  }
  return {
    v: 1,
    unlocked,
    chapter,
    stage: intIn(raw.stage, 0, 16, 0),
    finished: bool(raw.finished, false),
    records,
    choices: sanitizeChoices(raw.choices),
    settings: sanitizeSettings(raw.settings),
  };
}

export function loadSave(storage: StorageLike | null): SaveData {
  if (!storage) return defaultSave();
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return defaultSave();
    return sanitizeSave(JSON.parse(text));
  } catch {
    return defaultSave();
  }
}

export function writeSave(storage: StorageLike | null, data: SaveData): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** Forget the campaign but keep the player's settings. */
export function eraseProgress(data: SaveData): SaveData {
  return { ...defaultSave(), settings: { ...data.settings } };
}

/** True when there is something a "Continue" button could resume. */
export function hasProgress(data: SaveData): boolean {
  return data.unlocked > 0 || data.chapter > 0 || data.stage > 0 || data.finished;
}

/**
 * Record a finished chapter. Returns a new save with the next chapter unlocked
 * and the best time / accuracy kept.
 */
export function completeChapter(
  data: SaveData,
  index: number,
  seconds: number,
  accuracy: number,
): SaveData {
  const next: SaveData = { ...data, records: { ...data.records } };
  const key = String(index);
  const prev = next.records[key];
  const acc = Math.min(1, Math.max(0, accuracy));
  next.records[key] = {
    seconds: prev && prev.seconds > 0 ? Math.min(prev.seconds, seconds) : seconds,
    accuracy: prev ? Math.max(prev.accuracy, acc) : acc,
  };
  if (index >= CHAPTER_COUNT - 1) {
    next.finished = true;
    next.unlocked = CHAPTER_COUNT - 1;
    next.chapter = CHAPTER_COUNT - 1;
    next.stage = 0;
  } else {
    next.unlocked = Math.max(next.unlocked, index + 1);
    next.chapter = index + 1;
    next.stage = 0;
  }
  return next;
}

/** localStorage, or null where the browser forbids it (private mode, sandboxed frames). */
export function browserStorage(): StorageLike | null {
  try {
    const s = globalThis.localStorage;
    const probe = '__gandiva_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
