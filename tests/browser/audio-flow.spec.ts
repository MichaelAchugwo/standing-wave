import { test, expect } from '@playwright/test';

test('delayed audio delivery backpressures whole ticks and preserves queued input', async ({ page }, testInfo) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    const post = MessagePort.prototype.postMessage;
    const pending: (() => void)[] = []; let delay = true;
    MessagePort.prototype.postMessage = function (message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
      const send = () => Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
      if (delay && message !== null && typeof message === 'object' && 'kind' in message && message.kind === 'samples') { pending.push(send); return; }
      return send();
    };
    Object.assign(window, { holdAudioDelivery() { delay = true; }, releaseAudioDelivery() { delay = false; for (const send of pending.splice(0)) send(); } });
  });
  await page.goto('/nested/standing-wave/room.html?chapter=1&backend=webgl2');
  await page.locator('#start').click();
  const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): {
    active: boolean; failure?: string; player: { step: number }; measuredPeak: number;
    audio: { backpressure: boolean; pending: number; stats?: { expected: number; failed: boolean } };
  } } }).roomPrototype.snapshot());
  await expect.poll(async () => (await state()).audio.backpressure).toBe(true);
  const held = await state(); expect(held.player.step).toBe(280); expect(held.audio.pending).toBe(280);
  await page.locator('#clap').click();
  // Hold delivery long enough for repeated frame attempts and worklet reports.
  await page.waitForTimeout(350);
  expect((await state()).player.step).toBe(held.player.step); expect((await state()).active).toBe(true);
  await page.evaluate(() => (window as unknown as { releaseAudioDelivery(): void }).releaseAudioDelivery());
  await expect.poll(async () => (await state()).player.step).toBeGreaterThan(held.player.step);
  await expect.poll(async () => (await state()).measuredPeak).toBeGreaterThan(0);
  const resumed = await state(); expect(resumed.failure).toBeUndefined(); expect(resumed.audio.stats?.failed).toBe(false);
  expect(resumed.audio.pending).toBeLessThanOrEqual(280); expect(errors).toEqual([]);
  await page.evaluate(() => (window as unknown as { holdAudioDelivery(): void }).holdAudioDelivery());
  await expect.poll(async () => (await state()).audio.backpressure).toBe(true);
  await expect(page.locator('#status')).toContainText('The room stopped', { timeout: 8000 });
  const stalled = await state(); expect(stalled.active).toBe(false);
  expect(stalled.failure).toContain('Audio output stopped consuming samples');
  await page.evaluate(() => (window as unknown as { releaseAudioDelivery(): void }).releaseAudioDelivery());
  await page.locator('#restart').click();
  await expect.poll(async () => (await state()).active).toBe(true);
  await expect.poll(async () => (await state()).player.step).toBeGreaterThan(0);
  const restarted = await state(); expect(restarted.active).toBe(true); expect(restarted.failure).toBeUndefined();
  expect(restarted.audio.pending).toBeLessThanOrEqual(280); expect(errors).toEqual([]);
  await testInfo.attach('audio-backpressure', { body: JSON.stringify({ held, resumed, stalled, restarted, audioOutput: testInfo.config.metadata.audioOutput }), contentType: 'application/json' });
});
