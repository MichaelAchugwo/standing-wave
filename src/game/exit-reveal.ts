import { ACOUSTICS } from '../acoustics/config';
import { campaignChapters } from './campaign-index';

/** Presentation only: how strongly the exit glyph shows. It reads the measured
 * field at the exit cell (the rattle sensor's running mean square, which every
 * chapter places on the exit unless it authors its own rattle point) and never
 * feeds back into physics, hearing, content hashes or replays. */
export const EXIT_REVEAL = Object.freeze({
  /** Root-mean-square pressure at the exit that shows the glyph fully. A clap
   * across the exit's own room exceeds it; one heard around a lined partition
   * or footsteps a stride away stay well below it. */
  fullRms: 1 / 1500,
  /** Glyph brightness falls by e every 40 ticks, fading within about two seconds. */
  decayTicks: 40,
});

export interface ExitRevealRoom { exit: { x: number; y: number }; rattle: { x: number; y: number } }

/** Only rooms whose rattle sensor sits on the exit cell can measure the exit. */
export function exitRevealMeasured(room: ExitRevealRoom) {
  return Math.floor(room.exit.x / ACOUSTICS.cellSize) === room.rattle.x && Math.floor(room.exit.y / ACOUSTICS.cellSize) === room.rattle.y;
}

/** Visibility rises at once with the measured level and decays with simulated
 * ticks, like the creature's own sound-driven visibility. Rooms that cannot
 * measure their exit keep the glyph fully visible. */
export class ExitReveal {
  private step: number | undefined;
  private level = 0;
  constructor(readonly measured: boolean) {}
  /** `step` is the acoustic substep count; `meanSquare` the exit sensor's running mean square. */
  observe(step: number, meanSquare: number) {
    if (!this.measured) return 1;
    if (!Number.isFinite(step) || !Number.isFinite(meanSquare) || meanSquare < 0) throw Error('Invalid exit reveal measurement.');
    if (this.step === undefined || step < this.step) this.level = 0;
    else this.level *= Math.exp(-(step - this.step) / ACOUSTICS.substeps / EXIT_REVEAL.decayTicks);
    this.step = step;
    this.level = Math.max(this.level, Math.min(1, Math.sqrt(meanSquare) / EXIT_REVEAL.fullRms));
    return this.level;
  }
}

const pageReveals = new WeakMap<object, ExitReveal>();
/** Only the campaign chapters opt in. Drafts (`?draft=N`) and prototype rooms
 * keep their exit always visible: their owners have not measured or accepted a
 * sound-revealed exit, even where the rattle sensor sits on the exit cell. */
export function exitRevealChapter(chapterNumber: number | undefined) {
  return chapterNumber !== undefined && (campaignChapters as readonly number[]).includes(chapterNumber);
}
/** Glyph alpha for the page's room: `chapterNumber` is the campaign chapter the
 * page opened (undefined for drafts and prototype rooms) and `room` its room data. */
export function exitGlyphAlpha(chapterNumber: number | undefined, room: ExitRevealRoom | undefined, step: number, meanSquare: number) {
  if (!room || !exitRevealChapter(chapterNumber)) return 1;
  let reveal = pageReveals.get(room);
  if (!reveal) pageReveals.set(room, reveal = new ExitReveal(exitRevealMeasured(room)));
  return reveal.observe(step, meanSquare);
}
