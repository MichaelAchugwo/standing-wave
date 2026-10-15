import { test, expect, type Page } from '@playwright/test';

type Snap = { active: boolean; player: { x: number; y: number }; camera: { active: boolean; transform: string } };
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snap } }).roomPrototype.snapshot());
const cell = 5 / 64;

test.describe('phone camera', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('a large hall is shown at a readable scale that follows the player and keeps the stick usable', async ({ page }) => {
    test.setTimeout(180000);
    await page.goto('/room.html?draft=5&backend=webgl2');
    await page.locator('#start').tap(); await expect.poll(async () => (await state(page)).active).toBe(true);
    await expect.poll(async () => (await state(page)).camera.active).toBe(true);
    const field = page.locator('#field'), stage = (await page.locator('#stage').boundingBox())!;
    const playerOnScreen = async () => {
      const s = await state(page), box = (await field.boundingBox())!;
      // The scaled field's box is its transformed extent; map the player through it.
      return { x: box.x + s.player.x / (256 * cell) * box.width, y: box.y + s.player.y / (224 * cell) * box.height, scale: box.width / stage.width };
    };
    const first = await playerOnScreen();
    expect(first.scale).toBeGreaterThan(1.6);
    for (const p of [first]) { expect(p.x).toBeGreaterThan(stage.x); expect(p.x).toBeLessThan(stage.x + stage.width); expect(p.y).toBeGreaterThan(stage.y); expect(p.y).toBeLessThan(stage.y + stage.height); }
    // Steer left with the touch stick; the view follows and the player stays on screen.
    const cdp = await page.context().newCDPSession(page), o = { x: stage.x + stage.width * 0.5, y: stage.y + stage.height * 0.5 };
    const before = (await state(page)).camera.transform;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...o }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: o.x - 64, y: o.y }] });
    await expect.poll(async () => (await state(page)).player.x, { timeout: 60000 }).toBeLessThan(80 * cell);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 1, x: o.x - 64, y: o.y }] });
    const after = await playerOnScreen();
    expect((await state(page)).camera.transform).not.toBe(before);
    expect(after.x).toBeGreaterThan(stage.x); expect(after.x).toBeLessThan(stage.x + stage.width);
    await page.screenshot({ path: 'docs/shots/phone-camera-chapel-20261015.png' });
  });
});

test('desktop keeps the whole level without a camera transform', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/room.html?draft=5&backend=webgl2');
  await page.locator('#start').click(); await expect.poll(async () => (await state(page)).active).toBe(true);
  expect((await state(page)).camera.active).toBe(false);
  expect(await page.locator('#field').evaluate((e) => (e as HTMLElement).style.transform)).toBe('');
});
