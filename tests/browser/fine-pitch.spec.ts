import { test, expect } from '@playwright/test';

for (const touch of [false, true]) test.describe(touch ? 'touch tuning' : 'desktop tuning', () => {
  if (touch) test.use({ viewport: { width: 390, height: 699 }, isMobile: true, hasTouch: true });
  test('fine adjustment keeps a held hum active and reverses exactly', async ({ page }, info) => {
    await page.goto('/nested/standing-wave/room.html?backend=webgl2');
    const click = async (selector: string) => { if (touch) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      player: { hum: boolean; pitch: number }; inputEvents: { action: string; type: string; trusted: boolean }[]; failure?: string;
    } } }).roomPrototype.snapshot());
    await click('#start');
    await expect(page.locator('#status')).toContainText('Room running');
    const cdp = await page.context().newCDPSession(page);
    if (touch) {
      const hum = (await page.locator('[data-held="hum"]').boundingBox())!, sharper = (await page.locator('#pitch-sharper').boundingBox())!;
      const held = { id: 1, x: hum.x + hum.width / 2, y: hum.y + hum.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [held] });
      await expect.poll(async () => (await state()).player.hum).toBe(true);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [held, { id: 2, x: sharper.x + sharper.width / 2, y: sharper.y + sharper.height / 2 }] });
    } else { await page.keyboard.down('h'); await click('#pitch-sharper'); }
    await expect.poll(async () => (await state()).player).toMatchObject({ hum: true, pitch: 0.351 });
    const tuned = await state();
    expect(tuned.inputEvents.some((e) => e.action === 'pitch' && ['click', 'pointerdown'].includes(e.type) && e.trusted)).toBe(true);
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.keyboard.up('h');
    await click('#pitch-deeper');
    await expect.poll(async () => (await state()).player).toMatchObject({ hum: false, pitch: 0.35 });
    expect((await state()).failure).toBeUndefined();
    await info.attach('ordinary-fine-pitch', { body: JSON.stringify(tuned), contentType: 'application/json' });
  });
});
