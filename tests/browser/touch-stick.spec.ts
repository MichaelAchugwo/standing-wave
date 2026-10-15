import { test, expect, type Page } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';

type Snapshot = { player: PlayerState; active: boolean; inFlight: boolean; inputEvents: { type: string; trusted: boolean; pointerType?: string; action: string }[] };
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test('one thumb on the play area steers, chooses quiet, walking or running, and leaves other fingers free', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/room.html?backend=webgl2');
  await page.locator('#start').tap(); await expect.poll(async () => (await state(page)).active).toBe(true);
  const cdp = await page.context().newCDPSession(page);
  const stage = (await page.locator('#stage').boundingBox())!;
  const origin = { x: stage.x + stage.width * 0.35, y: stage.y + stage.height * 0.55 };
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: { id: number; x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const thumb = (dx: number, dy: number) => ({ id: 1, x: origin.x + dx, y: origin.y + dy });
  const scrollBefore = await page.evaluate(() => scrollY);
  const startX = (await state(page)).player.x;

  await touch('touchStart', [thumb(0, 0)]);
  await expect(page.locator('#stage .move-stick')).toBeVisible();
  await touch('touchMove', [thumb(30, 0)]); await touch('touchMove', [thumb(64, 0)]);
  await expect.poll(async () => { const p = (await state(page)).player; return [p.moveX, p.moveY, p.sneak, p.run]; }).toEqual([1, 0, false, false]);
  await expect.poll(async () => (await state(page)).player.x, { timeout: 30000 }).toBeGreaterThan(startX + 0.2);

  // A lighter push keeps the direction but sneaks.
  await touch('touchMove', [thumb(22, 0)]);
  await expect.poll(async () => { const p = (await state(page)).player; return [p.moveX, p.sneak, p.run]; }).toEqual([1, true, false]);
  // Dragging past the rim runs, in a new direction.
  await touch('touchMove', [thumb(0, -60)]); await touch('touchMove', [thumb(0, -92)]);
  await expect.poll(async () => { const p = (await state(page)).player; return [p.moveX, p.moveY, p.sneak, p.run]; }).toEqual([0, -1, false, true]);

  // A second finger claps while the thumb keeps steering.
  const clap = (await page.locator('#clap').boundingBox())!, beforeClap = (await state(page)).inputEvents.filter((e) => e.action === 'clap').length;
  const finger = { id: 2, x: clap.x + clap.width / 2, y: clap.y + clap.height / 2 };
  // DevTools touch emulation: touchStart lists every active point; touchEnd lists the lifted points.
  await touch('touchStart', [thumb(0, -92), finger]);
  await touch('touchEnd', [finger]);
  await expect.poll(async () => (await state(page)).inputEvents.filter((e) => e.action === 'clap').length).toBeGreaterThan(beforeClap);
  expect((await state(page)).player.moveY).toBe(-1);

  // Lifting the thumb stops movement and hides the stick.
  await touch('touchEnd', [thumb(0, -92)]);
  await expect.poll(async () => { const p = (await state(page)).player; return [p.moveX, p.moveY, p.run, p.sneak]; }).toEqual([0, 0, false, false]);
  await expect(page.locator('#stage .move-stick')).toBeHidden();

  // A cancelled touch (system gesture, incoming call) also releases movement.
  await touch('touchStart', [thumb(0, 0)]); await touch('touchMove', [thumb(-70, 0)]);
  await expect.poll(async () => (await state(page)).player.moveX).toBe(-1);
  await touch('touchCancel', []);
  await expect.poll(async () => (await state(page)).player.moveX).toBe(0);

  // Pausing mid-drag releases the stick; moving the thumb while paused does nothing.
  await touch('touchStart', [thumb(0, 0)]); await touch('touchMove', [thumb(0, 70)]);
  await expect.poll(async () => (await state(page)).player.moveY).toBe(1);
  await page.locator('#pause').tap(); await expect.poll(async () => (await state(page)).active).toBe(false);
  await touch('touchMove', [thumb(70, 0)]); await touch('touchEnd', [thumb(70, 0)]);
  await page.locator('#pause').tap(); await expect.poll(async () => (await state(page)).active).toBe(true);
  await expect.poll(async () => { const p = (await state(page)).player; return [p.moveX, p.moveY]; }).toEqual([0, 0]);

  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
  const stickEvents = (await state(page)).inputEvents.filter((e) => e.action === 'move-stick');
  expect(stickEvents.length).toBeGreaterThan(0); expect(stickEvents.every((e) => e.trusted && e.pointerType === 'touch')).toBe(true);
  expect(errors).toEqual([]);
});
