import { describe, expect, it } from 'vitest';
import {
  CHAPTER_COUNT,
  SAVE_KEY,
  completeChapter,
  defaultSave,
  defaultSettings,
  eraseProgress,
  hasProgress,
  loadSave,
  sanitizeChoices,
  sanitizeSave,
  sanitizeSettings,
  writeSave,
  type StorageLike,
} from '../src/core/save';

class FakeStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const brokenStorage: StorageLike = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
  removeItem() {
    throw new Error('SecurityError');
  },
};

describe('sanitizeSettings', () => {
  it('falls back to the defaults for anything that is not an object', () => {
    for (const junk of [null, undefined, 3, 'x', [], true]) {
      expect(sanitizeSettings(junk)).toEqual(defaultSettings());
    }
  });

  it('keeps good values and repairs bad ones one field at a time', () => {
    const s = sanitizeSettings({
      sensitivity: 99,
      invertY: true,
      music: 'yes',
      sfx: false,
      quality: 'ultra',
      shake: 0,
    });
    expect(s).toEqual({ sensitivity: 3, invertY: true, music: true, sfx: false, quality: 'auto', shake: true });
    expect(sanitizeSettings({ sensitivity: 0.01 }).sensitivity).toBe(0.3);
    expect(sanitizeSettings({ sensitivity: Number.NaN }).sensitivity).toBe(1);
    expect(sanitizeSettings({ quality: 'low' }).quality).toBe('low');
  });
});

describe('sanitizeSave', () => {
  it('turns garbage into a fresh save', () => {
    for (const junk of [null, undefined, 'x', 7, [], {}, { v: 2, unlocked: 4 }]) {
      expect(sanitizeSave(junk)).toEqual(defaultSave());
    }
  });

  it('never lets the resume point run ahead of what is unlocked', () => {
    const s = sanitizeSave({ v: 1, unlocked: 2, chapter: 4, stage: 1 });
    expect(s.unlocked).toBe(2);
    expect(s.chapter).toBe(2);
    expect(s.stage).toBe(1);
  });

  it('clamps numbers into range', () => {
    const s = sanitizeSave({ v: 1, unlocked: 99, chapter: -3, stage: 400, finished: 'yes' });
    expect(s.unlocked).toBe(CHAPTER_COUNT - 1);
    expect(s.chapter).toBe(0);
    expect(s.stage).toBe(16);
    expect(s.finished).toBe(false);
    expect(sanitizeSave({ v: 1, unlocked: 2.9 }).unlocked).toBe(2);
  });

  it('keeps only the records of real chapters, repaired', () => {
    const s = sanitizeSave({
      v: 1,
      unlocked: 3,
      records: {
        '0': { seconds: 300, accuracy: 0.6 },
        '1': { seconds: -5, accuracy: 7 },
        '2': 'nope',
        '9': { seconds: 1, accuracy: 1 },
        __proto__: { seconds: 1, accuracy: 1 },
      },
    });
    expect(s.records).toEqual({
      '0': { seconds: 300, accuracy: 0.6 },
      '1': { seconds: 0, accuracy: 1 },
    });
  });
});

describe('sanitizeChoices', () => {
  it('starts with no roads chosen, and an older save without them loads with none', () => {
    expect(defaultSave().choices).toEqual({});
    const old = { ...defaultSave() } as Record<string, unknown>;
    delete old.choices;
    expect(sanitizeSave(old).choices).toEqual({});
  });

  it('keeps well-formed choices and drops everything else', () => {
    expect(sanitizeChoices(null)).toEqual({});
    expect(sanitizeChoices([1, 2])).toEqual({});
    expect(
      sanitizeChoices({ lake: 1, ford: 0, 'Bad Id': 1, x: -1, y: 1.5, z: '1', w: 8, 'a-b': 7 }),
    ).toEqual({ lake: 1, ford: 0, 'a-b': 7 });
    // a hand-edited save cannot reach the object's prototype
    const out = sanitizeChoices(JSON.parse('{"__proto__": 1, "constructor": 0}'));
    expect(Object.keys(out)).toEqual(['constructor']);
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
  });

  it('keeps no more than sixteen', () => {
    const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`c${i}`, 0]));
    expect(Object.keys(sanitizeChoices(many))).toHaveLength(16);
  });
});

