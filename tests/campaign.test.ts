import { describe, expect, it } from 'vitest';
import { ASTRAS } from '../src/combat/astras';
import { CODEX } from '../src/campaign/codex';
import { CHAPTER_META } from '../src/campaign/meta';
import { COUNSEL, VERSES, citation, verse, type Verse, type VerseId } from '../src/campaign/verses';
import { CHAPTER_COUNT } from '../src/core/save';

const DEVANAGARI = /[ऀ-ॿ]/;

/** Verses in each of the eighteen chapters of the Gita as the game numbers it (see verses.ts). */
const GITA = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78];

const ids = Object.keys(VERSES) as VerseId[];
const all: Verse[] = ids.map((id) => VERSES[id]);

describe('the chapters', () => {
  it('are five, in order, and match what the save file counts', () => {
    expect(CHAPTER_META).toHaveLength(CHAPTER_COUNT);
    expect(CHAPTER_META.map((m) => m.index)).toEqual([0, 1, 2, 3, 4]);
    expect(CHAPTER_META.map((m) => m.numeral)).toEqual(['I', 'II', 'III', 'IV', 'V']);
  });

  it('each have a title in English and Sanskrit, a day of the war and a source', () => {
    for (const m of CHAPTER_META) {
      expect(m.title.length).toBeGreaterThan(3);
      expect(m.iast.length).toBeGreaterThan(3);
      expect(m.deva).toMatch(DEVANAGARI);
      expect(m.day).toMatch(/day$/);
      expect(m.parva).toMatch(/Parva/);
      expect(m.blurb.length).toBeGreaterThan(40);
      expect(m.blurb.length).toBeLessThan(140);
    }
    expect(new Set(CHAPTER_META.map((m) => m.title)).size).toBe(CHAPTER_COUNT);
  });

  it('follow the days of the war forward', () => {
    const order = ['first', 'tenth', 'twelfth', 'fourteenth', 'seventeenth'];
    CHAPTER_META.forEach((m, i) => expect(m.day).toContain(order[i]));
  });
});

describe('the verses of the Gita', () => {
  it('uses a verse table that adds up to seven hundred', () => {
    expect(GITA).toHaveLength(18);
    expect(GITA.reduce((a, b) => a + b, 0)).toBe(700);
  });

  it('cite a chapter and verse that exist', () => {
    for (const v of all) {
      expect(v.ref).toMatch(/^\d{1,2}\.\d{1,2}$/);
      const [c, n] = v.ref.split('.').map(Number) as [number, number];
      expect(c).toBeGreaterThanOrEqual(1);
      expect(c).toBeLessThanOrEqual(18);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(GITA[c - 1]!);
    }
  });

  it('are each quoted once', () => {
    expect(new Set(all.map((v) => v.ref)).size).toBe(all.length);
  });

  it('carry the Sanskrit in Devanagari and in transliteration, and an English rendering', () => {
    for (const v of all) {
      expect(v.deva).toMatch(DEVANAGARI);
      // A whole verse has the single danda at its middle and the double one at its end;
      // a first half stops on the single danda, a second half carries only the double one.
      const d = v.deva.trim();
      if (v.half === 'first') {
        expect(d.endsWith('।')).toBe(true);
        expect(d).not.toContain('॥');
      } else {
        expect(d.endsWith('॥')).toBe(true);
        expect(d.includes('।')).toBe(v.half === undefined);
      }
      expect(v.iast).not.toMatch(DEVANAGARI);
      expect(v.iast.length).toBeGreaterThan(30);
      // transliteration and Devanagari break into the same number of lines
      expect(v.iast.split('\n').length).toBe(v.deva.split('\n').length);
      expect(v.en).not.toMatch(DEVANAGARI);
      expect(v.en.length).toBeGreaterThan(30);
      expect(v.en.trim()).toMatch(/[.?!"']$/);
    }
  });

  it('are put in the right mouth', () => {
    for (const v of all) expect(['Dhritarashtra', 'Sanjaya', 'Arjuna', 'Krishna']).toContain(v.speaker);
    // The only verse Dhritarashtra speaks in the whole Gita is the first.
    expect(all.filter((v) => v.speaker === 'Dhritarashtra').map((v) => v.ref)).toEqual(['1.1']);
    expect(verse('disciple').speaker).toBe('Arjuna');
    expect(verse('doubtsGone').speaker).toBe('Arjuna');
    expect(verse('whereKrishna').speaker).toBe('Sanjaya');
    expect(verse('action').speaker).toBe('Krishna');
    expect(verse('refuge').speaker).toBe('Krishna');
    // The teaching proper (chapters 3 to 10 as quoted here) is all Krishna's.
    for (const v of all) {
      const c = Number(v.ref.split('.')[0]);
      if (c >= 3 && c <= 10) expect(v.speaker).toBe('Krishna');
    }
  });

  it('say so where only half a verse is quoted', () => {
    // 1.21 opens with Sanjaya's narration and 2.7 with Arjuna's confession of confusion: the game
    // quotes the second half of each. Of 10.37 and 11.32 it quotes the first half.
    expect(all.filter((v) => v.half).map((v) => `${v.ref} ${v.half}`)).toEqual([
      '1.21 second',
      '2.7 second',
      '10.37 first',
      '11.32 first',
    ]);
    expect(citation(verse('between'))).toBe('Bhagavad Gītā 1.21, second half');
    expect(citation(verse('time'))).toBe('Bhagavad Gītā 11.32, first half');
    expect(citation(verse('action'))).toBe('Bhagavad Gītā 2.47');
  });

  it('are looked up by id', () => {
    for (const id of ids) expect(verse(id)).toBe(VERSES[id]);
    expect(verse('action').ref).toBe('2.47');
    expect(verse('field').ref).toBe('1.1');
    expect(verse('whereKrishna').ref).toBe('18.78');
  });

  it('give counsel only in the words of Krishna', () => {
    expect(COUNSEL.length).toBeGreaterThanOrEqual(5);
    expect(new Set(COUNSEL).size).toBe(COUNSEL.length);
    for (const id of COUNSEL) {
      expect(ids).toContain(id);
      expect(verse(id).speaker).toBe('Krishna');
    }
  });
});

describe('the codex', () => {
  it('has well-formed entries with sources', () => {
    expect(new Set(CODEX.map((e) => e.id)).size).toBe(CODEX.length);
    for (const e of CODEX) {
      expect(e.id).toMatch(/^[a-z]+$/);
      expect(e.title.length).toBeGreaterThan(2);
      expect(e.deva).toMatch(DEVANAGARI);
      expect(e.body.length).toBeGreaterThan(0);
      for (const p of e.body) expect(p.length).toBeGreaterThan(40);
      expect(e.sources.length).toBeGreaterThan(0);
      for (const s of e.sources) expect(s.length).toBeGreaterThan(5);
    }
  });

  it('covers the hero, his charioteer, his bow, his car, his conch and his foes', () => {
    const have = CODEX.map((e) => e.id);
    for (const id of ['arjuna', 'krishna', 'gandiva', 'ratha', 'devadatta', 'astras', 'foes']) {
      expect(have).toContain(id);
    }
  });

  it('describes every astra the player can loose', () => {
    const entry = CODEX.find((e) => e.id === 'astras')!;
    const text = entry.body.join('\n');
    for (const a of ASTRAS) expect(text).toContain(a.name);
  });

  it('says plainly what the game has made up', () => {
    const entry = CODEX.find((e) => e.id === 'invented');
    expect(entry).toBeDefined();
    expect(entry!.body.join(' ')).toMatch(/game's own/);
  });
});
