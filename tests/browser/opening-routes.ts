import type { Direction } from './arrival-route';

/** Ordinary routes through chapters 2 and 3 for the browser, mirroring
 * tools/gameplay/opening-route.ts (which records the CPU solutions). Each leg
 * holds one direction until the body passes a coordinate; legs that need the
 * creature asleep or up in the bay wait for that first, the way a player
 * watches its glow. Positions are metres (cell centre = (cell + 0.5) × 0.078125). */
const m = (cell: number) => (cell + 0.5) * 0.078125;
export interface Leg { direction: Direction; axis: 'x' | 'y'; past: number; sneak: boolean }

export const BARS = Object.freeze({
  exit: { x: m(48), y: m(15), radius: 0.45 },
  /** Through the alcove's moss and the overgrown way out, then walking the thicket band. */
  toCorridor: [
    { direction: 'down', axis: 'y', past: m(46), sneak: true },
    { direction: 'left', axis: 'x', past: m(18), sneak: true },
    { direction: 'down', axis: 'y', past: m(64), sneak: true },
    { direction: 'right', axis: 'x', past: m(86), sneak: false },
  ] as readonly Leg[],
  /** Once it sleeps again: sneak through the echoing end of the band, the east corridor and the gallery. */
  toExit: [
    { direction: 'right', axis: 'x', past: m(112), sneak: true },
    { direction: 'up', axis: 'y', past: m(15.5), sneak: true },
    { direction: 'left', axis: 'x', past: m(48.5), sneak: true },
  ] as readonly Leg[],
});

export const STONES = Object.freeze({
  exit: { x: m(109), y: m(55), radius: 0.45 },
  /** Thrown from the spawn toward the bay through the diagonal opening. */
  aim: { x: m(68), y: m(38) },
  toPassage: [
    { direction: 'right', axis: 'x', past: m(61), sneak: true },
    { direction: 'down', axis: 'y', past: m(57), sneak: true },
  ] as readonly Leg[],
  /** The creature counts as up in the bay once its centre is north of this. */
  bay: m(46),
  /** Sneak across the iron grate under the bay, then walk past its empty bed. */
  toExit: [
    { direction: 'right', axis: 'x', past: m(86), sneak: true },
    { direction: 'right', axis: 'x', past: m(106), sneak: false },
  ] as readonly Leg[],
});
