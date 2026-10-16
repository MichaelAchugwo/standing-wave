import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { strings } from '../../src/ui/strings';
import { PROGRESS_KEY } from '../../src/game/progress';
import { keyboardControls, walkArrival } from './arrival-route';
import { BARS, STONES, type Leg } from './opening-routes';

for (const phone of [false, true]) test.describe(phone ? 'emulated phone opening' : 'desktop opening', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('ordinary controls complete all three opening chapters and the stone decoy', async ({ page }, testInfo) => {
  // Arrival's route now leads through two rooms (about nine simulated seconds).
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const hold = async (direction: string, sneak = true) => {
    await page.locator('.controls').scrollIntoViewIfNeeded();
    const points = [];
    const selectors = [...(sneak ? ['[data-held="sneak"]'] : []), `[data-held="${direction}"]`];
    for (const [index, selector] of selectors.entries()) {
      const bounds = (await page.locator(selector).boundingBox())!;
      expect(bounds.y).toBeGreaterThanOrEqual(0); expect(bounds.y + bounds.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      points.push({ id: index + 1, x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
  };
  const release = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.goto('/nested/standing-wave/?backend=webgl2');
  await activate('#begin');
  await expect(page.locator('h1')).toHaveText(strings.chapter1Title);
  await activate('#start');
  const state = () => page.evaluate(() => (window as typeof window & { roomPrototype: { snapshot(): {
    chapter: number; player: PlayerState; monster?: MonsterBodySnapshot; catches: number; active: boolean; failure?: string;
    inputEvents: { trusted: boolean; pointerType?: string; action: string }[];
  }; replay(): Promise<unknown> } }).roomPrototype.snapshot());
  await expect.poll(async () => (await state()).active).toBe(true);
  expect((await state()).monster).toBeUndefined();
  await activate('#clap');
  // The spawn row ends in a closed recess; the doorway is at the top of the
  // first chamber and the exit in the far room's top-right corner.
  const position = async () => (await state()).player;
  await walkArrival(phone ? { hold: (direction) => hold(direction, false), release, position } : keyboardControls(page, position));
  await activate('#interact');
  await expect(page.locator('#next-hall')).toBeVisible();
  expect((await state()).player.completed).toBe(true);
  const arrivalReplay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
  await testInfo.attach('arrival-input-recording', { body: JSON.stringify(arrivalReplay), contentType: 'application/json' });
  await expect(page.locator('#progress-note')).toHaveText(strings.progressSaved);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), PROGRESS_KEY)).toEqual({ version: 1, checkpointChapter: 2, completedChapters: [1] });
  await activate('#home');
  await expect(page).toHaveURL(/\/index\.html\?backend=webgl2$/);
  await expect(page.locator('#continue')).toBeVisible();
  await page.reload();
  await expect(page.locator('#continue')).toHaveAttribute('href', './room.html?chapter=2&backend=webgl2');
  if (phone) {
    for (const viewport of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      for (const selector of ['#continue', '#begin']) {
        await page.locator(selector).scrollIntoViewIfNeeded();
        const box = (await page.locator(selector).boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `docs/shots/continue-${viewport.width}.png`, fullPage: true });
    }
  }
  await activate('#continue');
  await expect(page.locator('h1')).toHaveText(strings.chapter2Title);
  await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
  await activate('#clap');
  await expect.poll(async () => (await state()).monster?.state.mode).not.toBe('sleep');
  await page.screenshot({ path: `docs/shots/chapter-2-bars-${phone ? 'portrait' : 'desktop'}.png` });
  // Trusted browser touch injection exercises simultaneous Sneak + movement.
  // This is emulated Chrome input, not physical Android/iPhone evidence. The
  // long lane: moss, thicket band, then (once it sleeps) a sneak through the echoing end, corridor and gallery.
  const walkLegs = async (legs: readonly Leg[]) => {
    for (const leg of legs) {
      await hold(leg.direction, leg.sneak);
      const sign = leg.direction === 'up' || leg.direction === 'left' ? -1 : 1;
      await expect.poll(async () => sign * (await state()).player[leg.axis], { timeout: 30000, intervals: [20] }).toBeGreaterThan(sign * leg.past);
      await release();
    }
  };
  await walkLegs(BARS.toCorridor);
  await expect.poll(async () => (await state()).monster?.state.mode, { timeout: 30000 }).toBe('sleep');
  await walkLegs(BARS.toExit);
  const atExit = (await state()).player;
  expect(Math.hypot(atExit.x - BARS.exit.x, atExit.y - BARS.exit.y)).toBeLessThanOrEqual(BARS.exit.radius);
  await activate('#interact');
  await expect.poll(async () => (await state()).player.completed).toBe(true);
  const completed = await state(); expect(completed.catches).toBe(0); expect(completed.failure).toBeUndefined();
  expect(completed.inputEvents.some((e) => e.trusted && e.pointerType === 'touch' && e.action === 'sneak')).toBe(true);
  await expect(page.locator('#next-hall')).toBeVisible();
  await activate('#next-hall'); await expect(page.locator('h1')).toHaveText(strings.chapter3Title);
  await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
  await walkLegs(STONES.toMouth);
  // The drag uses the actual visible Throw control and its documented gesture;
  // it never sets the stone, monster belief, completion or source state.
  const throwing = (await state()).player, button = (await page.locator('#throw').boundingBox())!;
  const origin = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 3, ...origin }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 3, x: origin.x + (STONES.aim.x - throwing.x) * 35, y: origin.y + (STONES.aim.y - throwing.y) * 35 }] });
  await release();
  await expect.poll(async () => (await state()).player.impacts).toBe(1);
  // Into the hall above the bed: north of the corridor's top row, east of its west wall.
  const landed = (await state()).player.stone!;
  await testInfo.attach('chapter-3-throw', { body: JSON.stringify({ throwing, landed, creature: (await state()).monster?.state }), contentType: 'application/json' });
  expect(landed.x).toBeGreaterThan(5.0); expect(landed.y).toBeLessThan(3.9);
  // Wait in the tunnel mouth until it has gone up into the hall, off the corridor.
  await expect.poll(async () => (await state()).monster!.state.pose.y, { timeout: 30000, intervals: [20] }).toBeLessThan(STONES.hall);
  await page.screenshot({ path: `docs/shots/chapter-3-decoy-${phone ? 'portrait' : 'desktop'}.png` });
  await walkLegs(STONES.toExit);
  const atStonesExit = (await state()).player;
  expect(Math.hypot(atStonesExit.x - STONES.exit.x, atStonesExit.y - STONES.exit.y)).toBeLessThanOrEqual(STONES.exit.radius);
  await activate('#interact');
  await expect.poll(async () => (await state()).player.completed).toBe(true);
  const decoyDone = await state(); expect(decoyDone.catches).toBe(0); expect(decoyDone.failure).toBeUndefined();
  expect(decoyDone.player.impacts).toBe(1);
  await expect(page.locator('#status')).toHaveText(strings.openingEnd);
  await expect(page.locator('#next-hall')).toBeHidden();
  await activate('#restart'); await expect.poll(async () => (await state()).active).toBe(true);
  expect((await state()).player.completed).toBe(false); expect((await state()).chapter).toBe(3);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), PROGRESS_KEY)).toEqual({ version: 1, checkpointChapter: 4, completedChapters: [1, 2, 3] });
  expect(errors).toEqual([]);
  await testInfo.attach('campaign-environment', { body: JSON.stringify({ chapters: [1, 2, 3], backend: 'WebGL2', input: phone ? 'trusted emulated Chrome touch only' : 'keyboard and trusted emulated Chrome touch', audioOutput: testInfo.config.metadata.audioOutput }), contentType: 'application/json' });
  if (phone) {
    await page.setViewportSize({ width: 844, height: 390 });
    if (!(await state()).active) await page.locator('#pause').tap();
    await page.locator('#clap').tap();
    await expect.poll(async () => (await state()).monster?.state.mode).not.toBe('sleep');
    const stage = (await page.locator('#stage').boundingBox())!;
    expect(stage.y).toBeGreaterThanOrEqual(0); expect(stage.y + stage.height).toBeLessThanOrEqual(390);
    for (const selector of ['[data-held="up"]', '[data-held="down"]', '#clap', '#throw', '#interact', '#pause', '#restart']) {
      const box = (await page.locator(selector).boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844); expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'docs/shots/chapter-3-decoy-landscape.png' });
  }
  await cdp.detach();
});

});
