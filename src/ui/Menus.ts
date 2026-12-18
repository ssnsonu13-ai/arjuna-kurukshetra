/**
 * Full-screen menus: title, pause, how to play, codex, settings, chapter
 * select, and the cards shown when Arjuna falls, when a chapter ends and when
 * the war is over.
 */
import { readTally } from '../core/tally';
import { CODEX } from '../campaign/codex';
import { CHAPTER_META } from '../campaign/meta';
import { citation, verse, type Verse } from '../campaign/verses';
import type { Game } from '../core/Game';
import { formatClock } from '../core/math';
import { CHAPTER_COUNT, hasProgress, type Quality } from '../core/save';
import { el, setRich } from './dom';
import { chapterArt, dress, opening, portrait, warmChapter, type PortraitId } from './paintings';

/** Which warriors are painted into which Codex entry. */
const PAINTED: Readonly<Record<string, readonly PortraitId[]>> = {
  arjuna: ['arjuna'],
  krishna: ['krishna'],
  astras: ['drona'],
  foes: ['bhishma', 'bhagadatta', 'jayadratha', 'karna'],
};

/** What to write under each painted warrior. */
const WARRIOR_NAME: Readonly<Record<PortraitId, string>> = {
  arjuna: 'Arjuna',
  krishna: 'Krishna',
  bhishma: 'Bhishma',
  drona: 'Drona',
  bhagadatta: 'Bhagadatta',
  jayadratha: 'Jayadratha',
  karna: 'Karna',
};

export type ScreenId =
  | 'none'
  | 'title'
  | 'pause'
  | 'how'
  | 'codex'
  | 'settings'
  | 'chapters'
  | 'fallen'
  | 'chapterDone'
  | 'ending';

export interface FallenInfo {
  title: string;
  text: string;
  verse: Verse;
  /** An earlier checkpoint to go back to instead, with the words of its button. */
  retreat?: { label: string; stage: number } | null;
}

export interface ChapterDoneInfo {
  index: number;
  seconds: number;
  accuracy: number;
  kills: number;
  falls: number;
  /** The road taken, against the source. */
  note?: string | null;
}

type Parent = 'title' | 'pause';

const KEYS: readonly (readonly [string, string])[] = [
  ['Move', '[W] [A] [S] [D]'],
  ['Look and aim', 'Mouse'],
  ['Draw Gandiva', 'Hold [LMB], release to loose'],
  ['Steady the aim', 'Hold [RMB]'],
  ['Run', '[Shift]'],
  ['Jump', '[Space]'],
  ['Roll under arrows', '[C]'],
  ['Strike with the bow', '[V]'],
  ['Blow the conch Devadatta', '[R]'],
  ['Mount, step down, act', '[F]'],
  ['Choose an astra', '[1]–[5] or the wheel; [Q] plain arrow'],
  ['Pause · Mute', '[Esc] or [P] · [M]'],
];

/** The few keys the title screen shows; How to play has them all. */
const TITLE_KEYS: readonly (readonly [string, string])[] = [
  ['Move', '[W] [A] [S] [D]'],
  ['Look and aim', 'Mouse'],
  ['Draw, then loose', 'Hold [LMB]'],
  ['Steady the aim', 'Hold [RMB]'],
  ['Run', '[Shift]'],
  ['Jump', '[Space]'],
  ['Roll', '[C]'],
  ['Strike with the bow', '[V]'],
  ['Mount, step down, act', '[F]'],
  ['Pause', '[Esc] [P]'],
];

const CAR_KEYS: readonly (readonly [string, string])[] = [
  ['Drive on · rein in', '[W] · [S]'],
  ['Turn', '[A] [D]'],
  ['Gallop', '[Shift]'],
];

