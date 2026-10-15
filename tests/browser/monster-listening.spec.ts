import { test, expect } from '@playwright/test';
import type { MonsterBodySnapshot } from '../../src/world/encounter';

for (const touch of [false, true]) test.describe(touch ? 'touch listening turn' : 'desktop listening turn', () => {
  if (touch) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('ordinary clap exposes a stable turn, pause preserves its anchor, restart clears it', async ({ page }, info) => {
    test.setTimeout(60000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    const activate = async (selector: string) => { if (touch) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      active: boolean; inFlight: boolean; failure?: string; run: number; catches: number;
      player: { step: number }; monster: MonsterBodySnapshot;
    } } }).roomPrototype.snapshot());
    const angle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    await page.goto('/room.html?encounter=1&backend=webgl2');
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    const initial = await state(); expect(initial.monster.state.mode).toBe('sleep');
    await activate('#clap');
    await expect.poll(async () => (await state()).monster.state.mode, { intervals: [10] }).toBe('listen');
    const heard = await state(), brain = heard.monster.listener.brain;
    expect(brain.version).toBe(2); expect(brain.listenHeading).toBe(initial.monster.state.pose.heading);
    await expect.poll(async () => (await state()).player.step, { intervals: [10] }).toBeGreaterThanOrEqual(brain.modeStep + 420);
    await activate('#pause'); await expect.poll(async () => (await state()).inFlight).toBe(false);
    const paused = await state(); expect(paused.active).toBe(false); expect(paused.monster.state.mode).toBe('listen');
    expect(paused.monster.listener.brain.listenHeading).toBe(brain.listenHeading);
    expect(Math.abs(angle(paused.monster.state.pose.heading, brain.listenHeading + brain.scanSign * 0.65))).toBeLessThan(0.02);
    await page.waitForTimeout(100); expect((await state()).monster).toEqual(paused.monster);
    await activate('#pause'); await expect.poll(async () => (await state()).active).toBe(true);
    expect((await state()).monster.listener.brain.listenHeading).toBe(brain.listenHeading);
    await page.screenshot({ path: `docs/shots/monster-listening-${touch ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(initial.run + 1);
    const reset = await state(); expect(reset.monster.state.mode).toBe('sleep'); expect(reset.catches).toBe(0);
    expect(reset.monster.listener.brain.listenHeading).toBe(initial.monster.listener.brain.listenHeading);
    expect(reset.failure).toBeUndefined(); expect(errors).toEqual([]);
    await info.attach('listening-turn', { body: JSON.stringify({ initial, heard, paused, reset, scope: 'Local WebGL2 with ordinary desktop/emulated-touch input; fake audio, no real-phone or performance acceptance.' }), contentType: 'application/json' });
  });
});
