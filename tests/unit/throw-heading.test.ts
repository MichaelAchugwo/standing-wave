import { describe, expect, it } from 'vitest';
import { HEADING_SETTLE_MS, MovementHeading } from '../../src/game/throw-heading';
import { normalizeMovement } from '../../src/core/commands';

const r = 1 / Math.SQRT2; // exactly what normalizeMovement issues for a diagonal
/** The movement the controls issue for held directions, as room.ts builds it. */
const move = (right: boolean, left: boolean, down: boolean, up: boolean) => normalizeMovement(Number(right) - Number(left), Number(down) - Number(up));

describe('adapter-only throw heading', () => {
  it('has no heading before movement and after a reset', () => {
    const h = new MovementHeading();
    expect(h.current(0)).toBeUndefined();
    h.update(move(false, false, false, false), 0); expect(h.current(10)).toBeUndefined();
    h.update(move(true, false, false, false), 20); expect(h.current(20)).toEqual({ x: 1, y: 0 });
    h.reset(); expect(h.current(1000)).toBeUndefined();
  });

  it('keeps a diagonal when its two keys or buttons are released in separate events', () => {
    for (const gap of [0, 16, 60, HEADING_SETTLE_MS - 1]) {
      const h = new MovementHeading();
      h.update(move(true, false, false, true), 0); // up + right held
      expect(h.current(500)).toEqual({ x: r, y: -r });
      h.update(move(true, false, false, false), 1000); // up released first: right only
      expect(h.current(1000)).toEqual({ x: r, y: -r });
      h.update(move(false, false, false, false), 1000 + gap); // right released
      expect(h.current(5000)).toEqual({ x: r, y: -r });
    }
    // Either axis may be released first.
    const h = new MovementHeading();
    h.update(move(false, true, true, false), 0); h.update(move(false, false, true, false), 30); h.update(move(false, false, false, false), 45);
    expect(h.current(2000)).toEqual({ x: -r, y: r });
  });

  it('adopts a remaining axis once it has been held long enough, while moving or after stopping', () => {
    const h = new MovementHeading();
    h.update(move(true, false, true, false), 0); h.update(move(true, false, false, false), 100);
    expect(h.current(100 + HEADING_SETTLE_MS - 1)).toEqual({ x: r, y: r });
    expect(h.current(100 + HEADING_SETTLE_MS)).toEqual({ x: 1, y: 0 });
    // Repeated control reports of the same held axis keep its start time.
    const k = new MovementHeading();
    k.update(move(true, false, true, false), 0); k.update(move(true, false, false, false), 100);
    k.update(move(true, false, false, false), 150); k.update(move(true, false, false, false), 200);
    k.update(move(false, false, false, false), 100 + HEADING_SETTLE_MS);
    expect(k.current(10000)).toEqual({ x: 1, y: 0 });
  });

  it('applies any other change of direction at once', () => {
    const h = new MovementHeading();
    h.update(move(true, false, false, false), 0); expect(h.current(0)).toEqual({ x: 1, y: 0 });
    h.update(move(false, false, true, false), 5); expect(h.current(5)).toEqual({ x: 0, y: 1 });
    h.update(move(true, false, true, false), 10); expect(h.current(10)).toEqual({ x: r, y: r });
    // Reversing one axis of a diagonal is a new direction, not a release.
    h.update(move(false, true, false, false), 15); expect(h.current(15)).toEqual({ x: -1, y: 0 });
    h.update(move(false, true, false, true), 20); h.update(move(false, false, true, false), 25);
    expect(h.current(25)).toEqual({ x: 0, y: 1 });
    // A new diagonal replaces a pending single axis.
    h.update(move(true, false, true, false), 30); h.update(move(true, false, false, false), 35);
    h.update(move(true, false, false, true), 40); h.update(move(false, false, false, false), 45);
    expect(h.current(1000)).toEqual({ x: r, y: -r });
  });
});