const TOUCH_KEYS: readonly (readonly [string, string])[] = [
  ['Move', 'Left thumb, anywhere on the left half'],
  ['Look and aim', 'Drag on the right half'],
  ['Draw Gandiva', 'Hold the bow button, slide to aim, lift to loose'],
  ['Roll · Strike · Jump · Conch', 'The small buttons around the bow'],
  ['Astras', 'Tap one on the belt at the bottom'],
  ['Mount, step down, act', 'Tap the prompt when it appears'],
];

const TIPS: readonly string[] = [
  'A full draw flies flat, hits three times as hard and goes through a shield. A snap-shot does not.',
  'The crosshair shows where the arrow will fall, not where the bow points. Put it on the man and loose.',
  'A shot to the head is worth nearly two.',
  'Astras need a deep draw and tejas. Tejas returns slowly, faster with each foe that falls, and with a blast of the conch.',
  'Cut down a standard and the men under it run.',
  'A roll carries you under arrows and blows. Rest out of the fight for a few breaths and your wounds close.',
];

export class Menus {
  current: ScreenId = 'none';
  private readonly root: HTMLElement;
  private parent: Parent = 'title';
  private codexId = CODEX[0]!.id;

  constructor(host: HTMLElement, private readonly game: Game) {
    this.root = el('div', 'menus hidden', '', host);
  }

  get open(): boolean {
    return this.current !== 'none';
  }

  hide(): void {
    this.current = 'none';
    this.root.classList.add('hidden');
    this.root.textContent = '';
  }

  /** Enter: press the screen's main button. */
  confirm(): void {
    const b = this.root.querySelector<HTMLButtonElement>('button.primary');
    b?.click();
  }

  /** Escape. Returns true if a screen handled it. */
  back(): boolean {
    switch (this.current) {
      case 'how':
      case 'codex':
      case 'settings':
      case 'chapters':
        this.game.audio.ui('back');
        if (this.parent === 'pause') this.showPause();
        else this.showTitle();
        return true;
      case 'pause':
        this.game.resume();
        return true;
      default:
        return false;
    }
  }

  // --- plumbing -----------------------------------------------------------------

  private begin(id: ScreenId, className: string): HTMLElement {
    this.current = id;
    this.root.classList.remove('hidden');
    this.root.textContent = '';
    this.root.classList.toggle('on-title', id === 'title');
    const screen = el('div', `screen ${className}`, '', this.root);
    return screen;
  }

  private button(parent: HTMLElement, label: string, run: () => void, primary = false, kind: 'select' | 'back' = 'select'): HTMLButtonElement {
    const b = el('button', primary ? 'btn primary' : 'btn', label, parent);
    b.type = 'button';
    b.addEventListener('click', () => {
      this.game.audio.unlock();
      this.game.audio.ui(kind);
      run();
    });
    b.addEventListener('pointerenter', () => this.game.audio.ui('move'));
    return b;
  }

  private backButton(parent: HTMLElement): void {
    this.button(parent, 'Back', () => (this.parent === 'pause' ? this.showPause() : this.showTitle()), false, 'back');
  }

  private verseBlock(parent: HTMLElement, v: Verse, className = 'm-verse'): void {
    const box = el('div', className, '', parent);
    el('div', 'mv-deva', v.deva, box).lang = 'sa';
    el('div', 'mv-iast', v.iast, box).lang = 'sa-Latn';
    el('div', 'mv-en', v.en, box);
    el('div', 'mv-ref', citation(v), box);
  }

  // --- title ---------------------------------------------------------------------

