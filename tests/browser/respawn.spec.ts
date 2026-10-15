import { test, expect, type Page } from '@playwright/test';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { strings } from '../../src/ui/strings';

type Snapshot = {
  monster: MonsterBodySnapshot; player: { x: number; y: number; step: number }; run: number; catches: number; active: boolean; failure?: string;
  respawnPending: boolean; runOrigin: string; restartMs: number;
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());
type Interruption = 'blur' | 'hidden' | 'panel';

/** Ordinary noisy contact, as in the encounter respawn case: walk at the
 * creature and clap once per simulated second until it catches the player. */
async function provokeCapture(page: Page) {
  const initial = await state(page), deadline = Date.now() + 20000, held = new Set<string>();
  let nextClap = 0;
  try {
    while (Date.now() < deadline) {
      const current = await state(page); expect(current.failure).toBeUndefined();
      if (current.catches > initial.catches) return;
      const dx = current.monster.state.pose.x - current.player.x, dy = current.monster.state.pose.y - current.player.y;
      const desired = new Set<string>();
      if (Math.hypot(dx, dy) > 0.45) { if (Math.abs(dx) > 0.1) desired.add(dx > 0 ? 'd' : 'a'); if (Math.abs(dy) > 0.1) desired.add(dy > 0 ? 's' : 'w'); }
      for (const key of held) if (!desired.has(key)) { await page.keyboard.up(key); held.delete(key); }
      for (const key of desired) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
      if (current.player.step >= nextClap) { await page.locator('#clap').click(); nextClap = current.player.step + 840; }
      await page.waitForTimeout(40);
    }
    throw new Error('No ordinary capture within 20 s.');
  } finally { for (const key of held) await page.keyboard.up(key); }
}

test('a capture respawn survives blur, hidden-page and key-panel interruptions of the caught beat', async ({ page }, testInfo) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/room.html?encounter=1'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').click();
  await expect.poll(async () => (await state(page)).active).toBe(true);
  // Interrupt synchronously on the first caught status, inside the 650 ms beat.
  await page.evaluate(({ caught }) => {
    const target = window as unknown as { interruption?: string | undefined; interrupted?: string };
    new MutationObserver(() => {
      if (document.querySelector('#status')!.textContent !== caught || !target.interruption) return;
      const kind = target.interruption; target.interruption = undefined; target.interrupted = kind;
      if (kind === 'blur') window.dispatchEvent(new Event('blur'));
      else if (kind === 'hidden') { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }
      else document.querySelector<HTMLDetailsElement>('#keybindings')!.open = true;
    }).observe(document.querySelector('#status')!, { childList: true, characterData: true, subtree: true });
  }, { caught: strings.caughtStatus });
  const evidence: unknown[] = [];
  for (const kind of ['blur', 'hidden', 'panel'] as Interruption[]) {
    await page.evaluate((value) => { (window as unknown as { interruption: string }).interruption = value; }, kind);
    const before = await state(page);
    await provokeCapture(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as { interrupted?: string }).interrupted)).toBe(kind);
    // Held, not cancelled: the room keeps the pending respawn and a way forward.
    await expect(page.locator('#status')).toHaveText(strings.caughtHeld);
    await expect(page.locator('#pause')).toBeEnabled(); await expect(page.locator('#pause')).toHaveText(strings.resumeButton);
    await page.waitForTimeout(1000);
    const held = await state(page);
    expect(held.respawnPending).toBe(true); expect(held.active).toBe(false); expect(held.run).toBe(before.run);
    const returned = Date.now();
    if (kind === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    else if (kind === 'hidden') await page.evaluate(() => { delete (document as unknown as { visibilityState?: string }).visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
    else { await page.evaluate(() => { document.querySelector<HTMLDetailsElement>('#keybindings')!.open = false; }); await page.locator('#pause').click(); }
    await expect.poll(async () => (await state(page)).run, { timeout: 5000 }).toBe(before.run + 1);
    await expect(page.locator('#status')).toHaveText(strings.roomRunning);
    const after = await state(page);
    expect(after.active).toBe(true); expect(after.respawnPending).toBe(false); expect(after.failure).toBeUndefined(); expect(after.runOrigin).toBe('entry');
    expect(after.catches).toBe(before.catches + 1); expect(after.monster.state.mode).toBe('sleep');
    await expect(page.locator('#pause')).toBeEnabled(); await expect(page.locator('#pause')).toHaveText(strings.pauseButton);
    evidence.push({ kind, recoveredMs: Date.now() - returned, rebuildMs: after.restartMs });
  }
  expect(errors).toEqual([]);
  await testInfo.attach('respawn-interruptions', { body: JSON.stringify({ evidence, audioOutput: testInfo.config.metadata.audioOutput, scope: 'Desktop Chrome / SwiftShader; synthetic blur/visibility events and the key panel during an ordinary capture. Not a phone lifecycle test.' }), contentType: 'application/json' });
});
