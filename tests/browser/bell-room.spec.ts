import { test, expect } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { SoundDoorSnapshot } from '../../src/world/sound-doors';

for (const phone of [false, true]) test.describe(phone ? 'touch bell' : 'desktop bell', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('ordinary hum rings the cavity, opens the door and allows an exit and restart', async ({ page }, info) => {
    test.setTimeout(90000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    await page.goto('/nested/standing-wave/room.html?bell=1&backend=webgl2');
    const links = await page.locator('.intro a').evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { width: r.width, height: r.height }; }));
    expect(links).toHaveLength(5); expect(links.every((r) => r.width >= 44 && r.height >= 44)).toBe(true);
    await expect(page.getByRole('link', { name: 'Try the hand bell', exact: true })).toHaveAttribute('href', './room.html?handbell=1');
    await expect(page.getByRole('link', { name: 'Try the pump hall', exact: true })).toHaveAttribute('href', './room.html?machine=1');
    await expect(page.getByRole('link', { name: 'Try the cloak', exact: true })).toHaveAttribute('href', './room.html?cloak=1');
    await expect(page.locator('#bell-link')).toHaveAttribute('href', './room.html?encounter=1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (phone) await page.screenshot({ path: 'docs/shots/bell-room-entry-touch-20261014.png', fullPage: true });
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
      player: PlayerState; doors: SoundDoorSnapshot; active: boolean; inFlight: boolean; run: number; failure?: string; audio: { stats?: { nonzero: number } };
      inputEvents: { trusted: boolean; pointerType?: string; action: string }[];
    } } }).roomPrototype.snapshot());
    const pixel = () => page.locator('#surfaces').evaluate((canvas) => [...(canvas as HTMLCanvasElement).getContext('2d')!.getImageData(253, 303, 1, 1).data]);
    const intact = await pixel(), cdp = await page.context().newCDPSession(page);
    const hold = async (action: 'hum' | 'left') => {
      if (!phone) { await page.keyboard.down(action === 'hum' ? 'h' : 'a'); return; }
      await page.locator(`[data-held="${action}"]`).scrollIntoViewIfNeeded();
      const b = (await page.locator(`[data-held="${action}"]`).boundingBox())!;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    };
    const release = async () => { if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else { await page.keyboard.up('h'); await page.keyboard.up('a'); } };
    await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    expect((await state()).doors.doors[0]!.openedAt).toBeNull();
    await page.locator('#pitch').scrollIntoViewIfNeeded();
    const bounds = (await page.locator('#pitch').boundingBox())!;
    let x = bounds.x + 8 + (bounds.width - 16) * 0.04;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (phone) await page.touchscreen.tap(x, bounds.y + bounds.height / 2); else await page.mouse.click(x, bounds.y + bounds.height / 2);
      const value = Number(await page.locator('#pitch').inputValue()); if (value === 0.04) break;
      x += (0.04 - value) * (bounds.width - 16);
    }
    await expect(page.locator('#pitch')).toHaveValue('0.04'); if (!phone) await page.locator('#pitch').blur();
    await hold('hum'); await expect.poll(async () => (await state()).doors.doors[0]!.openedAt, { timeout: 25000 }).not.toBeNull();
    await release(); const releasedAt = (await state()).player.step;
    await expect.poll(async () => (await state()).player.step, { timeout: 15000 }).toBeGreaterThan(releasedAt + 840);
    const ringing = await state(); expect(ringing.player.humGain).toBe(0); expect(ringing.doors.doors[0]!.energy).toBeGreaterThan(1e-8);
    expect(ringing.audio.stats?.nonzero ?? 0).toBeGreaterThan(0); expect(await pixel()).not.toEqual(intact);
    await hold('left'); await expect.poll(async () => (await state()).player.x, { intervals: [10] }).toBeLessThan(1.6); await release();
    await activate('#interact'); await expect.poll(async () => (await state()).player.completed).toBe(true);
    await expect.poll(async () => (await state()).active).toBe(false);
    await expect.poll(async () => (await state()).inFlight).toBe(false); await expect(page.locator('#pause')).toBeDisabled();
    const completed = await state(); expect(completed.failure).toBeUndefined();
    if (phone) expect(completed.inputEvents.some((e) => e.action === 'hum' && e.pointerType === 'touch' && e.trusted)).toBe(true);
    await page.locator('#stage').scrollIntoViewIfNeeded(); await page.screenshot({ path: `docs/shots/bell-room-${phone ? 'touch' : 'desktop'}-20261014.png`, fullPage: true });
    const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<unknown> } }).roomPrototype.replay());
    await info.attach('ordinary-bell-play', { body: JSON.stringify({ ringing, completed, replay }), contentType: 'application/json' });
    await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(completed.run + 1);
    expect((await state()).doors.doors[0]!.openedAt).toBeNull(); expect((await state()).player.x).toBe(2.9296875); expect(await pixel()).toEqual(intact);
    expect(errors).toEqual([]);
  });
});
