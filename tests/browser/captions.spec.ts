import { test, expect } from '@playwright/test';
import { strings } from '../../src/ui/strings';
import { SETTINGS_KEY } from '../../src/game/settings';

for (const phone of [false, true]) test.describe(phone ? 'touch sound captions' : 'desktop sound captions', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('received player and creature sounds are captioned with muted output, clear on pause and survive preference reload', async ({ page }, info) => {
    test.setTimeout(60000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => {
      const history: string[] = []; Object.assign(window, { captionHistory: history });
      document.addEventListener('DOMContentLoaded', () => {
        const node = document.getElementById('sound-captions')!;
        new MutationObserver(() => { if (node.textContent) history.push(node.textContent); }).observe(node, { childList: true, characterData: true, subtree: true });
      });
    });
    const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean; inFlight: boolean; run: number; failure?: string; audio: { gain?: number }; player: { step: number } } } }).roomPrototype.snapshot());
    const history = () => page.evaluate(() => (window as unknown as { captionHistory: string[] }).captionHistory);
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    await page.goto('/nested/standing-wave/room.html?chapter=2&backend=webgl2');
    await expect(page.locator('#sound-captions')).toBeHidden(); await activate('#comfort summary');
    await activate('#captions'); await expect(page.locator('#captions')).toBeChecked();
    if (phone) { const b = (await page.locator('#volume').boundingBox())!; await page.locator('#volume').tap({ position: { x: 1, y: b.height / 2 } }); }
    else { await page.locator('#volume').focus(); await page.locator('#volume').press('Home'); }
    await activate('#comfort summary'); await activate('#start'); await expect.poll(async () => (await state()).active).toBe(true);
    expect((await state()).audio.gain).toBe(0); await expect(page.locator('#sound-captions')).toBeHidden();
    await activate('#clap');
    await expect.poll(async () => (await history()).some((s) => s.includes(strings.captionPlayer))).toBe(true);
    await expect.poll(async () => (await history()).some((s) => s.includes(strings.captionCreature)), { timeout: 30000 }).toBe(true);
    const stage = (await page.locator('#stage').boundingBox())!, caption = (await page.locator('#sound-captions').boundingBox())!;
    expect(caption.x).toBeGreaterThanOrEqual(stage.x); expect(caption.x + caption.width).toBeLessThanOrEqual(stage.x + stage.width);
    expect(caption.height).toBeLessThan(stage.height / 2);
    await page.locator('#stage').scrollIntoViewIfNeeded(); await page.screenshot({ path: `docs/shots/captions-${phone ? 'touch' : 'desktop'}-20261014.png`, fullPage: true });
    if (phone) {
      await page.setViewportSize({ width: 844, height: 390 });
      if (!(await state()).active) await activate('#pause');
      await page.locator('[data-held="hum"]').scrollIntoViewIfNeeded(); const button = (await page.locator('[data-held="hum"]').boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: button.x + button.width / 2, y: button.y + button.height / 2 }] });
      await expect(page.locator('#sound-captions')).toContainText(strings.captionPlayer);
      const landscape = (await page.locator('#stage').boundingBox())!, text = (await page.locator('#sound-captions').boundingBox())!;
      expect(text.x).toBeGreaterThanOrEqual(landscape.x); expect(text.x + text.width).toBeLessThanOrEqual(landscape.x + landscape.width);
      expect(text.height).toBeLessThan(landscape.height / 2); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: 'docs/shots/captions-touch-landscape-20261014.png', fullPage: true });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await activate('#pause'); await expect.poll(async () => (await state()).inFlight).toBe(false);
    await expect(page.locator('#sound-captions')).toBeHidden(); await expect(page.locator('#sound-captions')).toHaveText('');
    const run = (await state()).run; await activate('#restart'); await expect.poll(async () => (await state()).run).toBe(run + 1);
    await expect(page.locator('#sound-captions')).toBeHidden(); expect((await state()).failure).toBeUndefined();
    await page.reload(); await activate('#comfort summary'); await expect(page.locator('#captions')).toBeChecked(); await expect(page.locator('#volume')).toHaveValue('0');
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SETTINGS_KEY); expect(stored.version).toBe(2); expect(stored.captions).toBe(true);
    await activate('#captions'); await expect(page.locator('#captions')).not.toBeChecked(); await expect(page.locator('#sound-captions')).toBeHidden();
    expect(errors).toEqual([]); await info.attach('caption-controls', { body: JSON.stringify({ phoneEmulation: phone, stored, errors }), contentType: 'application/json' });
  });
});

test('actual pump sound reaches a room caption without any player action', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/room.html?machine=1&backend=webgl2');
  await page.locator('#comfort summary').click(); await page.locator('#captions').check(); await page.locator('#comfort summary').click();
  await page.locator('#start').click(); await expect(page.locator('#sound-captions')).toContainText(strings.captionWorld);
  expect(errors).toEqual([]);
});
