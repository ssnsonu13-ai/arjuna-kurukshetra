/**
 * Runs the campaign: one stage script at a time, with a checkpoint at the
 * start of each stage. Also runs the quiet scene behind the title menu.
 */
import type { Game } from '../core/Game';
import { clamp } from '../core/math';
import { CHAPTERS } from './chapters';
import { CHAPTER_META } from './meta';
import { Story, type Script } from './Story';
import { titleScene } from './titleScene';

export interface StageDef {
  /** Shown on the chapter card and in the pause menu. */
  name: string;
  run: (s: Story) => Script;
}

export interface ChapterDef {
  stages: readonly StageDef[];
  /**
   * When Arjuna falls at `stage`: an earlier checkpoint the fallen screen may offer to go back to
   * (to choose a road again), with the words of its button. Null offers none.
   */
  retreat?: (game: Game, stage: number) => { label: string; stage: number } | null;
  /** A line for the screen that closes the chapter (the road taken, against the source). */
  doneNote?: (game: Game) => string | null;
}

/** Seconds Arjuna lies on the field before the card comes up. */
const FALL_PAUSE = 2.3;

export class Campaign {
  chapter = 0;
  stage = 0;
  /** A stage is being played (as opposed to the title backdrop). */
  active = false;
  private story: Story | null = null;
  private script: Script | null = null;
  private fallT = 0;
  private ended = false;

  constructor(private readonly game: Game) {}

  get stageName(): string {
    return CHAPTERS[this.chapter]?.stages[this.stage]?.name ?? '';
  }

  get stageCount(): number {
    return CHAPTERS[this.chapter]?.stages.length ?? 0;
  }

  /** "II. The Bed of Arrows · Shikhandi Before You" */
  get label(): string {
    const m = CHAPTER_META[this.chapter];
    if (!m) return '';
    const name = this.stageName;
    return name ? `${m.numeral}. ${m.title}  ·  ${name}` : `${m.numeral}. ${m.title}`;
  }

  private stop(): void {
    this.story?.dispose();
    this.story = null;
    this.script = null;
  }

  /** The scene behind the title menu. */
  startTitle(): void {
    this.stop();
    this.game.resetWorld();
    this.active = false;
    this.ended = false;
    this.story = new Story(this.game);
    this.script = titleScene(this.story);
  }

  start(chapter: number, stage: number): void {
    this.stop();
    const g = this.game;
    this.chapter = clamp(Math.floor(chapter), 0, CHAPTERS.length - 1);
    const def = CHAPTERS[this.chapter]!;
    this.stage = clamp(Math.floor(stage), 0, def.stages.length - 1);
    g.resetWorld();
    g.player.setChapter(this.chapter);
    this.active = true;
    this.ended = false;
    this.fallT = 0;
    this.story = new Story(g);
    this.story.black();
    this.script = def.stages[this.stage]!.run(this.story);
  }

  /** @param dt real seconds; the scripts keep time even while the world is held for a card */
  update(dt: number): void {
    const story = this.story;
    const script = this.script;
    if (!story || !script || this.ended) return;
    const g = this.game;
    if (this.active && !g.player.alive) {
      // He has fallen: the script waits while the field looks on.
      this.fallT += dt;
      if (this.fallT >= FALL_PAUSE) {
        this.ended = true;
        g.onFallen(null);
      }
      return;
    }
    story.update(dt);
    const done = script.next(dt).done === true;
    if (!this.active) {
      if (done) this.script = null;
      return;
    }
    if (story.failed) {
      this.ended = true;
      g.onFallen(story.failed);
    } else if (done) {
      this.ended = true;
      this.finishStage();
    }
  }

  private finishStage(): void {
    const g = this.game;
    const def = CHAPTERS[this.chapter]!;
    if (this.stage + 1 < def.stages.length) {
      g.checkpoint(this.chapter, this.stage + 1);
      this.start(this.chapter, this.stage + 1);
    } else {
      g.onChapterDone(this.chapter);
    }
  }
}
