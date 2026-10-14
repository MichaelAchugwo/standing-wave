import { test, expect, type Page } from '@playwright/test';
import type { PlayerState } from '../../src/game/player';
import type { Replay } from '../../src/core/replay';
import { BINDINGS_KEY } from '../../src/game/keybindings';
import { strings } from '../../src/ui/strings';

const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean; inFlight: boolean; player: PlayerState; failure?: string } } }).roomPrototype.snapshot());
const replay = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<Replay> } }).roomPrototype.replay());
const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; pageErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(pageErrors.get(page)).toEqual([]); });

test('remapped gameplay, aliases, persistence, pause and cancelled throws use ordinary commands', async ({ page }, info) => {
  test.setTimeout(60000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/nested/standing-wave/room.html?backend=webgl2');
  await expect(page.locator('#binding-rows select')).toHaveCount(0); await page.locator('#keybindings summary').click();
  await expect(page.locator('#binding-rows select')).toHaveCount(26);
  const mapping = { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', sneak: 'KeyN', run: 'KeyR', hum: 'KeyU', clap: 'KeyV', throw: 'KeyT', interact: 'KeyF', deeper: 'KeyZ', sharper: 'KeyX', pause: 'KeyO' };
  for (const [action, code] of Object.entries(mapping)) await page.locator(`#binding-${action}-0`).selectOption(code);
  await page.locator('#binding-hum-1').selectOption('KeyY'); await page.locator('#binding-throw-1').selectOption('KeyB'); await expect(page.locator('#binding-note')).toHaveText(strings.keysSaved);
  await page.reload(); await page.locator('#keybindings summary').click();
  for (const [action, code] of Object.entries(mapping)) await expect(page.locator(`#binding-${action}-0`)).toHaveValue(code);
  await page.locator('#keybindings summary').click(); await expect(page.locator('#binding-rows select')).toHaveCount(0);
  await page.locator('#start').click(); await expect.poll(async () => (await state(page)).active).toBe(true);
  const start = (await state(page)).player;
  await page.keyboard.down('KeyH'); await expect.poll(async () => (await state(page)).player.step).toBeGreaterThan(start.step + 28);
  expect((await state(page)).player.hum).toBe(false); await page.keyboard.up('KeyH');
  await page.keyboard.down('KeyN'); await page.keyboard.down('KeyI');
  await expect.poll(async () => (await state(page)).player.y).toBeLessThan(start.y - 0.03);
  expect((await state(page)).player.sneak).toBe(true); await page.keyboard.up('KeyI'); await page.keyboard.up('KeyN');
  await page.keyboard.down('KeyR'); await page.keyboard.down('KeyL');
  await expect.poll(async () => (await state(page)).player.run).toBe(true); await page.keyboard.up('KeyL'); await page.keyboard.up('KeyR');
  await page.keyboard.down('KeyU'); await page.keyboard.down('KeyY'); await page.keyboard.up('KeyU');
  await expect.poll(async () => (await state(page)).player.hum).toBe(true);
  await page.keyboard.press('KeyZ'); await page.keyboard.press('KeyZ'); await page.keyboard.press('KeyX');
  await expect(page.locator('#pitch')).toHaveValue('0.33'); await page.keyboard.up('KeyY');
  await expect.poll(async () => (await state(page)).player.humGain).toBe(0);
  await page.keyboard.press('KeyV'); await page.keyboard.press('KeyF');
  await page.keyboard.down('KeyT'); await expect.poll(async () => (await state(page)).player.throwHeld).toBe(true);
  await page.locator('#keybindings summary').click(); await expect.poll(async () => (await state(page)).active).toBe(false);
  await page.keyboard.up('KeyT'); await page.locator('#keybindings summary').click(); await page.locator('#pause').click();
  await expect.poll(async () => (await state(page)).player.throwHeld).toBe(false);
  expect((await state(page)).player.carrying).toBe(true); expect((await state(page)).player.impacts).toBe(0);
  await page.keyboard.down('KeyT'); await page.keyboard.down('KeyB'); await expect.poll(async () => (await state(page)).player.throwHeld).toBe(true); await page.keyboard.up('KeyT');
  const holdingAt = (await state(page)).player.step;
  await expect.poll(async () => (await state(page)).player.step).toBeGreaterThan(holdingAt + 28);
  expect((await state(page)).player.throwHeld).toBe(true); expect((await state(page)).player.carrying).toBe(true);
  await page.keyboard.up('KeyB');
  await expect.poll(async () => (await state(page)).player.carrying).toBe(false);
  await page.keyboard.press('KeyO'); await expect.poll(async () => (await state(page)).active).toBe(false);
  await page.keyboard.press('KeyO'); await expect.poll(async () => (await state(page)).active).toBe(true);
  await page.locator('#pause').click(); await expect.poll(async () => (await state(page)).inFlight).toBe(false);
  const recorded = await replay(page); const commands = recorded.commands.map((entry) => entry.command);
  expect(commands.some((c) => c.kind === 'clap')).toBe(true); expect(commands.some((c) => c.kind === 'interact')).toBe(true);
  expect(commands.some((c) => c.kind === 'throw' && c.phase === 'release')).toBe(true);
  expect(commands.some((c) => c.kind === 'throw' && c.phase === 'cancel')).toBe(true);
  expect((await state(page)).failure).toBeUndefined(); expect(errors).toEqual([]);
  await info.attach('remapped-ordinary-replay', { body: JSON.stringify(recorded), contentType: 'application/json' });
});

test('conflicts preserve bindings, selectors do not drive play and reset restores aliases', async ({ page }) => {
  await page.goto('/room.html?backend=webgl2'); await page.locator('#keybindings summary').click();
  await page.locator('#binding-up-0').selectOption('KeyH');
  await expect(page.locator('#binding-note')).toContainText(strings.keysConflict); await expect(page.locator('#binding-up-0')).toHaveValue('KeyW');
  expect(await page.evaluate((key) => localStorage.getItem(key), BINDINGS_KEY)).toBeNull();
  await page.locator('#binding-hum-0').selectOption('KeyU'); await page.locator('#binding-reset').click();
  await expect(page.locator('#binding-hum-0')).toHaveValue('KeyH'); await expect(page.locator('#binding-up-1')).toHaveValue('ArrowUp');
  await page.locator('#start').click(); await expect.poll(async () => (await state(page)).active).toBe(true);
  await page.locator('#binding-hum-0').focus(); await page.keyboard.press('KeyH');
  // A native select may select its H option, which pauses via an explicit change; it must never hum.
  expect((await state(page)).player.hum).toBe(false);
});

test('Space opens focused disclosures during play and still runs when the room owns focus', async ({ page }) => {
  await page.goto('/room.html?backend=webgl2'); await page.locator('#start').click();
  await expect.poll(async () => (await state(page)).active).toBe(true);
  for (const selector of ['#comfort', 'details:not([id])']) {
    await page.locator(`${selector} summary`).focus(); await page.keyboard.press('Space');
    await expect(page.locator(selector)).toHaveAttribute('open', '');
    const step = (await state(page)).player.step; await expect.poll(async () => (await state(page)).player.step).toBeGreaterThan(step + 28);
    expect((await state(page)).player.run).toBe(false); await page.keyboard.press('Space');
    await expect(page.locator(selector)).not.toHaveAttribute('open'); await page.locator(`${selector} summary`).blur();
  }
  await page.keyboard.down('Space'); await expect.poll(async () => (await state(page)).player.run).toBe(true);
  await page.keyboard.up('Space'); await expect.poll(async () => (await state(page)).player.run).toBe(false);
});

for (const mode of ['denied', 'newer', 'invalid'] as const) test(`key preferences handle ${mode} storage without blocking play`, async ({ page }) => {
  await page.addInitScript(({ mode, key }) => {
    if (mode === 'denied') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied', 'SecurityError'); } });
    else localStorage.setItem(key, mode === 'newer' ? '{"version":2,"retain":true}' : '{');
  }, { mode, key: BINDINGS_KEY });
  await page.goto('/room.html?backend=webgl2'); await page.locator('#keybindings summary').click();
  await expect(page.locator('#binding-note')).toHaveText(mode === 'denied' ? strings.keysUnavailable : mode === 'newer' ? strings.keysNewer : strings.keysInvalid);
  await page.locator('#binding-hum-0').selectOption('KeyU');
  await expect(page.locator('#binding-note')).toHaveText(mode === 'denied' ? strings.keysUnavailable : mode === 'newer' ? strings.keysNewer : strings.keysSaved);
  if (mode === 'newer') expect(await page.evaluate((key) => localStorage.getItem(key), BINDINGS_KEY)).toBe('{"version":2,"retain":true}');
  await page.locator('#keybindings summary').click(); await page.locator('#start').click();
  await expect.poll(async () => (await state(page)).active).toBe(true);
  await page.keyboard.down('KeyU'); await expect.poll(async () => (await state(page)).player.hum).toBe(true); await page.keyboard.up('KeyU');
});

test.describe('touch remapping layout', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('native selectors fit both orientations and touch gameplay remains independent', async ({ page }) => {
    await page.goto('/room.html?backend=webgl2'); await page.locator('#keybindings summary').tap();
    await page.locator('#binding-up-0').selectOption('KeyI');
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      for (const control of await page.locator('#keybindings select, #binding-reset, #keybindings summary').all()) {
        const box = (await control.boundingBox())!; expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      }
      await page.screenshot({ path: `docs/shots/keybindings-touch-${viewport.width}-20261014.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await page.locator('#binding-reset').tap();
    await expect(page.locator('#binding-up-0')).toHaveValue('KeyW');
    await page.locator('#keybindings summary').tap(); await page.locator('#start').tap(); await expect.poll(async () => (await state(page)).active).toBe(true);
    const cdp = await page.context().newCDPSession(page); await page.locator('[data-held="hum"]').scrollIntoViewIfNeeded();
    const box = (await page.locator('[data-held="hum"]').boundingBox())!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await expect.poll(async () => (await state(page)).player.hum).toBe(true);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await expect.poll(async () => (await state(page)).player.hum).toBe(false);
  });
});