  showTitle(): void {
    const g = this.game;
    this.parent = 'title';
    const s = this.begin('title', 'title');

    // The opening painting fills the screen; the words stand on its darker side.
    const wide = opening('wide');
    const tall = opening('tall');
    if (wide) {
      const pic = el('picture', 'title-back', '', s);
      if (tall) {
        const src = el('source', '', '', pic);
        src.media = '(max-aspect-ratio: 4/5)';
        src.srcset = tall.srcset;
        src.sizes = '100vw';
        src.width = tall.width;
        src.height = tall.height;
      }
      dress(el('img', '', '', pic), wide, 'max(100vw, 177.78vh)', '');
    }

    const col = el('div', 'title-col', '', s);
    el('div', 'title-kicker', 'Arjuna at Kurukshetra', col);
    el('h1', 'title-name', 'Gandiva', col);
    el('div', 'title-deva', 'गाण्डीव', col).lang = 'sa';
    el('p', 'title-tag', 'Take up the bow beside Krishna on the field of the Kurus.', col);
    if (g.cheat) el('div', 'cheat-on', 'Cheat on: every chapter is open, and the pause menu can win the chapter in play', col);

    const nav = el('nav', 'menu title-actions', '', col);
    const save = g.save;
    if (hasProgress(save) && !save.finished) {
      const m = CHAPTER_META[save.chapter] ?? CHAPTER_META[0]!;
      this.button(nav, `Continue  ·  ${m.numeral}. ${m.title}`, () => {
        warmChapter(save.chapter);
        g.startChapter(save.chapter, save.stage);
      }, true);
      this.button(nav, 'Begin again', () => {
        warmChapter(0);
        g.startChapter(0, 0);
      });
    } else {
      this.button(nav, save.finished ? 'Fight the war again' : 'Begin', () => {
        warmChapter(0);
        g.startChapter(0, 0);
      }, true);
    }
    const more = el('nav', 'menu title-more', '', col);
    this.button(more, 'Chapters', () => this.showChapters());
    this.button(more, 'How to play', () => this.showHow());
    this.button(more, 'Codex', () => this.showCodex());
    this.button(more, 'Settings', () => this.showSettings());

    // The controls at a glance, for the device in hand.
    const keys = el('div', 'title-keys', '', col);
    const rows = g.input.touch ? TOUCH_KEYS.slice(0, 4) : TITLE_KEYS;
    for (const [what, how] of rows) {
      const row = el('div', 'tk-row', '', keys);
      el('span', 'tk-what', what, row);
      setRich(el('span', 'tk-how', '', row), how);
    }
    const tally = el('p', 'title-tally', '', col);
    tally.hidden = true;
    void readTally().then((n) => {
      if (n === null || !tally.isConnected) return;
      tally.textContent = `${n.toLocaleString('en-IN')} arrows loosed by every player so far`;
      tally.hidden = false;
    });
    el('p', 'title-credit', 'Best with sound. Free, and made with Claude. The Codex gives the sources.', col);
    const social = el('div', 'title-social', '', col);
    for (const [lead, name, href] of [
      ['Follow on ', 'Instagram', 'https://www.instagram.com/sonu_ssn/'],
      ['Subscribe on ', 'YouTube', 'https://www.youtube.com/@SumanSaurabhNanda'],
    ] as const) {
      const a = el('a', '', '', social);
      el('span', 'ts-lead', lead, a);
      a.append(name);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }

    const v = verse('amongPandavas');
    const card = el('aside', 'title-card', '', s);
    el('div', 'tc-iast', v.iast, card).lang = 'sa-Latn';
    el('div', 'tc-en', v.en, card);
    el('div', 'tc-cite', citation(v), card);
  }

  // --- pause ---------------------------------------------------------------------

  showPause(): void {
    const g = this.game;
    this.parent = 'pause';
    const s = this.begin('pause', 'panel');
    el('div', 'kicker', g.chapterLabel, s);
    el('h2', '', 'Paused', s);
    const objective = g.hud.currentObjective();
    if (objective) {
      const box = el('div', 'pause-objective', '', s);
      el('h3', '', 'Objective', box);
      setRich(el('p', 'pause-obj-text', '', box), objective.text);
      if (objective.detail) el('p', 'pause-obj-detail', objective.detail, box);
    }
    const nav = el('nav', 'menu', '', s);
    this.button(nav, 'Resume', () => g.resume(), true);
    this.button(nav, 'Restart from the last checkpoint', () => g.restartStage());
    if (g.cheat) this.button(nav, 'Win this chapter (cheat)', () => g.winChapter());
    this.button(nav, 'How to play', () => this.showHow());
    this.button(nav, 'Codex', () => this.showCodex());
    this.button(nav, 'Settings', () => this.showSettings());
    this.button(nav, 'Leave for the title', () => g.toTitle(), false, 'back');
  }

