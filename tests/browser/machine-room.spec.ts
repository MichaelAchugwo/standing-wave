import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import { strings } from '../../src/ui/strings';

for (const phone of [false, true]) test.describe(phone ? 'touch pump hall' : 'desktop pump hall', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('enters through the visible link, wraps, crosses the shared hall and restarts coherently', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    await page.goto('/nested/standing-wave/room.html?backend=webgl2');
    const link = page.getByRole('link', { name: 'Try the pump hall', exact: true }); if (phone) await link.tap(); else await link.click();
    await expect(page.locator('h1')).toHaveText(strings.machineTitle); await page.locator('#backend').selectOption('webgl2');
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      player: PlayerState; active: boolean; inFlight: boolean; catches: number; measuredClassPeaks: number[]; failure?: string;
      monster: { state: { step: number } }; inputEvents: { action: string; trusted: boolean; pointerType?: string }[];
    } } }).roomPrototype.snapshot());
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    if (phone) await activate('#interact'); else await page.keyboard.press('e');
    await expect.poll(async () => (await state()).player.cloak?.used).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    if (phone) {
      await page.locator('[data-held="right"]').scrollIntoViewIfNeeded(); const b = (await page.locator('[data-held="right"]').boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    } else await page.keyboard.down('d');
    await expect.poll(async () => (await state()).player.x, { intervals: [20], timeout: 45000 }).toBeGreaterThan(8.45);
    if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.keyboard.up('d');
    expect(Math.hypot((await state()).player.x - 8.7, (await state()).player.y - 5.625)).toBeLessThan(0.45);
    if (phone) await activate('#interact'); else await page.keyboard.press('e');
    await expect.poll(async () => (await state()).player.completed).toBe(true);
    await expect.poll(async () => (await state()).inFlight).toBe(false);
    const completed = await state(); expect(completed.catches).toBe(0); expect(completed.failure).toBeUndefined();
    expect(completed.measuredClassPeaks[0]).toBeGreaterThan(0); expect(completed.measuredClassPeaks[2]).toBeGreaterThan(0);
    if (phone) expect(completed.inputEvents.some((e) => e.action === 'right' && e.trusted && e.pointerType === 'touch')).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `docs/shots/machine-${phone ? 'touch' : 'desktop'}-20261014.png`, fullPage: true });
    await info.attach('pump-route-state', { body: JSON.stringify(completed), contentType: 'application/json' });
    await activate('#restart'); await expect.poll(async () => (await state()).active).toBe(true);
    const reset = await state(); expect(reset.player.x).toBe(1.5); expect(reset.player.cloak?.used).toBe(false); expect(reset.player.carrying).toBe(false);
    expect(reset.monster.state.step).toBe(reset.player.step); expect(errors).toEqual([]);
  });
});
