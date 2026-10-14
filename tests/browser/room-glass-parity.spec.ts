import { test, expect } from '@playwright/test';
import type { checkRoomGlass } from '../../tools/acoustic-lab/room-glass';

for (const backend of ['webgpu', 'webgl2'] as const) test(`authored glass world and complete checkpoint match CPU on ${backend}`, async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkRoomGlass: typeof checkRoomGlass } }).acousticLab.checkRoomGlass(backend), backend);
  await info.attach(`authored-glass-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]); expect(result.steps).toBe(3640); expect(result.samples).toBe(14560);
  expect(result.openings[0]!.triggerStep).toBe(1930); expect(result.openings[0]!.commitStep).toBe(1932);
});
