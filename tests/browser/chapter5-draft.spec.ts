import { test, expect, type Page } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { PROGRESS_KEY } from '../../src/game/progress';
import { strings } from '../../src/ui/strings';

const cell = 5 / 64;
type Snapshot = { player: PlayerState; monster: MonsterBodySnapshot; active: boolean; inFlight: boolean; catches: number; run: number; failure?: string };
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());

for (const phone of [false, true]) test.describe(phone ? 'touch echo chapel' : 'desktop echo chapel', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('a sound at the east gap draws the guard from the choir gate and the west aisle reaches the exit', async ({ page }, info) => {
    test.setTimeout(300000);
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/nested/standing-wave/room.html?draft=5&backend=webgl2');
    await expect(page.locator('h1')).toHaveText(strings.chapter5Title);
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const cdp = await page.context().newCDPSession(page);
    const keys = { up: 'w', left: 'a', down: 's', right: 'd' } as const;
    const hold = async (action: keyof typeof keys) => {
      if (!phone) { await page.keyboard.down(keys[action]); return; }
      await page.locator(`[data-held="${action}"]`).scrollIntoViewIfNeeded();
      const b = (await page.locator(`[data-held="${action}"]`).boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    };
    const release = async (action: keyof typeof keys) => { if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.keyboard.up(keys[action]); };
    // Hold a direction until the ordinary player reaches a cell line, sampling every 20 ms.
    const walk = async (action: keyof typeof keys, reached: (p: PlayerState) => boolean, timeout = 90000) => {
      await hold(action); await expect.poll(async () => reached((await state(page)).player), { intervals: [20], timeout }).toBe(true); await release(action);
    };
    await activate('#start'); await expect.poll(async () => (await state(page)).active).toBe(true);
    const initial = await state(page);
    await activate('#clap'); const firstClap = (await state(page)).player.step;
    await expect.poll(async () => (await state(page)).player.step, { intervals: [10] }).toBeGreaterThanOrEqual(firstClap + 60 * 14);
    await activate('#clap');
    await expect.poll(async () => (await state(page)).player.step, { intervals: [10] }).toBeGreaterThanOrEqual(firstClap + 120 * 14);
    // West gap at x 58-66, moss aisle, then the choir corridor at x 64-77 (cells).
    await walk('left', (p) => p.x <= 62.5 * cell);
    await walk('up', (p) => p.y <= 92.5 * cell);
    const aisle = await state(page);
    // The guard has left its post near the gate before the crossing begins.
    expect(Math.hypot(aisle.monster.state.pose.x - initial.monster.state.pose.x, aisle.monster.state.pose.y - initial.monster.state.pose.y)).toBeGreaterThan(0.5);
    await page.screenshot({ path: `docs/shots/chapter5-chapel-aisle-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    await walk('right', (p) => p.x >= 70.5 * cell);
    await walk('up', (p) => p.y <= 46.5 * cell);
    await activate('#interact'); await expect.poll(async () => (await state(page)).player.completed).toBe(true);
    await expect.poll(async () => (await state(page)).inFlight).toBe(false);
    const completed = await state(page); expect(completed.catches).toBe(0); expect(completed.failure).toBeUndefined();
    expect(await page.evaluate(key => localStorage.getItem(key), PROGRESS_KEY)).toBeNull(); await expect(page.locator('#next-hall')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
    await info.attach('chapter-five-chapel-route', { body: JSON.stringify({ initial, aisle, completed, replay }), contentType: 'application/json' });
    await page.screenshot({ path: `docs/shots/chapter5-chapel-exit-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    await activate('#restart'); await expect.poll(async () => (await state(page)).run).toBe(initial.run + 1);
    const reset = await state(page); expect(reset.player.completed).toBe(false); expect(reset.monster.state.mode).toBe('sleep'); expect(reset.catches).toBe(0); expect(errors).toEqual([]);
  });
});
