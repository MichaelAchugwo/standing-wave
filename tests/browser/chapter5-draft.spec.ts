import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { PROGRESS_KEY } from '../../src/game/progress';
import { strings } from '../../src/ui/strings';

for (const phone of [false, true]) test.describe(phone ? 'touch echo hall' : 'desktop echo hall', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('ordinary claps send the listener aside and the diagonal crossing reaches the exit', async ({ page }, info) => {
    test.setTimeout(240000);
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/nested/standing-wave/room.html?draft=5&backend=webgl2');
    await expect(page.locator('h1')).toHaveText(strings.chapter5Title);
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      player: PlayerState; monster: MonsterBodySnapshot; active: boolean; inFlight: boolean; catches: number; run: number; failure?: string;
    } } }).roomPrototype.snapshot());
    const cdp = await page.context().newCDPSession(page);
    const hold = async (diagonal: boolean) => {
      if (!phone) { await page.keyboard.down('w'); if (diagonal) await page.keyboard.down('d'); return; }
      await page.locator('[data-held="up"]').scrollIntoViewIfNeeded();
      const points = [];
      for (const [index, action] of (diagonal ? ['up', 'right'] : ['up']).entries()) {
        const b = (await page.locator(`[data-held="${action}"]`).boundingBox())!;
        expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
        points.push({ id: index + 1, x: b.x + b.width / 2, y: b.y + b.height / 2 });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
    };
    const release = async () => { if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else { await page.keyboard.up('w'); await page.keyboard.up('d'); } };
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    const initial = await state(); await activate('#clap'); const firstClap = (await state()).player.step;
    await expect.poll(async () => (await state()).player.step, { intervals: [10] }).toBeGreaterThanOrEqual(firstClap + 60 * 14);
    await activate('#clap');
    await expect.poll(async () => (await state()).player.step, { intervals: [10] }).toBeGreaterThanOrEqual(firstClap + 90 * 14);
    await hold(true); await expect.poll(async () => (await state()).player.x, { intervals: [10], timeout: 45000 }).toBeGreaterThanOrEqual(88.5 * 5 / 64); await release();
    const crossing = await state(); expect(crossing.monster.state.pose.x).toBeGreaterThan(initial.monster.state.pose.x + 0.5);
    await page.screenshot({ path: `docs/shots/chapter5-crossing-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    await hold(false); await expect.poll(async () => (await state()).player.y, { intervals: [10], timeout: 90000 }).toBeLessThanOrEqual(40.5 * 5 / 64); await release();
    await activate('#interact'); await expect.poll(async () => (await state()).player.completed).toBe(true);
    await expect.poll(async () => (await state()).inFlight).toBe(false);
    const completed = await state(); expect(completed.catches).toBe(0); expect(completed.failure).toBeUndefined();
    expect(await page.evaluate(key => localStorage.getItem(key), PROGRESS_KEY)).toBeNull(); await expect(page.locator('#next-hall')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
    await info.attach('chapter-five-ordinary-route', { body: JSON.stringify({ initial, crossing, completed, replay }), contentType: 'application/json' });
    await page.screenshot({ path: `docs/shots/chapter5-exit-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(initial.run + 1);
    const reset = await state(); expect(reset.player.completed).toBe(false); expect(reset.monster.state.mode).toBe('sleep'); expect(reset.catches).toBe(0); expect(errors).toEqual([]);
  });
});
