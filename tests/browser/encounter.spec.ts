import { test, expect } from '@playwright/test';
import type { MonsterBodySnapshot } from '../../src/world/encounter';

for (const backend of ['webgl2', 'webgpu'] as const) test(`listener encounter hears, moves, pauses and restarts on ${backend}`, async ({ page }, testInfo) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/nested/standing-wave/room.html?encounter=1');
  await page.selectOption('#backend', backend); await page.locator('#start').click();
  const state = () => page.evaluate(() => (window as typeof window & { roomPrototype: { snapshot(): {
    monster: MonsterBodySnapshot; active: boolean; inFlight: boolean; run: number; failure?: string;
    player: { step: number }; audio: { state: string; stats?: { nonzero: number } };
  } } }).roomPrototype.snapshot());
  try {
  await page.waitForFunction(() => { const s = (window as typeof window & { roomPrototype: { snapshot(): { active: boolean; failure?: string; player: { step: number } } } }).roomPrototype.snapshot(); return s.failure || (s.active && s.player.step >= 28); });
  expect((await state()).failure).toBeUndefined();
  const initial = await state();
  await page.locator('#clap').click();
  await expect.poll(async () => (await state()).monster.state.mode).not.toBe('sleep');
  await expect.poll(async () => {
    const current = (await state()).monster.state.pose, start = initial.monster.state.pose;
    return Math.hypot(current.x - start.x, current.y - start.y);
  }).toBeGreaterThan(0.1);
  const live = await state(); expect(live.failure).toBeUndefined();
  expect(live.monster.listener.capture.lastAudiblePlayer).not.toBeNull();
  expect(live.monster.state.step).toBe(live.player.step);
  await page.locator('#clap').click();
  await page.screenshot({ path: `docs/shots/listener-encounter-${backend}-20261014.png` });
  await page.locator('#pause').click(); await expect.poll(async () => (await state()).inFlight).toBe(false);
  const paused = await state(); expect(paused.active).toBe(false);
  await page.waitForTimeout(100); expect((await state()).monster).toEqual(paused.monster);
  await page.locator('#restart').click(); await expect.poll(async () => (await state()).run).toBe(initial.run + 1);
  const reset = await state(); expect(reset.active).toBe(true); expect(reset.monster.state.mode).toBe('sleep');
  expect(reset.monster.state.pose).toEqual(initial.monster.state.pose);
  expect(reset.monster.listener.capture.lastAudiblePlayer).toBeNull(); expect(reset.failure).toBeUndefined();
  expect(errors).toEqual([]);
  } catch (error) {
    const failed = await state();
    const instanceFailure = "AbortError: Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists.";
    if (backend === 'webgpu' && process.platform === 'win32' && testInfo.project.name === 'chrome-swiftshader' && failed.failure === instanceFailure) {
      await page.goto('/room.html'); await page.selectOption('#backend', 'webgpu'); await page.locator('#start').click();
      await page.waitForFunction(() => { const s = (window as typeof window & { roomPrototype: { snapshot(): { failure?: string; player: { step: number } } } }).roomPrototype.snapshot(); return s.failure || s.player.step >= 28; });
      const quiet = await state();
      await testInfo.attach('software-webgpu-unavailable', { body: JSON.stringify({ encounterFailure: failed.failure, quietRoomFailure: quiet.failure, project: testInfo.project.name }), contentType: 'application/json' });
      test.skip(quiet.failure === instanceFailure, 'Windows SwiftShader canvas: identical native mapAsync Instance failure in encounter and quiet room. Offscreen GPU checks run separately; this is not a pass.');
    }
    throw error;
  }
});

test('noisy ordinary contact respawns the listener encounter promptly', async ({ page }, testInfo) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/room.html?encounter=1'); await page.selectOption('#backend', 'webgl2'); await page.locator('#start').click();
  const state = () => page.evaluate(() => (window as typeof window & { roomPrototype: { snapshot(): {
    monster: MonsterBodySnapshot; player: { x: number; y: number; step: number }; run: number; catches: number; active: boolean; failure?: string; restartMs: number;
  } } }).roomPrototype.snapshot());
  await expect.poll(async () => (await state()).active).toBe(true);
  const initial = await state(), deadline = Date.now() + 15000; let nextClap = 0, detectedAt = 0;
  const held = new Set<string>();
  while (Date.now() < deadline) {
    const current = await state(); expect(current.failure).toBeUndefined();
    if (current.catches > initial.catches) { detectedAt = Date.now(); break; }
    const dx = current.monster.state.pose.x - current.player.x, dy = current.monster.state.pose.y - current.player.y;
    const desired = new Set<string>();
    if (Math.hypot(dx, dy) > 0.45) { if (Math.abs(dx) > 0.1) desired.add(dx > 0 ? 'd' : 'a'); if (Math.abs(dy) > 0.1) desired.add(dy > 0 ? 's' : 'w'); }
    for (const key of held) if (!desired.has(key)) { await page.keyboard.up(key); held.delete(key); }
    for (const key of desired) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
    if (current.player.step >= nextClap) { await page.locator('#clap').click(); nextClap = current.player.step + 840; }
    await page.waitForTimeout(40);
  }
  for (const key of held) await page.keyboard.up(key);
  expect(detectedAt).toBeGreaterThan(0);
  await expect.poll(async () => (await state()).run, { timeout: 2000 }).toBe(initial.run + 1);
  const reset = await state(), observedRespawnMs = Date.now() - detectedAt;
  expect(observedRespawnMs).toBeLessThan(2000); expect(reset.active).toBe(true);
  expect(reset.monster.state.mode).toBe('sleep'); expect(reset.monster.listener.capture.lastAudiblePlayer).toBeNull();
  expect(reset.failure).toBeUndefined(); expect(errors).toEqual([]);
  await testInfo.attach('encounter-respawn', { body: JSON.stringify({ observedRespawnMs, rebuildMs: reset.restartMs, audioOutput: testInfo.config.metadata.audioOutput, scope: 'local software browser, ordinary input contact; no phone/campaign acceptance' }), contentType: 'application/json' });
});
