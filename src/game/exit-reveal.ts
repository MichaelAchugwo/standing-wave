import { ACOUSTICS } from '../acoustics/config';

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
/** Glyph alpha for the page's room: `room` is the loaded chapter's room data, or
 * undefined for prototype rooms, which keep their exit always visible. */
export function exitGlyphAlpha(room: ExitRevealRoom | undefined, step: number, meanSquare: number) {
  if (!room) return 1;
  let reveal = pageReveals.get(room);
  if (!reveal) pageReveals.set(room, reveal = new ExitReveal(exitRevealMeasured(room)));
  return reveal.observe(step, meanSquare);
}
