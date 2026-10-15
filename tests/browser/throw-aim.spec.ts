import { test, expect, type Page } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';

type Snapshot = { player: PlayerState; active: boolean; run: number; failure?: string; inputEvents: { action: string; trusted: boolean; pointerType?: string }[] };
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());
const spawn = { x: 1.5, y: 2.5 };

async function landed(page: Page) {
  await expect.poll(async () => (await state(page)).player.impacts).toBe(1);
  const s = await state(page); expect(s.player.stone).not.toBeNull(); expect(s.player.stone!.remaining).toBe(0);
  return s.player.stone!;
}

test.describe('desktop keyboard throw aim', () => {
  test('a keyboard-only throw follows the last movement; a fresh cursor aim still wins', async ({ page }, info) => {
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/room.html'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').click();
    await expect.poll(async () => (await state(page)).active).toBe(true);
    await page.keyboard.down('s'); await expect.poll(async () => (await state(page)).player.y, { intervals: [10] }).toBeGreaterThan(spawn.y + 0.2); await page.keyboard.up('s');
    await expect.poll(async () => (await state(page)).player.moveY).toBe(0);
    const from = (await state(page)).player;
    await page.keyboard.press('q');
    const down = await landed(page);
    // Previously this landed 2 m to +x of the spawn. Now it follows the heading (down).
    expect(down.y - from.y).toBeGreaterThan(1); expect(Math.abs(down.x - from.x)).toBeLessThan(0.05);
    await page.locator('#restart').click(); await expect.poll(async () => (await state(page)).run).toBe(2);
    const stage = (await page.locator('#stage').boundingBox())!, target = { x: 3.5, y: 1.2 };
    await page.mouse.move(stage.x + target.x / 7.5 * stage.width, stage.y + target.y / 5 * stage.height);
    await page.keyboard.press('q');
    const cursor = await landed(page);
    expect(Math.hypot(cursor.x - target.x, cursor.y - target.y)).toBeLessThan(0.1);
    expect((await state(page)).failure).toBeUndefined(); expect(errors).toEqual([]);
    await info.attach('keyboard-throw-aim', { body: JSON.stringify({ from, down, target, cursor }), contentType: 'application/json' });
  });
});

test.describe('touch throw aim', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('a tap on Throw follows the last movement; a drag still aims as before', async ({ page }, info) => {
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/room.html'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').tap();
    await expect.poll(async () => (await state(page)).active).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const centre = async (selector: string) => { await page.locator(selector).scrollIntoViewIfNeeded(); const b = (await page.locator(selector).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const up = await centre('[data-held="up"]');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...up }] });
    await expect.poll(async () => (await state(page)).player.y, { intervals: [10] }).toBeLessThan(spawn.y - 0.2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await state(page)).player.moveY).toBe(0);
    const from = (await state(page)).player, button = await centre('#throw');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 2, ...button }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const tapped = await landed(page);
    // Previously a tap always threw 2 m to +x. Now it follows the heading (up).
    expect(from.y - tapped.y).toBeGreaterThan(1); expect(Math.abs(tapped.x - from.x)).toBeLessThan(0.05);
    expect((await state(page)).inputEvents.some((e) => e.action === 'throw-release' && e.trusted && e.pointerType === 'touch')).toBe(true);
    await page.locator('#restart').tap(); await expect.poll(async () => (await state(page)).run).toBe(2);
    const start = (await state(page)).player, origin = await centre('#throw');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 3, ...origin }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 3, x: origin.x + 70, y: origin.y + 35 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const dragged = await landed(page);
    expect(Math.hypot(dragged.x - (start.x + 2), dragged.y - (start.y + 1))).toBeLessThan(0.05);
    expect((await state(page)).failure).toBeUndefined(); expect(errors).toEqual([]);
    await info.attach('touch-throw-aim', { body: JSON.stringify({ from, tapped, start, dragged }), contentType: 'application/json' });
    await cdp.detach();
  });
});
