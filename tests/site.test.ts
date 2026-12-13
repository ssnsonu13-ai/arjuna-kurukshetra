/**
 * The home page shows a returning player where they stand: "Continue", the chapter they are in, and
 * their best time beside each chapter fought through. It reads the game's save with a few lines of
 * script of its own, written into the page. These tests run those very lines against the game's own
 * reading of the same stored text, so that the two cannot drift apart.
 */
import { describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import { CHAPTER_META } from '../src/campaign/meta';
import { formatClock } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { SAVE_KEY, completeChapter, defaultSave, hasProgress, sanitizeSave, type SaveData } from '../src/core/save';

const scripts = [...page.matchAll(/<script data-reads="save">([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '');

const PLAY = 'Play now';
const TERMS = 'Free. Nothing to install, no account.';

interface Shown {
  button: string;
  terms: string;
  best: (string | null)[];
}

/** Run the page's own scripts over a stored save, and report what they would show. */
function shownFor(stored: string | null, storage: 'works' | 'is refused' = 'works'): Shown {
  const button = { textContent: PLAY };
  const terms = { textContent: TERMS };
  const notes = CHAPTER_META.map(() => ({ textContent: '', hidden: true }));
  const document = {
    querySelector: (q: string) => (q === '#play-now span' ? button : null),
    getElementById: (id: string) => (id === 'terms' ? terms : null),
    querySelectorAll: (q: string) => (q === '.chapters .best' ? notes : []),
  };
  const localStorage = {
    getItem(key: string): string | null {
      if (storage === 'is refused') throw new Error('SecurityError');
      return key === SAVE_KEY ? stored : null;
    },
  };
  for (const code of scripts) new Function('document', 'localStorage', code)(document, localStorage);
  return { button: button.textContent, terms: terms.textContent, best: notes.map((n) => (n.hidden ? null : n.textContent)) };
}

/** What the game itself makes of the same stored text. */
function fromTheGame(stored: string | null): Shown {
  let save: SaveData;
  try {
    save = stored ? sanitizeSave(JSON.parse(stored)) : defaultSave();
  } catch {
    save = defaultSave();
  }
  const going = hasProgress(save);
  const where = save.finished ? 'The war is fought through.' : `Chapter ${CHAPTER_META[save.chapter]?.numeral}.`;
  return {
    button: !going ? PLAY : save.finished ? 'Play again' : 'Continue',
    terms: going ? `${where} Your progress is kept in this browser.` : TERMS,
    best: CHAPTER_META.map((m) => {
      const r = save.records[String(m.index)];
      return r && r.seconds > 0 ? `Your best: ${formatClock(r.seconds)} · accuracy ${Math.round(r.accuracy * 100)}%` : null;
    }),
  };
}

describe('the home page, for someone who has played before', () => {
  it('reads the save under the name the game writes it', () => {
    expect(scripts).toHaveLength(2);
    for (const code of scripts) expect(code).toContain(`localStorage.getItem('${SAVE_KEY}')`);
    // what the page says to a first visitor, which the scripts replace
    expect(page).toContain(`<span>${PLAY}</span>`);
    expect(page).toContain(`id="terms">${TERMS}</p>`);
    expect(page.match(/<p class="best" hidden><\/p>/g)).toHaveLength(CHAPTER_META.length);
  });

  it('says nothing new to a first visitor', () => {
    const untouched = { button: PLAY, terms: TERMS, best: CHAPTER_META.map(() => null) };
    expect(shownFor(null)).toEqual(untouched);
    expect(shownFor('')).toEqual(untouched);
    expect(shownFor(JSON.stringify(defaultSave()))).toEqual(untouched);
    expect(shownFor('{not json')).toEqual(untouched);
    expect(shownFor('null')).toEqual(untouched);
    expect(shownFor('[]')).toEqual(untouched);
    expect(shownFor(JSON.stringify({ ...defaultSave(), v: 2, unlocked: 3 }))).toEqual(untouched);
    expect(shownFor(JSON.stringify(defaultSave()), 'is refused')).toEqual(untouched);
  });

  it('follows a war as the game records it, chapter by chapter', () => {
    let save = defaultSave();
    const times = [412.7, 655.2, 598.9, 1203.4, 847.05];
    const aim = [0.613, 0.48, 0.555, 0.5049, 0.9951];
    for (let i = 0; i < CHAPTER_META.length; i++) {
      // part of the way into the chapter
      save = { ...save, stage: 1 };
      let shown = shownFor(JSON.stringify(save));
      expect(shown).toEqual(fromTheGame(JSON.stringify(save)));
      expect(shown.button).toBe('Continue');
      expect(shown.terms).toBe(`Chapter ${CHAPTER_META[i]?.numeral}. Your progress is kept in this browser.`);
      // and through it
      save = completeChapter(save, i, times[i] ?? 0, aim[i] ?? 0);
      shown = shownFor(JSON.stringify(save));
      expect(shown).toEqual(fromTheGame(JSON.stringify(save)));
      expect(shown.best.filter(Boolean)).toHaveLength(i + 1);
    }
    const end = shownFor(JSON.stringify(save));
    expect(end.button).toBe('Play again');
    expect(end.terms).toBe('The war is fought through. Your progress is kept in this browser.');
    expect(end.best).toEqual([
      'Your best: 6:52 · accuracy 61%',
      'Your best: 10:55 · accuracy 48%',
      'Your best: 9:58 · accuracy 56%',
      'Your best: 20:03 · accuracy 50%',
      'Your best: 14:07 · accuracy 100%',
    ]);
  });

  it('agrees with the game on any save at all, sound or damaged', () => {
    const rng = new Rng(20261213);
    const odd: unknown[] = [undefined, null, true, false, '2', '', 'x', [], [1], {}, -1, -0.5, 0, 0.4, 1, 1.9, 2, 3, 4, 4.5, 5, 16, 17, 99, 1e9, 1e21, 86400, 86401];
    const any = (): unknown => rng.pick(odd);
    const record = (): unknown =>
      rng.chance(0.75) ? { seconds: rng.chance(0.8) ? rng.range(0, 2000) : any(), accuracy: rng.chance(0.8) ? rng.range(-0.2, 1.2) : any() } : any();
    for (let n = 0; n < 4000; n++) {
      const records: Record<string, unknown> = {};
      for (const key of ['0', '1', '2', '3', '4', '5', 'x']) if (rng.chance(0.5)) records[key] = record();
      const raw: Record<string, unknown> = {
        v: rng.chance(0.93) ? 1 : any(),
        unlocked: rng.chance(0.7) ? rng.int(0, 4) : any(),
        chapter: rng.chance(0.7) ? rng.int(0, 4) : any(),
        stage: rng.chance(0.7) ? rng.int(0, 3) : any(),
        finished: rng.chance(0.8) ? rng.chance(0.2) : any(),
        records: rng.chance(0.85) ? records : rng.chance(0.5) ? [record(), record()] : any(),
      };
      for (const key of Object.keys(raw)) if (rng.chance(0.04)) delete raw[key];
      const stored = JSON.stringify(rng.chance(0.03) ? [raw] : raw);
      expect(shownFor(stored), stored).toEqual(fromTheGame(stored));
    }
  });
});