  // --- how to play ------------------------------------------------------------------

  showHow(): void {
    const s = this.begin('how', 'panel wide');
    el('h2', '', 'How to play', s);
    const cols = el('div', 'cols', '', s);
    const table = (title: string, rows: readonly (readonly [string, string])[], parent: HTMLElement): void => {
      const box = el('div', 'keys', '', parent);
      el('h3', '', title, box);
      for (const [what, how] of rows) {
        const row = el('div', 'key-row', '', box);
        el('span', 'key-what', what, row);
        setRich(el('span', 'key-how', '', row), how);
      }
    };
    const left = el('div', 'col', '', cols);
    const right = el('div', 'col', '', cols);
    if (this.game.input.touch) {
      table('Touch', TOUCH_KEYS, left);
      table('Keyboard and mouse', KEYS, right);
    } else {
      table('On foot', KEYS, left);
      table('In the chariot (Krishna drives)', CAR_KEYS, right);
      table('Touch screens', TOUCH_KEYS, right);
    }
    const tips = el('div', 'tips', '', s);
    el('h3', '', 'The archer\'s craft', tips);
    const ul = el('ul', '', '', tips);
    for (const t of TIPS) el('li', '', t, ul);
    const nav = el('nav', 'menu row', '', s);
    this.backButton(nav);
  }

  // --- codex -----------------------------------------------------------------------

