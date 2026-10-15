import { test, expect } from '@playwright/test';
import { PROGRESS_KEY } from '../../src/game/progress';
import { strings } from '../../src/ui/strings';
import { keyboardControls, walkArrival } from './arrival-route';

for (const failure of ['getter', 'quota'] as const) test(`ordinary chapter completion survives storage ${failure} failure`, async ({ page }, testInfo) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript((mode) => {
    if (mode === 'getter') Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage denied for test'); } });
    else Storage.prototype.setItem = () => { throw new DOMException('Quota exhausted for test', 'QuotaExceededError'); };
  }, failure);
  await page.goto('/nested/standing-wave/?backend=webgl2');
  await expect(page.locator('#continue')).toBeHidden();
  await page.locator('#begin').click();
  await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('Room running');
  await expect(page.locator('#progress-note')).toHaveText(strings.progressUnavailable);
  const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean; failure?: string; player: { x: number; y: number; completed: boolean } } } }).roomPrototype.snapshot());
  await page.locator('#clap').click();
  await walkArrival(keyboardControls(page, async () => (await state()).player));
  await page.locator('#interact').click();
  await expect.poll(async () => (await state()).player.completed).toBe(true);
  await expect(page.locator('#next-hall')).toBeVisible();
  await expect(page.locator('#progress-note')).toHaveText(strings.progressUnavailable);
  await page.locator('#next-hall').click(); await page.locator('#start').click();
  await expect.poll(async () => (await state()).active).toBe(true);
  expect((await state()).failure).toBeUndefined();
  await page.locator('#home').click(); await expect(page.locator('#begin')).toBeVisible();
  await expect(page.locator('#continue')).toBeHidden();
  expect(errors).toEqual([]);
  await testInfo.attach('persistence-failure', { body: JSON.stringify({ failure, completed: 1, nextChapterStarted: 2, audioOutput: testInfo.config.metadata.audioOutput }), contentType: 'application/json' });
});

test('bad saves keep the menu usable and future saves survive exploration', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/?backend=webgl2');
  await page.evaluate((key) => localStorage.setItem(key, '{'), PROGRESS_KEY); await page.reload();
  await expect(page.locator('#progress-note')).toHaveText(strings.progressInvalid);
  await expect(page.locator('#begin')).toBeVisible(); await expect(page.locator('#continue')).toBeHidden();
  const future = JSON.stringify({ version: 2, checkpointChapter: 8 });
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: PROGRESS_KEY, value: future }); await page.reload();
  await expect(page.locator('#progress-note')).toHaveText(strings.progressNewer);
  await page.locator('#begin').click(); await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('Room running');
  await expect(page.locator('#progress-note')).toHaveText(strings.progressUnavailable);
  expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBe(future);
  expect(errors).toEqual([]);
});

test('saved progress survives a closed page and never bypasses capability checks', async ({ page, context }) => {
  await page.goto('/?backend=webgl2');
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ version: 1, checkpointChapter: 4, completedChapters: [1, 2, 3] })), PROGRESS_KEY);
  await page.close(); const reopened = await context.newPage();
  await reopened.goto('/?backend=none');
  await expect(reopened.locator('#status')).toHaveText(strings.unsupported);
  await expect(reopened.locator('#continue')).toBeHidden(); await expect(reopened.locator('#begin')).toBeHidden();
  await reopened.goto('/?backend=webgl2');
  await expect(reopened.locator('#continue')).toBeVisible();
  await expect(reopened.locator('#continue')).toHaveAttribute('href', './room.html?chapter=3&backend=webgl2');
  // This clamping case seeds storage deliberately. The campaign test separately
  // proves that ordinary exits write it, without setting player/world state.
});
