import { expect, type CDPSession, type Page } from '@playwright/test';

export type Direction = 'up' | 'down' | 'left' | 'right';

/** Arrival's ordinary route (tools/gameplay/arrival-route.ts records the same
 * legs for the CPU solution): hold one direction until the body passes a point
 * just short of the wall that stops it, so a late release only presses against
 * stone. Positions are metres; the exit is the centre of cell (81, 13). */
export const ARRIVAL = Object.freeze({
  exit: { x: 81.5 * 0.078125, y: 13.5 * 0.078125, radius: 0.45 },
  legs: [
    { direction: 'up', axis: 'y', past: 0.95 }, // north wall of the first chamber stops at 0.883
    { direction: 'right', axis: 'x', past: 4.95 }, // through the top doorway to the partition (5.054)
    { direction: 'down', axis: 'y', past: 4.05 }, // down the far room to its south wall (4.117)
    { direction: 'right', axis: 'x', past: 6.55 }, // under the partition to the east wall (6.617)
    { direction: 'up', axis: 'y', past: 1.3 }, // up the east wall; the corner (0.883) is within reach
  ] as readonly { direction: Direction; axis: 'x' | 'y'; past: number }[],
});

interface Controls { hold(direction: Direction): Promise<unknown>; release(direction: Direction): Promise<unknown>; position(): Promise<{ x: number; y: number }> }

/** Walk the legs with ordinary held controls, then require the exit in reach. */
export async function walkArrival(controls: Controls) {
  for (const leg of ARRIVAL.legs) {
    await controls.hold(leg.direction);
    const sign = leg.direction === 'up' || leg.direction === 'left' ? -1 : 1;
    await expect.poll(async () => sign * (await controls.position())[leg.axis], { intervals: [20] }).toBeGreaterThan(sign * leg.past);
    await controls.release(leg.direction);
  }
  const at = await controls.position();
  expect(Math.hypot(at.x - ARRIVAL.exit.x, at.y - ARRIVAL.exit.y)).toBeLessThanOrEqual(ARRIVAL.exit.radius);
}

const keys = { up: 'w', down: 's', left: 'a', right: 'd' } as const;
/** Desktop keyboard controls for walkArrival. */
export const keyboardControls = (page: Page, position: Controls['position']): Controls => ({
  hold: (direction) => page.keyboard.down(keys[direction]), release: (direction) => page.keyboard.up(keys[direction]), position,
});
/** Trusted emulated touch on the visible movement buttons for walkArrival. */
export const touchControls = (page: Page, cdp: CDPSession, position: Controls['position']): Controls => ({
  hold: async (direction) => {
    const button = page.locator(`[data-held="${direction}"]`); await button.scrollIntoViewIfNeeded();
    const b = (await button.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0); expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  },
  release: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }), position,
});
