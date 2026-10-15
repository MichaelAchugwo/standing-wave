import { test, expect } from '@playwright/test';
import { strings } from '../../src/ui/strings';

for (const nested of [false, true]) test.describe(nested ? 'nested touch offline' : 'root desktop offline', () => {
  if (nested) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('a cold offline page completes a chapter and opens every shipped room', async ({ page, context }, info) => {
    test.setTimeout(90000);
    const base = nested ? '/nested/standing-wave/' : '/', errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(base + '?backend=webgl2');
    await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
    const cached = await page.evaluate(async () => {
      const keys = (await caches.keys()).filter((key) => key.startsWith('standing-wave-offline:'));
      return Promise.all(keys.map(async (key) => ({ key, paths: (await (await caches.open(key)).keys()).map((request) => new URL(request.url).pathname) })));
    });
    expect(cached).toHaveLength(1); expect(cached[0]!.paths).toContain(base + 'build-info.json');
    await info.attach('offline-cached-release', { body: JSON.stringify(cached), contentType: 'application/json' });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await context.setOffline(true);
    await page.goto('about:blank'); await page.goto(base + 'index.html?backend=webgl2');
    await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
    const activate = async (selector: string) => { if (nested) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    await activate('#begin'); await activate('#start');
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean; player: { x: number; completed: boolean }; failure?: string } } }).roomPrototype.snapshot());
    await expect.poll(async () => (await state()).active).toBe(true);
    await activate('#clap');
    if (nested) {
      await page.locator('[data-held="right"]').scrollIntoViewIfNeeded(); const b = (await page.locator('[data-held="right"]').boundingBox())!;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    } else await page.keyboard.down('d');
    await expect.poll(async () => (await state()).player.x, { intervals: [20] }).toBeGreaterThan(6.05);
    if (nested) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.keyboard.up('d');
    await activate('#interact'); await expect(page.locator('#next-hall')).toBeVisible(); expect((await state()).player.completed).toBe(true);
    await activate('#home'); await expect(page.locator('#continue')).toHaveAttribute('href', './room.html?chapter=2&backend=webgl2');
    await page.screenshot({ path: `docs/shots/offline-${nested ? 'touch' : 'desktop'}-20261014.png`, fullPage: true });
    // Cold openings exercise assets/data of the remaining rooms, including field/audio startup.
    for (const query of ['chapter=2', 'chapter=3', 'encounter=1', 'bell=1', 'cloak=1', 'machine=1', 'handbell=1', 'draft=7', '']) {
      await page.goto(base + 'room.html?backend=webgl2&' + query); await activate('#start');
      await expect.poll(async () => (await state()).active).toBe(true); expect((await state()).failure).toBeUndefined();
      await activate('#pause');
    }
    expect(errors).toEqual([]);
  });
});

test('denied worker access does not block ordinary online play', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'serviceWorker', { get() { throw new DOMException('Denied', 'SecurityError'); } }); });
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?backend=webgl2'); await expect(page.locator('#offline-note')).toHaveText(strings.offlineUnavailable);
  await page.locator('#begin').click(); await page.locator('#start').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean } } }).roomPrototype.snapshot().active)).toBe(true);
  expect(errors).toEqual([]);
});