describe('loading and writing', () => {
  it('starts fresh without storage, or when storage is empty, corrupt or forbidden', () => {
    expect(loadSave(null)).toEqual(defaultSave());
    const st = new FakeStorage();
    expect(loadSave(st)).toEqual(defaultSave());
    st.setItem(SAVE_KEY, '{not json');
    expect(loadSave(st)).toEqual(defaultSave());
    st.setItem(SAVE_KEY, '"a string"');
    expect(loadSave(st)).toEqual(defaultSave());
    expect(loadSave(brokenStorage)).toEqual(defaultSave());
  });

  it('round-trips a save', () => {
    const st = new FakeStorage();
    let data = defaultSave();
    data = completeChapter(data, 0, 412.5, 0.61);
    data.settings.sensitivity = 1.8;
    data.settings.quality = 'medium';
    data.stage = 1;
    data.choices = { lake: 1 };
    expect(writeSave(st, data)).toBe(true);
    expect([...st.map.keys()]).toEqual([SAVE_KEY]);
    expect(loadSave(st)).toEqual(data);
  });

  it('reports a write that could not be made instead of throwing', () => {
    expect(writeSave(null, defaultSave())).toBe(false);
    expect(writeSave(brokenStorage, defaultSave())).toBe(false);
  });
});

describe('completeChapter', () => {
  it('opens the next chapter and moves the resume point to it', () => {
    const a = defaultSave();
    const b = completeChapter(a, 0, 500, 0.5);
    expect(b.unlocked).toBe(1);
    expect(b.chapter).toBe(1);
    expect(b.stage).toBe(0);
    expect(b.finished).toBe(false);
    expect(b.records['0']).toEqual({ seconds: 500, accuracy: 0.5 });
    // the save handed in is left alone
    expect(a).toEqual(defaultSave());
  });

  it('keeps the best time and the best accuracy separately', () => {
    let s = completeChapter(defaultSave(), 0, 500, 0.5);
    s = completeChapter(s, 0, 430, 0.4);
    expect(s.records['0']).toEqual({ seconds: 430, accuracy: 0.5 });
    s = completeChapter(s, 0, 600, 0.9);
    expect(s.records['0']).toEqual({ seconds: 430, accuracy: 0.9 });
    s = completeChapter(s, 0, 420, 4);
    expect(s.records['0']).toEqual({ seconds: 420, accuracy: 1 });
  });

  it('does not lock chapters again when an early one is replayed', () => {
    let s = defaultSave();
    for (let i = 0; i < 3; i++) s = completeChapter(s, i, 300, 0.5);
    expect(s.unlocked).toBe(3);
    s = completeChapter(s, 0, 300, 0.5);
    expect(s.unlocked).toBe(3);
    expect(s.chapter).toBe(1);
  });

  it('marks the war as fought through after the last chapter', () => {
    let s = defaultSave();
    for (let i = 0; i < CHAPTER_COUNT; i++) {
      expect(s.finished).toBe(false);
      s = completeChapter(s, i, 300 + i, 0.5);
    }
    expect(s.finished).toBe(true);
    expect(s.unlocked).toBe(CHAPTER_COUNT - 1);
    expect(s.chapter).toBe(CHAPTER_COUNT - 1);
    expect(Object.keys(s.records)).toHaveLength(CHAPTER_COUNT);
    // and what it wrote survives the sanitiser unchanged
    expect(sanitizeSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe('progress', () => {
  it('knows whether there is anything to continue', () => {
    expect(hasProgress(defaultSave())).toBe(false);
    expect(hasProgress({ ...defaultSave(), stage: 1 })).toBe(true);
    expect(hasProgress(completeChapter(defaultSave(), 0, 1, 1))).toBe(true);
    expect(hasProgress({ ...defaultSave(), finished: true })).toBe(true);
  });

  it('forgets the campaign but not the settings', () => {
    let s = completeChapter(defaultSave(), 0, 300, 0.5);
    s.choices = { lake: 1 };
    s.settings.invertY = true;
    s.settings.sensitivity = 2.2;
    const e = eraseProgress(s);
    expect(hasProgress(e)).toBe(false);
    expect(e.records).toEqual({});
    expect(e.choices).toEqual({});
    expect(e.settings).toEqual(s.settings);
    expect(e.settings).not.toBe(s.settings);
  });
});
