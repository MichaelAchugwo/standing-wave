import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import type { FieldAudio } from '../../src/audio/output';
import { SETTINGS_KEY } from '../../src/game/settings';
import { strings } from '../../src/ui/strings';

const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
  active: boolean; run: number; failure?: string; player: { step: number }; monster?: MonsterBodySnapshot; measuredPeak: number; audio: ReturnType<FieldAudio['snapshot']>;
} } }).roomPrototype.snapshot());

for (const phone of [false, true]) test.describe(phone ? 'emulated touch preferences' : 'desktop preferences', () => {
  if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('saved comfort, mute and feedback controls survive restart, resume and reload without muting the world', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(() => {
      const original = AudioContext.prototype.createOscillator; let oscillators = 0;
      AudioContext.prototype.createOscillator = function () { oscillators++; return original.call(this); };
      Object.assign(window, { feedbackCount: () => oscillators });
    });
    const feedbackCount = () => page.evaluate(() => (window as unknown as { feedbackCount(): number }).feedbackCount());
    const activate = async (selector: string) => { if (phone) await page.locator(selector).tap(); else await page.locator(selector).click(); };
    const endOfRange = async (selector: string, end: boolean) => {
      const control = page.locator(selector);
      if (phone) { const bounds = (await control.boundingBox())!; await control.tap({ position: { x: end ? bounds.width - 1 : 1, y: bounds.height / 2 } }); }
      else { await control.focus(); await control.press(end ? 'End' : 'Home'); }
    };
    await page.goto('/nested/standing-wave/room.html?chapter=2&backend=webgl2');
    await activate('#comfort summary');
    await endOfRange('#volume', false); await endOfRange('#brightness', false);
    await activate('#soft'); await activate('#palette'); await activate('#local-feedback');
    await expect(page.locator('#settings-note')).toHaveText(strings.settingsSaved);
    await expect(page.locator('#volume')).toHaveValue('0');
    await expect(page.locator('#field')).toHaveCSS('filter', 'brightness(0.33) hue-rotate(65deg)');
    if (phone) {
      for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(viewport);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        for (const control of await page.locator('#comfort label, #comfort summary').all()) {
          const box = (await control.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        }
        await page.screenshot({ path: `docs/shots/preferences-touch-${viewport.width}-20261014.png`, fullPage: true });
      }
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await activate('#start'); await expect.poll(async () => (await state(page)).active).toBe(true);
    expect((await state(page)).audio.gain).toBe(0);
    const before = (await state(page)).player.step;
    await activate('#clap');
    await expect.poll(async () => (await state(page)).monster!.state.mode).not.toBe('sleep');
    await expect.poll(async () => (await state(page)).audio.stats?.nonzero ?? 0).toBeGreaterThan(0);
    expect((await state(page)).measuredPeak).toBeGreaterThan(0); expect((await state(page)).player.step).toBeGreaterThan(before);
    expect(await feedbackCount()).toBe(0);
    const muted = await state(page);
    await endOfRange('#volume', true); await activate('#local-feedback');
    await expect.poll(async () => (await state(page)).audio.gain ?? 0).toBeGreaterThan(0.999);
    await activate('#clap'); await expect.poll(feedbackCount).toBe(1);
    await activate('#pause'); await expect.poll(async () => (await state(page)).active).toBe(false);
    await endOfRange('#volume', false);
    await activate('#pause'); await expect.poll(async () => (await state(page)).active).toBe(true);
    expect((await state(page)).audio.gain).toBe(0);
    const run = (await state(page)).run; await activate('#restart');
    await expect.poll(async () => (await state(page)).run).toBe(run + 1);
    await expect.poll(async () => (await state(page)).active).toBe(true);
    expect((await state(page)).audio.gain).toBe(0);
    await expect(page.locator('#field')).toHaveCSS('filter', 'brightness(0.33) hue-rotate(65deg)');
    expect((await state(page)).failure).toBeUndefined();
    await page.reload(); await activate('#comfort summary');
    await expect(page.locator('#volume')).toHaveValue('0'); await expect(page.locator('#brightness')).toHaveValue('0.6');
    await expect(page.locator('#soft')).toBeChecked(); await expect(page.locator('#palette')).toBeChecked(); await expect(page.locator('#local-feedback')).toBeChecked();
    await activate('#start'); await expect.poll(async () => (await state(page)).active).toBe(true);
    expect((await state(page)).audio.gain).toBe(0); expect(errors).toEqual([]);
    await testInfo.attach('preference-scope', { body: JSON.stringify({ phoneEmulation: phone, audioOutput: testInfo.config.metadata.audioOutput, muted, restored: await state(page), errors }), contentType: 'application/json' });
  });
});

for (const failure of ['getter', 'quota', 'newer', 'invalid'] as const) test(`preferences remain usable with ${failure} storage`, async ({ page }) => {
  await page.addInitScript(({ failure, key }) => {
    if (failure === 'getter') Object.defineProperty(window, 'localStorage', { get() { throw new Error('Test storage denial'); } });
    else if (failure === 'quota') Storage.prototype.setItem = () => { throw new DOMException('Test quota', 'QuotaExceededError'); };
    else localStorage.setItem(key, failure === 'newer' ? '{"version":3,"retained":true}' : '{');
  }, { failure, key: SETTINGS_KEY });
  await page.goto('/room.html?chapter=1&backend=webgl2');
  await page.locator('#comfort summary').click();
  if (failure === 'invalid') await expect(page.locator('#settings-note')).toHaveText(strings.settingsInvalid);
  await page.locator('#volume').focus(); await page.locator('#volume').press('Home');
  await page.locator('#soft').check();
  await page.locator('#captions').check();
  await expect(page.locator('#settings-note')).toHaveText(failure === 'newer' ? strings.settingsNewer : failure === 'invalid' ? strings.settingsSaved : strings.settingsUnavailable);
  if (failure === 'newer') expect(await page.evaluate((key) => localStorage.getItem(key), SETTINGS_KEY)).toBe('{"version":3,"retained":true}');
  await page.locator('#start').click(); await expect.poll(async () => (await state(page)).active).toBe(true);
  expect((await state(page)).audio.gain).toBe(0);
  await page.locator('#clap').click(); await expect.poll(async () => (await state(page)).measuredPeak).toBeGreaterThan(0);
  await expect(page.locator('#sound-captions')).toContainText(strings.captionPlayer);
  expect((await state(page)).failure).toBeUndefined();
});