  showCodex(): void {
    const s = this.begin('codex', 'panel wide');
    el('h2', '', 'Codex', s);
    const body = el('div', 'codex', '', s);
    const list = el('div', 'codex-list', '', body);
    const page = el('div', 'codex-page', '', body);
    const open = (id: string): void => {
      this.codexId = id;
      const entry = CODEX.find((c) => c.id === id) ?? CODEX[0]!;
      list.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === entry.id));
      page.textContent = '';
      const head = el('div', 'codex-head', '', page);
      el('h3', '', entry.title, head);
      el('span', 'codex-deva', entry.deva, head).lang = 'sa';
      const painted = PAINTED[entry.id] ?? [];
      if (painted.length) {
        // one warrior stands beside the words; several stand in a row above them, in the order told of
        const row = el('div', painted.length > 1 ? 'codex-art-row' : 'codex-art-one', '', page);
        for (const id of painted) {
          const art = portrait(id);
          if (!art) continue;
          const box = el('figure', 'codex-art', '', row);
          dress(el('img', '', '', box), art, '100px');
          el('figcaption', '', WARRIOR_NAME[id] ?? '', box);
        }
      }
      for (const para of entry.body) el('p', '', para, page);
      const src = el('div', 'codex-src', '', page);
      el('div', 'codex-src-cap', 'Sources', src);
      for (const line of entry.sources) el('div', '', line, src);
      page.scrollTop = 0;
    };
    for (const entry of CODEX) {
      const b = this.button(list, entry.title, () => open(entry.id));
      b.classList.add('tab');
      b.dataset.id = entry.id;
    }
    open(this.codexId);
    const nav = el('nav', 'menu row', '', s);
    this.backButton(nav);
  }

  // --- settings --------------------------------------------------------------------

  showSettings(): void {
    const g = this.game;
    const st = g.save.settings;
    const s = this.begin('settings', 'panel');
    el('h2', '', 'Settings', s);
    const form = el('div', 'form', '', s);

    const row = (label: string): HTMLElement => {
      const r = el('label', 'field', '', form);
      el('span', 'field-label', label, r);
      return r;
    };
    const toggle = (label: string, value: boolean, set: (v: boolean) => void): void => {
      const r = row(label);
      const input = el('input', '', '', r);
      input.type = 'checkbox';
      input.checked = value;
      input.addEventListener('change', () => {
        set(input.checked);
        g.applySettings();
        g.audio.ui('move');
      });
    };

    const sens = row('Look sensitivity');
    const range = el('input', '', '', sens);
    range.type = 'range';
    range.min = '0.3';
    range.max = '3';
    range.step = '0.05';
    range.value = String(st.sensitivity);
    const out = el('span', 'field-value', st.sensitivity.toFixed(2), sens);
    range.addEventListener('input', () => {
      st.sensitivity = Number(range.value);
      out.textContent = st.sensitivity.toFixed(2);
      g.applySettings();
    });

    toggle('Invert vertical look', st.invertY, (v) => (st.invertY = v));
    toggle('Music', st.music, (v) => (st.music = v));
    toggle('Sound', st.sfx, (v) => (st.sfx = v));
    toggle('Camera shake', st.shake, (v) => (st.shake = v));

    const q = row('Graphics');
    const select = el('select', '', '', q);
    for (const [value, label] of [
      ['auto', 'Automatic'],
      ['low', 'Low'],
      ['medium', 'Medium'],
      ['high', 'High'],
    ] as const) {
      const o = el('option', '', label, select);
      o.value = value;
    }
    select.value = st.quality;
    const note = el('div', 'field-note hidden', 'Graphics change when the page is reloaded.', form);
    const reload = this.button(form, 'Reload now', () => location.reload());
    reload.classList.add('hidden', 'small');
    select.addEventListener('change', () => {
      st.quality = select.value as Quality;
      g.applySettings();
      note.classList.remove('hidden');
      reload.classList.remove('hidden');
    });
    el('div', 'field-note', `Now running at ${g.spec.level} quality.`, form);

    const nav = el('nav', 'menu row', '', s);
    this.backButton(nav);
    if (this.parent === 'title' && hasProgress(g.save)) {
      let armed = false;
      const erase = this.button(nav, 'Erase progress', () => {
        if (!armed) {
          armed = true;
          erase.textContent = 'Erase everything? Press again';
          erase.classList.add('danger');
          return;
        }
        g.eraseProgress();
        this.showSettings();
      });
    }
  }

  // --- chapter select ------------------------------------------------------------------

  showChapters(): void {
    const g = this.game;
    const s = this.begin('chapters', 'panel wide');
    el('h2', '', 'Chapters', s);
    const grid = el('div', 'chapters', '', s);
    for (const m of CHAPTER_META) {
      const locked = m.index > g.save.unlocked;
      const card = el('button', locked ? 'chapter locked' : 'chapter', '', grid);
      card.type = 'button';
      card.disabled = locked;
      el('div', 'ch-num', m.numeral, card);
      const body = el('div', 'ch-body', '', card);
      const head = el('div', 'ch-head', '', body);
      el('span', 'ch-title', m.title, head);
      el('span', 'ch-deva', m.deva, head).lang = 'sa';
      el('div', 'ch-day', `${m.day}  ·  ${m.parva}`, body);
      el('div', 'ch-blurb', locked ? 'Not yet reached.' : m.blurb, body);
      const rec = g.save.records[String(m.index)];
      if (rec) el('div', 'ch-rec', `Best ${formatClock(rec.seconds)}  ·  accuracy ${Math.round(rec.accuracy * 100)}%`, body);
      const art = chapterArt(m.index);
      if (art) {
        // A thumbnail, so the list of chapters costs a little and not a lot; the whole painting is
        // asked for when the chapter itself begins.
        const img = el('img', 'ch-art', '', card);
        dress(img, art, '190px', '');
        img.loading = 'lazy';
      }
      if (!locked) {
        card.addEventListener('click', () => {
          g.audio.unlock();
          g.audio.ui('select');
          warmChapter(m.index);
          g.startChapter(m.index, 0);
        });
      }
    }
    const nav = el('nav', 'menu row', '', s);
    this.backButton(nav);
  }

  // --- outcome cards ----------------------------------------------------------------------

  showFallen(info: FallenInfo): void {
    const g = this.game;
    const s = this.begin('fallen', 'panel fallen');
    el('div', 'kicker', g.chapterLabel, s);
    el('h2', '', info.title, s);
    el('p', 'lead', info.text, s);
    this.verseBlock(s, info.verse);
    const nav = el('nav', 'menu', '', s);
    this.button(nav, 'Arise', () => g.restartStage(), true);
    const back = info.retreat;
    if (back) this.button(nav, back.label, () => g.restartAt(back.stage));
    this.button(nav, 'Leave the field', () => g.toTitle(), false, 'back');
  }

  showChapterDone(info: ChapterDoneInfo): void {
    const g = this.game;
    const m = CHAPTER_META[info.index] ?? CHAPTER_META[0]!;
    const s = this.begin('chapterDone', 'panel done');
    const art = chapterArt(info.index);
    // the same cut the card at the start of the chapter asked for, so it is found and not fetched again
    if (art) dress(el('img', 'done-art', '', s), art, 'max(100vw, 177.78vh)');
    el('div', 'kicker', `Chapter ${m.numeral} complete`, s);
    const head = el('div', 'done-head', '', s);
    el('h2', '', m.title, head);
    el('span', 'done-deva', m.deva, head).lang = 'sa';
    const stats = el('div', 'stats', '', s);
    const stat = (label: string, value: string): void => {
      const box = el('div', 'stat', '', stats);
      el('div', 'stat-value', value, box);
      el('div', 'stat-label', label, box);
    };
    stat('Time', formatClock(info.seconds));
    stat('Accuracy', `${Math.round(info.accuracy * 100)}%`);
    stat('Foes felled', String(info.kills));
    stat('Times fallen', String(info.falls));
    if (info.note) el('p', 'done-note', info.note, s);
    const last = info.index >= CHAPTER_COUNT - 1;
    const next = CHAPTER_META[info.index + 1];
    if (next) {
      const up = el('div', 'up-next', '', s);
      el('div', 'un-cap', 'Next', up);
      el('div', 'un-title', `${next.numeral}. ${next.title}  ·  ${next.day}`, up);
      el('div', 'un-blurb', next.blurb, up);
    }
    const nav = el('nav', 'menu', '', s);
    if (next) warmChapter(next.index);
    this.button(nav, last ? 'Continue' : 'Go on', () => (last ? g.showEnding() : g.startChapter(info.index + 1, 0)), true);
    this.button(nav, 'Return to the title', () => g.toTitle(), false, 'back');
  }

  showEnding(): void {
    const g = this.game;
    const s = this.begin('ending', 'panel ending');
    el('div', 'kicker', 'The eighteenth day', s);
    el('h2', '', 'The war is over', s);
    el(
      'p',
      'lead',
      'Of the eighteen armies that came to Kurukshetra, a handful of men walked away. That evening Krishna had Arjuna step down from the chariot first; and when Krishna stepped down after him, the ape left the banner, and the car, long since struck by the weapons of Drona and Karna, burned to ash where it stood.',
      s,
    );
    this.verseBlock(s, verse('whereKrishna'));
    let seconds = 0;
    let n = 0;
    for (const m of CHAPTER_META) {
      const rec = g.save.records[String(m.index)];
      if (rec) {
        seconds += rec.seconds;
        n++;
      }
    }
    if (n > 0) el('div', 'fine', `Your war: ${n} of ${CHAPTER_COUNT} chapters, best times together ${formatClock(seconds)}.`, s);
    const nav = el('nav', 'menu', '', s);
    this.button(nav, 'Return to the title', () => g.toTitle(), true);
  }
}
