import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { GlassSnapshot } from '../../src/world/glass';

for (const phone of [false, true]) test.describe(phone ? 'touch glass room' : 'desktop glass room', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('ordinary hum opens a physical window, movement crosses and restart restores it', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    await page.goto('/nested/standing-wave/room.html?backend=webgl2');
    const snapshot = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      player: PlayerState; glass: GlassSnapshot; active: boolean; inFlight: boolean; run: number; failure?: string;
      audio: { stats?: { nonzero: number } }; inputEvents: { action: string; trusted: boolean; pointerType?: string }[];
    } } }).roomPrototype.snapshot());
    const pixel = () => page.locator('#surfaces').evaluate((canvas) => [...(canvas as HTMLCanvasElement).getContext('2d')!.getImageData(543, 184, 1, 1).data]);
    const intactPixel = await pixel();
    const cdp = await page.context().newCDPSession(page);
    const hold = async (actions: string[]) => {
      if (!phone) { for (const action of actions) await page.keyboard.down(({ up: 'w', right: 'd', hum: 'h', sneak: 'Shift' } as Record<string, string>)[action]!); return; }
      await page.locator('.controls').scrollIntoViewIfNeeded();
      const points = [];
      for (const [i, action] of actions.entries()) {
        const b = (await page.locator(`[data-held="${action}"]`).boundingBox())!;
        points.push({ id: i + 1, x: b.x + b.width / 2, y: b.y + b.height / 2 });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
    };
    const release = async () => {
      if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else { await page.keyboard.up('w'); await page.keyboard.up('d'); await page.keyboard.up('h'); await page.keyboard.up('Shift'); }
    };
    await activate('#start'); await expect.poll(async () => (await snapshot()).active).toBe(true);
    // Approach quietly: ordinary metal footsteps can themselves break glass.
    // The matched CPU quiet/no-hum route remains blocked over the same duration.
    await hold(['sneak', 'up']); await expect.poll(async () => (await snapshot()).player.y, { intervals: [10] }).toBeLessThanOrEqual(1.45); await release();
    await hold(['sneak', 'right']); await expect.poll(async () => (await snapshot()).player.x, { intervals: [10] }).toBeGreaterThan(3.94); await release();
    const blocked = await snapshot(); expect(blocked.glass.panes[0]!.brokenAt).toBeNull(); expect(blocked.player.x).toBeLessThan(4.14);
    // Trusted range taps/clicks; compensate for the browser's thumb inset using
    // only the visible control value. No game-state or physics writes.
    await page.locator('#pitch').scrollIntoViewIfNeeded();
    const bounds = (await page.locator('#pitch').boundingBox())!;
    let x = bounds.x + 8 + (bounds.width - 16) * 0.6;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (phone) await page.touchscreen.tap(x, bounds.y + bounds.height / 2);
      else await page.mouse.click(x, bounds.y + bounds.height / 2);
      const value = Number(await page.locator('#pitch').inputValue());
      if (value === 0.6) break;
      x += (0.6 - value) * (bounds.width - 16);
    }
    await expect(page.locator('#pitch')).toHaveValue('0.6');
    if (!phone) await page.locator('#pitch').blur();
    await hold(['sneak', 'right', 'hum']);
    await expect.poll(async () => (await snapshot()).glass.panes[0]!.brokenAt, { intervals: [20], timeout: 20000 }).not.toBeNull();
    await expect.poll(async () => (await snapshot()).player.x, { intervals: [20] }).toBeGreaterThan(4.7);
    await release(); await activate('#pause'); await expect.poll(async () => (await snapshot()).inFlight).toBe(false);
    const opened = await snapshot(); expect(opened.failure).toBeUndefined(); expect(opened.audio.stats?.nonzero ?? 0).toBeGreaterThan(0);
    expect(await pixel()).not.toEqual(intactPixel);
    await page.locator('#stage').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `docs/shots/glass-open-${phone ? 'touch' : 'desktop'}-20261014.png`, fullPage: true });
    await info.attach('opened-glass-state', { body: JSON.stringify(opened), contentType: 'application/json' });
    const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
    await info.attach('ordinary-glass-inputs', { body: JSON.stringify(replay), contentType: 'application/json' });
    if (phone) expect(opened.inputEvents.some((event) => event.action === 'hum' && event.trusted && event.pointerType === 'touch')).toBe(true);
    await activate('#restart'); await expect.poll(async () => (await snapshot()).run).toBe(opened.run + 1);
    const restarted = await snapshot(); expect(restarted.glass.panes[0]!.brokenAt).toBeNull(); expect(restarted.player.x).toBe(1.5);
    expect(await pixel()).toEqual(intactPixel); expect(restarted.failure).toBeUndefined(); expect(errors).toEqual([]);
  });
  test.afterEach(async ({ page }, info) => {
    if (info.status === info.expectedStatus || page.isClosed()) return;
    try {
      const diagnostic = await page.evaluate(async () => {
        const room = (window as unknown as { roomPrototype?: { snapshot(): unknown; replay(): Promise<unknown> } }).roomPrototype;
        return room ? { state: room.snapshot(), replay: await room.replay() } : null;
      });
      await info.attach('failed-ordinary-inputs-and-state', { body: JSON.stringify(diagnostic), contentType: 'application/json' });
    } catch { /* Preserve the original browser failure if its page is gone. */ }
  });
});
