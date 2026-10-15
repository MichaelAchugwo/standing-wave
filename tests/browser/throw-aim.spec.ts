import { test, expect, type Page } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import room from '../../src/content/listening-room.json' with { type: 'json' };
import { ACOUSTICS } from '../../src/acoustics/config';

type Snapshot = { player: PlayerState; active: boolean; run: number; failure?: string; inputEvents: { action: string; trusted: boolean; pointerType?: string }[] };
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());
const spawn = { x: 1.5, y: 2.5 };

async function landed(page: Page) {
  await expect.poll(async () => (await state(page)).player.impacts).toBe(1);
  const s = await state(page); expect(s.player.stone).not.toBeNull(); expect(s.player.stone!.remaining).toBe(0);
  return s.player.stone!;
}
async function restarted(page: Page, run: number) {
  await expect.poll(async () => (await state(page)).run).toBe(run);
  await expect.poll(async () => (await state(page)).active).toBe(true);
  const s = await state(page); expect(s.player.x).toBe(spawn.x); expect(s.player.y).toBe(spawn.y);
  return s.player;
}
async function walk(page: Page, keys: string[], moved: (p: PlayerState) => boolean) {
  for (const key of keys) await page.keyboard.down(key);
  await expect.poll(async () => moved((await state(page)).player), { intervals: [10] }).toBe(true);
  for (const key of keys) await page.keyboard.up(key);
  await expect.poll(async () => { const p = (await state(page)).player; return p.moveX === 0 && p.moveY === 0; }).toBe(true);
  return (await state(page)).player;
}

test.describe('desktop keyboard throw aim', () => {
  test('a keyboard-only throw follows this run\'s movement, keeps a staggered diagonal, and a fresh cursor aim still wins across a restart', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/room.html'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').click();
    await expect.poll(async () => (await state(page)).active).toBe(true);
    const from = await walk(page, ['s'], (p) => p.y > spawn.y + 0.2);
    await page.keyboard.press('q');
    const down = await landed(page);
    // Previously this landed 2 m to +x of the spawn. Now it follows the heading (down).
    // Polling on a busy host can leave the player closer to the south wall.
    // Check the physical landing point instead of assuming a metre of clear floor.
    const southWall = (room.height - room.halo - 1) * ACOUSTICS.cellSize;
    expect(Math.abs(down.y - southWall)).toBeLessThan(0.01);
    expect(down.y).toBeGreaterThan(from.y);
    expect(Math.abs(down.x - from.x)).toBeLessThan(0.05);

    // A new run has not moved yet: the old default (2 m to +x) applies again.
    await page.locator('#restart').click(); const fresh = await restarted(page, 2);
    await page.keyboard.press('q');
    const unmoved = await landed(page);
    expect(Math.hypot(unmoved.x - (fresh.x + 2), unmoved.y - fresh.y)).toBeLessThan(0.05);

    // Walk down-right, then let go of the keys one after the other, as a
    // player does: the throw keeps the diagonal rather than the last axis.
    await page.locator('#restart').click(); await restarted(page, 3);
    const diagonalFrom = await walk(page, ['s', 'd'], (p) => p.x > spawn.x + 0.15 && p.y > spawn.y + 0.15);
    await page.keyboard.press('q');
    const diagonal = await landed(page);
    const dx = diagonal.x - diagonalFrom.x, dy = diagonal.y - diagonalFrom.y;
    expect(dx).toBeGreaterThan(1); expect(dy).toBeGreaterThan(1); expect(Math.abs(dx - dy)).toBeLessThan(0.05);

    // A fresh cursor aim wins over the heading.
    await page.locator('#restart').click(); await restarted(page, 4);
    const stage = (await page.locator('#stage').boundingBox())!, target = { x: 3.5, y: 1.2 };
    const over = (point: { x: number; y: number }) => ({ x: stage.x + point.x / 7.5 * stage.width, y: stage.y + point.y / 5 * stage.height });
    await page.mouse.move(over(target).x, over(target).y);
    await walk(page, ['d'], (p) => p.x > spawn.x + 0.2);
    await page.keyboard.press('q');
    const cursor = await landed(page);
    expect(Math.hypot(cursor.x - target.x, cursor.y - target.y)).toBeLessThan(0.1);

    // The cursor stays where it is across a restart that does not move it
    // (keyboard activation of Restart), even after the player walked: the
    // throw still lands at the cursor, not at an offset copied from the old run.
    const target2 = { x: 2.6, y: 3.6 };
    await page.mouse.move(over(target2).x, over(target2).y);
    const walked = await walk(page, ['w'], (p) => p.y < spawn.y - 0.25);
    expect(Math.hypot(walked.x - spawn.x, walked.y - spawn.y)).toBeGreaterThan(0.3);
    await page.locator('#restart').focus(); await page.keyboard.press('Enter'); await restarted(page, 5);
    expect(await page.locator('#stage').boundingBox()).toEqual(stage);
    await page.keyboard.press('q');
    const kept = await landed(page);
    expect(Math.hypot(kept.x - target2.x, kept.y - target2.y)).toBeLessThan(0.1);
    expect((await state(page)).failure).toBeUndefined(); expect(errors).toEqual([]);
    await info.attach('keyboard-throw-aim', { body: JSON.stringify({ from, down, fresh, unmoved, diagonalFrom, diagonal, target, cursor, walked, target2, kept }), contentType: 'application/json' });
  });
});

test.describe('touch throw aim', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('a tap on Throw follows this run\'s movement, returns to the old default after Restart, and a drag still aims as before', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/room.html'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').tap();
    await expect.poll(async () => (await state(page)).active).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const centre = async (selector: string) => { await page.locator(selector).scrollIntoViewIfNeeded(); const b = (await page.locator(selector).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const tapThrow = async (id: number) => {
      const button = await centre('#throw');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id, ...button }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const up = await centre('[data-held="up"]');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...up }] });
    await expect.poll(async () => (await state(page)).player.y, { intervals: [10] }).toBeLessThan(spawn.y - 0.2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await state(page)).player.moveY).toBe(0);
    const from = (await state(page)).player;
    await tapThrow(2);
    const tapped = await landed(page);
    // Previously a tap always threw 2 m to +x. Now it follows the heading (up).
    expect(from.y - tapped.y).toBeGreaterThan(1); expect(Math.abs(tapped.x - from.x)).toBeLessThan(0.05);
    expect((await state(page)).inputEvents.some((e) => e.action === 'throw-release' && e.trusted && e.pointerType === 'touch')).toBe(true);
    // A new run has not moved yet: a tap uses the old default again.
    await page.locator('#restart').tap(); const fresh = await restarted(page, 2);
    await tapThrow(3);
    const unmoved = await landed(page);
    expect(Math.hypot(unmoved.x - (fresh.x + 2), unmoved.y - fresh.y)).toBeLessThan(0.05);
    await page.locator('#restart').tap(); const start = await restarted(page, 3), origin = await centre('#throw');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 4, ...origin }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 4, x: origin.x + 70, y: origin.y + 35 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const dragged = await landed(page);
    expect(Math.hypot(dragged.x - (start.x + 2), dragged.y - (start.y + 1))).toBeLessThan(0.05);
    expect((await state(page)).failure).toBeUndefined(); expect(errors).toEqual([]);
    await info.attach('touch-throw-aim', { body: JSON.stringify({ from, tapped, fresh, unmoved, start, dragged }), contentType: 'application/json' });
    await cdp.detach();
  });
});
