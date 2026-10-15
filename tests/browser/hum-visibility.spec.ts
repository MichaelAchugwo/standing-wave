import { test, expect } from '@playwright/test';

for (const phone of [false, true]) test.describe(phone ? 'touch hum visibility' : 'desktop hum visibility', () => {
  test.use({ viewport: phone ? { width: 390, height: 844 } : { width: 960, height: 720 }, hasTouch: phone });
  test('ordinary hum stays visible and ends without changing movement', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/nested/standing-wave/room.html?backend=webgl2');
    await page.locator('#start').click(); await expect(page.locator('#status')).toContainText('Room running');
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { player: { step: number; x: number; y: number; hum: boolean }; failure?: string } } }).roomPrototype.snapshot());
    const before = await state();
    const cdp = await page.context().newCDPSession(page);
    if (phone) {
      await page.locator('[data-held="hum"]').scrollIntoViewIfNeeded();
      const box = (await page.locator('[data-held="hum"]').boundingBox())!;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    } else await page.keyboard.down('h');
    await expect.poll(async () => (await state()).player.hum).toBe(true);
    await expect.poll(async () => (await state()).player.step, { timeout: 30000 }).toBeGreaterThan(before.player.step + 100 * 14);
    const held = await state(); expect(held.player.x).toBe(before.player.x); expect(held.player.y).toBe(before.player.y);
    await page.screenshot({ path: `docs/shots/hum-exposure-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.keyboard.up('h');
    await expect.poll(async () => (await state()).player.hum).toBe(false);
    expect((await state()).failure).toBeUndefined(); expect(errors).toEqual([]);
    await info.attach('ordinary-hum', { body: JSON.stringify({ before, held, released: await state(), scope: 'Local SwiftShader, fake audio, ordinary input and visual review capture; not physical-phone, human listening or timing acceptance.' }), contentType: 'application/json' });
  });
});
