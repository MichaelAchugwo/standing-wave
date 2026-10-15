import { tunePitch } from './pitch-control';
import type { GlassSnapshot } from '../../src/world/glass';
import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { HandBellState } from '../../src/game/hand-bell';
import type { SoundDoorSnapshot } from '../../src/world/sound-doors';
import { PROGRESS_KEY } from '../../src/game/progress';
import { strings } from '../../src/ui/strings';
import { readFileSync } from 'node:fs';

for (const phone of [false, true]) test.describe(phone ? 'touch chapter seven draft' : 'desktop chapter seven draft', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('hum opens the door, the placed bell and hum open the gallery, and ordinary controls reach the exit', async ({ page }, info) => {
    test.setTimeout(180000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/nested/standing-wave/room.html?draft=7&backend=webgl2');
    await expect(page.locator('h1')).toHaveText(strings.chapter7Title);
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const cdp = await page.context().newCDPSession(page);
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      levelId: string; player: PlayerState; bell: HandBellState; doors: SoundDoorSnapshot; glass: GlassSnapshot; active: boolean; inFlight: boolean; catches: number; run: number; failure?: string;
      inputEvents: { trusted: boolean; action: string; pointerType?: string }[];
    } } }).roomPrototype.snapshot());
    const key = { hum: 'h', down: 's', up: 'w', left: 'a', right: 'd' };
    const hold = async (action: keyof typeof key) => {
      if (!phone) { if (action === 'down' || action === 'up') await page.keyboard.down('Shift'); await page.keyboard.down(key[action]); return; }
      const button = page.locator(`[data-held="${action}"]`); await button.scrollIntoViewIfNeeded(); const b = (await button.boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
      const points = [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }];
      if (action === 'down' || action === 'up') { const sneak = (await page.locator('[data-held="sneak"]').boundingBox())!; points.push({ id: 2, x: sneak.x + sneak.width / 2, y: sneak.y + sneak.height / 2 }); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
    };
    const release = async (action: keyof typeof key) => { if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else { await page.keyboard.up(key[action]); if (action === 'down' || action === 'up') await page.keyboard.up('Shift'); } };
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    await tunePitch(page, 0.04, phone);
    await hold('hum'); await expect(page.locator('#needle').locator('..')).toBeVisible();
    await expect.poll(async () => (await state()).doors.doors[0]!.openedAt, { timeout: 25000, intervals: [20] }).not.toBeNull();
    await release('hum');
    await hold('down'); await expect.poll(async () => (await state()).player.y, { intervals: [10] }).toBeGreaterThan(2.62); await release('down');
    // The opened latch admits centres up to 2.71 m; correct a slow-poll overshoot.
    if ((await state()).player.y > 2.69) { await hold('up'); await expect.poll(async () => (await state()).player.y, { intervals: [10] }).toBeLessThan(2.67); await release('up'); }
    await hold('left'); await expect.poll(async () => (await state()).player.x, { intervals: [10] }).toBeLessThan(1.30); await release('left');
    await hold('down'); await expect.poll(async () => (await state()).player.y, { intervals: [10], timeout: 60000 }).toBeGreaterThan(5.58); await release('down');
    await hold('right'); await expect.poll(async () => (await state()).player.x, { intervals: [10], timeout: 60000 }).toBeGreaterThan(7.94); await release('right');
    expect((await state()).glass.panes[0]!.brokenAt).toBeNull();
    await tunePitch(page, 0.242, phone);
    await page.locator('#throw').scrollIntoViewIfNeeded(); const button = (await page.locator('#throw').boundingBox())!, x = button.x + button.width / 2, y = button.y + button.height / 2;
    const placement = (await state()).player, aimX = x + ((102.5 * 5 / 64) - placement.x) * 35, aimY = y + ((67.5 * 5 / 64) - placement.y) * 35;
    if (phone) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 2, x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 2, x: aimX, y: aimY }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(aimX, aimY); await page.mouse.up(); }
    await expect.poll(async () => (await state()).bell.placed).not.toBeNull();
    const placed = await state();
    expect(placed.bell.placed).toMatchObject({ x: 102, y: 67 });
    expect(placed.inputEvents.some((e) => e.trusted && e.action === 'throw-release' && (!phone || e.pointerType === 'touch'))).toBe(true);
    await info.attach('trusted-bell-placement', { body: JSON.stringify(placed), contentType: 'application/json' });
    const galleryAttempts = [];
    for (const target of [0.23, 0.232, 0.228, 0.234, 0.226]) {
      if ((await state()).glass.panes[0]!.brokenAt !== null) break;
      await tunePitch(page, target, phone); await hold('hum');
      const began = (await state()).player.step;
      await expect.poll(async () => { const s = await state(); return s.player.step >= began + 209 * 14 || s.glass.panes[0]!.brokenAt !== null; }, { intervals: [20], timeout: 30000 }).toBe(true);
      await release('hum'); const released = (await state()).player.step;
      await expect.poll(async () => { const s = await state(); return s.player.step >= released + 140 * 14 || s.glass.panes[0]!.brokenAt !== null; }, { intervals: [20], timeout: 30000 }).toBe(true);
      galleryAttempts.push({ target, began, released, state: await state() });
    }
    await info.attach('gallery-tuning-attempts', { body: JSON.stringify(galleryAttempts), contentType: 'application/json' });
    expect((await state()).glass.panes[0]!.brokenAt).not.toBeNull();
    const authored = JSON.parse(readFileSync('src/content/chapters/chapter-7-draft.json', 'utf8')) as { level: { exit: { x: number; y: number }; map: { cellSizeMeters: number } } };
    const exit = { x: (authored.level.exit.x + 0.5) * authored.level.map.cellSizeMeters, y: (authored.level.exit.y + 0.5) * authored.level.map.cellSizeMeters, radius: 0.45 };
    await hold('right'); await expect.poll(async () => { const p = (await state()).player; return Math.hypot(p.x - exit.x, p.y - exit.y); }, { intervals: [10], timeout: 15000 }).toBeLessThan(exit.radius); await release('right');
    await activate('#interact'); await expect.poll(async () => (await state()).player.completed).toBe(true);
    await expect.poll(async () => (await state()).inFlight).toBe(false);
    const completed = await state(); expect(completed.catches).toBe(0); expect(completed.failure).toBeUndefined();
    expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBeNull(); await expect(page.locator('#next-hall')).toBeHidden();
    await page.locator('#stage').scrollIntoViewIfNeeded(); await page.screenshot({ path: `docs/shots/chapter7-gallery-${phone ? 'touch' : 'desktop'}-20261015.png`, fullPage: true });
    const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
    await info.attach('chapter-seven-ordinary-route', { body: JSON.stringify({ completed, replay }), contentType: 'application/json' });
    await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(completed.run + 1);
    expect((await state()).doors.doors[0]!.openedAt).toBeNull(); expect((await state()).bell.placed).toBeNull(); expect((await state()).glass.panes[0]!.brokenAt).toBeNull(); expect(errors).toEqual([]);
  });
});
