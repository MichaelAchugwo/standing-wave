import { test, expect, type Page } from '@playwright/test';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { strings } from '../../src/ui/strings';

type Snapshot = {
  monster: MonsterBodySnapshot; player: { x: number; y: number; step: number }; run: number; catches: number; active: boolean; failure?: string;
  respawnPending: boolean; respawnHold: 'return' | 'resume' | null; respawnFailure: string | null; runOrigin: string; restartMs: number;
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

/** Every page-return signal a held respawn listens to, as synthetic events. */
const returnToPage = (page: Page) => page.evaluate(() => {
  window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow'));
  screen.orientation?.dispatchEvent(new Event('change'));
});

async function expectHeld(page: Page, before: Snapshot, hold: 'return' | 'resume') {
  await expect(page.locator('#status')).toHaveText(strings.caughtHeld);
  await expect(page.locator('#pause')).toBeEnabled(); await expect(page.locator('#pause')).toHaveText(strings.resumeButton);
  const held = await state(page);
  expect(held.respawnPending).toBe(true); expect(held.respawnHold).toBe(hold); expect(held.active).toBe(false); expect(held.run).toBe(before.run);
  expect(held.catches).toBe(before.catches + 1); expect(held.failure).toBeUndefined();
  return held;
}

async function expectRespawned(page: Page, before: Snapshot) {
  await expect.poll(async () => (await state(page)).run, { timeout: 5000 }).toBe(before.run + 1);
  await expect(page.locator('#status')).toHaveText(strings.roomRunning);
  const after = await state(page);
  expect(after.active).toBe(true); expect(after.respawnPending).toBe(false); expect(after.respawnHold).toBeNull(); expect(after.failure).toBeUndefined(); expect(after.runOrigin).toBe('entry');
  expect(after.catches).toBe(before.catches + 1); expect(after.monster.state.mode).toBe('sleep'); expect(after.respawnFailure).toBeNull();
  await expect(page.locator('#pause')).toBeEnabled(); await expect(page.locator('#pause')).toHaveText(strings.pauseButton);
  return after;
}

test('a capture respawn survives blur, hidden-page, key-panel and unfocused-window interruptions of the caught beat', async ({ page }, testInfo) => {
  test.setTimeout(150000);
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/room.html?encounter=1'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').click();
  await expect.poll(async () => (await state(page)).active).toBe(true);
  // Record the HUD's room states, which follow the game's published phase.
  await page.evaluate(() => {
    const seen = new Set<string>(); (window as unknown as { roomStates: Set<string> }).roomStates = seen;
    new MutationObserver(() => seen.add(document.body.dataset.roomState ?? '')).observe(document.body, { attributes: true, attributeFilter: ['data-room-state'] });
  });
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
    const hold = kind === 'panel' ? 'resume' : 'return';
    await expectHeld(page, before, hold);
    await page.waitForTimeout(1000);
    await expectHeld(page, before, hold);
    if (kind === 'panel') {
      // The key panel holds like an ordinary pause: blur/focus, a visible page,
      // pageshow and an orientation change must not complete it behind the panel.
      await returnToPage(page); await page.waitForTimeout(1000);
      await expectHeld(page, before, 'resume');
      expect(await page.evaluate(() => document.querySelector<HTMLDetailsElement>('#keybindings')!.open)).toBe(true);
    }
    const returned = Date.now();
    if (kind === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    else if (kind === 'hidden') await page.evaluate(() => { delete (document as unknown as { visibilityState?: string }).visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
    else { await page.evaluate(() => { document.querySelector<HTMLDetailsElement>('#keybindings')!.open = false; }); await page.locator('#pause').click(); }
    const after = await expectRespawned(page, before);
    evidence.push({ kind, recoveredMs: Date.now() - returned, rebuildMs: after.restartMs });
  }
  // A capture completed while the window lacks focus (for example, a blur that
  // arrived during the capturing tick) is held until focus returns; the respawn
  // never starts the room in an unfocused window.
  const before = await state(page);
  await page.evaluate(() => { document.hasFocus = () => false; });
  await provokeCapture(page);
  await expectHeld(page, before, 'return');
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow')); });
  await page.waitForTimeout(1000);
  await expectHeld(page, before, 'return');
  const returned = Date.now();
  await page.evaluate(() => { delete (document as unknown as { hasFocus?: unknown }).hasFocus; window.dispatchEvent(new Event('focus')); });
  const after = await expectRespawned(page, before);
  evidence.push({ kind: 'unfocused', recoveredMs: Date.now() - returned, rebuildMs: after.restartMs });
  // Every catch showed the caught state and every respawn the preparing state.
  const roomStates = await page.evaluate(() => [...(window as unknown as { roomStates: Set<string> }).roomStates]);
  expect(roomStates).toEqual(expect.arrayContaining(['caught', 'preparing', 'running']));
  await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');
  expect(errors).toEqual([]);
  await testInfo.attach('respawn-interruptions', { body: JSON.stringify({ evidence, audioOutput: testInfo.config.metadata.audioOutput, scope: 'Desktop Chrome / SwiftShader; synthetic blur/visibility/pageshow/orientation events, an overridden document.hasFocus and the key panel during an ordinary capture. Not a phone lifecycle test.' }), contentType: 'application/json' });
});

test('an automatic respawn whose audio cannot resume outside a gesture is held for Resume', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  // Model a browser that resumes audio only inside a trusted click handler.
  // Outside one, resume() never settles (as with an autoplay refusal), so the
  // worklet never renders and FieldAudio's own 5 s readiness timeout rejects.
  await page.addInitScript(() => {
    const target = window as unknown as { refusedResumes: number };
    let gesture = false; target.refusedResumes = 0;
    window.addEventListener('click', (event) => { if (event.isTrusted) { gesture = true; setTimeout(() => { gesture = false; }); } }, true);
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function (this: AudioContext) {
      if (gesture) return resume.call(this);
      target.refusedResumes++; return new Promise<void>(() => undefined);
    };
  });
  await page.goto('/room.html?encounter=1'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').click();
  await expect.poll(async () => (await state(page)).active).toBe(true);
  const before = await state(page);
  await provokeCapture(page);
  // The timer's open after the beat cannot resume audio; it fails after 5 s.
  await expect.poll(async () => (await state(page)).respawnFailure, { timeout: 20000 }).toContain('Audio rendering did not resume');
  const refused = await page.evaluate(() => (window as unknown as { refusedResumes: number }).refusedResumes);
  expect(refused).toBeGreaterThan(0);
  // Not stopped: the respawn is held with Resume enabled and Restart available.
  await expectHeld(page, before, 'resume'); await expect(page.locator('#restart')).toBeEnabled();
  // A held automatic failure is not retried outside a gesture.
  await returnToPage(page); await page.waitForTimeout(1000);
  await expectHeld(page, before, 'resume');
  expect(await page.evaluate(() => (window as unknown as { refusedResumes: number }).refusedResumes)).toBe(refused);
  // Resume is a trusted gesture: the respawn completes.
  await page.locator('#pause').click();
  const after = await expectRespawned(page, before);
  expect(errors).toEqual([]);
  await testInfo.attach('respawn-audio-refusal', { body: JSON.stringify({ before: { run: before.run, catches: before.catches }, after: { run: after.run, catches: after.catches, rebuildMs: after.restartMs }, refused,
    audioOutput: testInfo.config.metadata.audioOutput, scope: 'Desktop Chrome / SwiftShader with AudioContext.resume patched to stay pending outside a trusted click. A model of an autoplay refusal, not a WebKit or phone test.' }), contentType: 'application/json' });
});
