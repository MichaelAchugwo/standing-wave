import { test, expect } from '@playwright/test';
import { tunePitch } from './pitch-control';
import { strings } from '../../src/ui/strings';
import { PROGRESS_KEY } from '../../src/game/progress';
import type { PlayerState } from '../../src/game/player';
import type { MonsterBodySnapshot } from '../../src/world/encounter';

for (const phone of [false, true]) test.describe(phone ? 'touch folded passage' : 'desktop folded passage', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('clap stays local, deep hum wakes the listener, and ordinary controls reach the exit', async ({ page }, info) => {
    test.setTimeout(180000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/nested/standing-wave/room.html?draft=4&backend=webgl2');
    await expect(page.locator('h1')).toHaveText(strings.chapter4Title);
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const cdp = await page.context().newCDPSession(page);
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      player: PlayerState; monster: MonsterBodySnapshot; active: boolean; inFlight: boolean; catches: number; run: number; failure?: string;
    } } }).roomPrototype.snapshot());
    const keys = { up: 'w', down: 's', left: 'a', right: 'd', hum: 'h' };
    const hold = async (action: keyof typeof keys) => {
      if (!phone) { if (action !== 'hum') await page.keyboard.down('Shift'); await page.keyboard.down(keys[action]); return; }
      const control = page.locator(`[data-held="${action}"]`); await control.scrollIntoViewIfNeeded(); const b = (await control.boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
      const touches = [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }];
      if (action !== 'hum') { const s = (await page.locator('[data-held="sneak"]').boundingBox())!; touches.push({ id: 2, x: s.x + s.width / 2, y: s.y + s.height / 2 }); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches });
    };
    const release = async (action: keyof typeof keys) => {
      if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else { await page.keyboard.up(keys[action]); if (action !== 'hum') await page.keyboard.up('Shift'); }
    };
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    const first = await state(); await activate('#clap');
    await expect.poll(async () => (await state()).player.step).toBeGreaterThan(first.player.step + 180 * 14);
    const clap = await state(); expect(clap.monster.listener.brain.lastHeard).toBe(0); expect(clap.monster.state.mode).toBe('sleep');
    expect(clap.monster.state.pose).toEqual(first.monster.state.pose);
    await info.attach('ordinary-clap-control', { body: JSON.stringify(clap), contentType: 'application/json' });
    await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(first.run + 1);
    await tunePitch(page, 0, phone); const began = (await state()).player.step;
    await hold('hum'); await expect.poll(async () => (await state()).monster.listener.brain.lastHeard).toBeGreaterThan(0);
    await expect.poll(async () => (await state()).player.step).toBeGreaterThan(began + 120 * 14); await release('hum');
    const response = await state(); expect(response.monster.state.mode).not.toBe('sleep');
    await page.screenshot({ path: `docs/shots/chapter4-response-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    const go = async (action: 'up' | 'down' | 'left' | 'right', axis: 'x' | 'y', cells: number) => {
      const target = cells * 5 / 64; await hold(action);
      await expect.poll(async () => (await state()).player[axis], { intervals: [10], timeout: 45000 })[action === 'up' || action === 'left' ? 'toBeLessThanOrEqual' : 'toBeGreaterThanOrEqual'](target);
      await release(action);
    };
    await go('right', 'x', 27); await go('up', 'y', 41); await go('right', 'x', 101); await go('up', 'y', 23);
    await go('right', 'x', 112); await go('up', 'y', 14.5);
    // Wait clear of the return path. If movement stops against a body, back
    // away and take the other side, using only the player's own progress.
    await expect.poll(async () => (await state()).monster.state.mode, { timeout: 30000 }).toBe('sleep');
    let crossed = false;
    const detours: { x: number; y: number; step: number }[] = [];
    for (let attempt = 0; attempt < 4 && !crossed; attempt++) {
      let previous = (await state()).player; await hold('right');
      for (let observation = 0; observation < 30; observation++) {
        await expect.poll(async () => (await state()).player.step, { intervals: [10] }).toBeGreaterThanOrEqual(previous.step + 28 * 14);
        const current = (await state()).player;
        if (current.x >= 136 * 5 / 64) { crossed = true; break; }
        if (current.x - previous.x < 0.02) { detours.push({ x: current.x, y: current.y, step: current.step }); break; }
        previous = current;
      }
      await release('right');
      if (!crossed && attempt < 3) {
        const p = (await state()).player, lower = p.y > 23 * 5 / 64;
        await go('left', 'x', Math.max(112, (p.x - 0.22) * 64 / 5));
        await go(lower ? 'up' : 'down', 'y', lower ? 14.5 : 31.5);
      }
    }
    await info.attach('ordinary-body-detours', { body: JSON.stringify(detours), contentType: 'application/json' });
    expect(crossed).toBe(true);
    const lower = (await state()).player.y > 29 * 5 / 64;
    await go(lower ? 'up' : 'down', 'y', 29);
    await activate('#interact'); await expect.poll(async () => (await state()).player.completed).toBe(true);
    await expect.poll(async () => (await state()).inFlight).toBe(false);
    const completed = await state(); expect(completed.catches).toBe(0); expect(completed.failure).toBeUndefined(); expect(errors).toEqual([]);
    expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBeNull(); await expect(page.locator('#next-hall')).toBeHidden();
    const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
    await info.attach('chapter-four-ordinary-route', { body: JSON.stringify({ completed, replay }), contentType: 'application/json' });
    await page.screenshot({ path: `docs/shots/chapter4-exit-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(completed.run + 1);
    const restarted = await state(); expect(restarted.player.completed).toBe(false); expect(restarted.monster.state.mode).toBe('sleep');
  });
});
