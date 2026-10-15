/** Adapter-only throw heading taken from the issued movement controls. It never
 * enters a command except as the absolute aim a throw already carries.
 *
 * Letting go of a diagonal almost never releases both keys or buttons in the
 * same event: the first release briefly leaves one axis held. That remaining
 * axis replaces a diagonal heading only once it has been held for
 * HEADING_SETTLE_MS; any other change of direction applies at once. */
export const HEADING_SETTLE_MS = 120;

export interface Heading { readonly x: number; readonly y: number }

export class MovementHeading {
  private value: Heading | undefined;
  private candidate: { readonly value: Heading; readonly since: number } | undefined;

  /** Record the movement the controls just issued, at time `now` (ms). */
  update(move: { readonly x: number; readonly y: number }, now: number) {
    // A remaining axis held long enough has already become the heading.
    this.settle(now);
    const length = Math.hypot(move.x, move.y);
    if (!(length > 0) || !Number.isFinite(length)) {
      // Stopping keeps the committed heading; an unsettled axis is dropped.
      this.candidate = undefined; return;
    }
    const next = { x: move.x / length, y: move.y / length }, current = this.value;
    const partOfDiagonal = !!current && current.x !== 0 && current.y !== 0
      && ((next.x === 0 && Math.sign(next.y) === Math.sign(current.y)) || (next.y === 0 && Math.sign(next.x) === Math.sign(current.x)));
    if (partOfDiagonal) {
      // Repeated reports of the same held axis keep its original start time.
      if (!this.candidate || this.candidate.value.x !== next.x || this.candidate.value.y !== next.y) this.candidate = { value: next, since: now };
      return;
    }
    this.value = next; this.candidate = undefined;
  }

  /** The unit heading at time `now`, or undefined before any movement. */
  current(now: number): Heading | undefined { this.settle(now); return this.value; }

  /** A new run starts without a heading. */
  reset() { this.value = undefined; this.candidate = undefined; }

  private settle(now: number) {
    if (this.candidate && now - this.candidate.since >= HEADING_SETTLE_MS) { this.value = this.candidate.value; this.candidate = undefined; }
  }
}
