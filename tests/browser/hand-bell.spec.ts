import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { HandBellState } from '../../src/game/hand-bell';
import { strings } from '../../src/ui/strings';

for (const phone of [false, true]) test.describe(phone ? 'touch hand bell' : 'desktop hand bell', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('ordinary cancellation, placement, collision, pause and restart preserve item ownership', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    await page.goto('/nested/standing-wave/room.html?backend=webgl2');
    const link = page.getByRole('link', { name: 'Try the hand bell', exact: true }); if (phone) await link.tap(); else await link.click();
    await expect(page.locator('h1')).toHaveText(strings.handBellTitle); await page.locator('#backend').selectOption('webgl2');
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      bell: HandBellState; player: PlayerState; active: boolean; inFlight: boolean; failure?: string; measuredClassPeaks: number[];
      inputEvents: { action: string; trusted: boolean; pointerType?: string }[];
    } } }).roomPrototype.snapshot());
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const touch = async (selector: string) => {
      await page.locator(selector).scrollIntoViewIfNeeded(); const b = (await page.locator(selector).boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    };
    if (phone) await touch('#throw'); else await page.keyboard.down('q');
    await expect.poll(async () => (await state()).bell.held).toBe(true);
    if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    else {
      await page.keyboard.press('p'); await expect.poll(async () => (await state()).active).toBe(false);
      await page.keyboard.up('q'); await expect.poll(async () => (await state()).inFlight).toBe(false);
      await page.keyboard.press('p'); await expect.poll(async () => (await state()).active).toBe(true);
    }
    await expect.poll(async () => (await state()).bell.held).toBe(false); expect((await state()).bell.placed).toBeNull();
    if (phone) { await touch('#throw'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else await page.keyboard.press('q');
    await expect.poll(async () => (await state()).bell.placed).not.toBeNull();
    await expect(page.locator('#inventory')).toHaveText(strings.handBellPlaced); await expect(page.locator('#throw')).toBeDisabled();
    expect((await state()).player.carrying).toBe(false); await expect.poll(async () => (await state()).measuredClassPeaks[0]).toBeGreaterThan(0);
    const placed = (await state()).bell.placed!, startStep = (await state()).player.step;
    if (phone) await touch('[data-held="right"]'); else await page.keyboard.down('d');
    await expect.poll(async () => (await state()).player.step).toBeGreaterThan(startStep + 420);
    if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.keyboard.up('d');
    // The placed bell is solid. Walking into it either stops the player west of it or,
    // when the push meets it near an edge, the doorway assist (which steers round any
    // static obstacle within 0.24 m, never through one) slides the player round it.
    // Either way the player's body ends clear of the bell's cells (rows y-2..y+1).
    const end = (await state()).player, size = 5 / 64, top = (placed.y - 2) * size, bottom = (placed.y + 2) * size;
    expect(end.x < (placed.x - 5) * size || end.y + 0.18 <= top + 1e-9 || end.y - 0.18 >= bottom - 1e-9).toBe(true);
    await activate('#pause'); await expect.poll(async () => (await state()).inFlight).toBe(false);
    const paused = await state(); await page.waitForTimeout(200); expect((await state()).player.step).toBe(paused.player.step); expect((await state()).bell).toEqual(paused.bell);
    if (phone) expect(paused.inputEvents.some((e) => e.action === 'throw-release' && e.trusted && e.pointerType === 'touch')).toBe(true);
    expect(paused.failure).toBeUndefined();
    await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `docs/shots/hand-bell-${phone ? 'touch' : 'desktop'}-20261014.png`, fullPage: true });
    await info.attach('placed-bell', { body: JSON.stringify(paused), contentType: 'application/json' });
    await activate('#restart'); await expect.poll(async () => (await state()).active).toBe(true);
    expect((await state()).bell).toEqual({ version: 1, held: false, placed: null }); await expect(page.locator('#throw')).toBeEnabled();
    expect(errors).toEqual([]);
  });
});
